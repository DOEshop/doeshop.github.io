import {paymentDetails} from './order-receipt.js?v=5';
export function setupInbox(db, consoleView, onSelect, onMissedMessage) {
  const el = id => document.getElementById(id);
  const rooms = el('rooms');
  const input = el('compose').elements.body;
  const drafts = new Map();
  let records = [];
  let initialized = false;
  let previews = new Map();
  let selected = '';
  let loading = false;
  let generation = 0;
  let refreshQueued = false;
  let deleting = false;
  let savingMark = false;
  const mark = el('answer-mark');
  const markStatus = el('answer-feedback');
  function invalidate() {
    generation++;
    if (loading) refreshQueued = true;
    else void refresh();
  }
  const remove = el('delete-room');
  let signature;
  let nextPending;
  const date = new Intl.DateTimeFormat('ko-KR', {
    month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Seoul'
  });
  const keyOf = row => row.game + '/' + row.customer;
  const gameName = game => game === 'poe' ? 'POE2' : '디아블로4';

  let presence = new Map();
  let readingPresence = false;
  let lastPresenceRead = 0;
  function paintDot(dot,key) {
    const [game,customer] = key.split('/');
    const entry = presence.get(customer);
    const color = entry ? (entry[game] ? 'green' : 'blue') : 'red';
    dot.dataset.color = color;
    dot.setAttribute('aria-label', {green:'이 상담창 보는 중',blue:'사이트 이용 중',red:'접속 신호 없음'}[color]);
  }
  function dotFor(key) {
    const dot = document.createElement('span');
    dot.className = 'presence-dot';
    dot.setAttribute('role','img');
    paintDot(dot,key);
    return dot;
  }
  async function refreshPresence() {
    if (readingPresence || document.hidden || location.hash !== '#inbox') return;
    readingPresence = true;
    try {
      const {data,error} = await db.rpc('read_inquiry_presence');
      if (error) throw error;
      presence = new Map(data.map(row => [row.customer,row]));
      lastPresenceRead = Date.now();
    } catch {
      if (Date.now()-lastPresenceRead < 65000) return;
      presence.clear();
    } finally { readingPresence = false; }
    for (const button of rooms.children) paintDot(button.querySelector('.presence-dot'),button.dataset.key);
    const headerDot = el('room-title').querySelector('.presence-dot');
    if (headerDot) paintDot(headerDot,selected);
  }
  window.setInterval(refreshPresence,5000);
  window.addEventListener('hashchange',refreshPresence);
  document.addEventListener('visibilitychange',refreshPresence);
  refreshPresence();

  function choose(row) {
    const key = row ? keyOf(row) : '';
    if (key === selected) return;
    if (selected && input.value) drafts.set(selected,input.value);
    else drafts.delete(selected);
    selected = key;
    markStatus.textContent = '';
    input.value = drafts.get(key) || '';
    el('room-title').textContent = row ? gameName(row.game) + ' · 고객 ' + row.customer.slice(0,8) : '';
    if (row) el('room-title').prepend(dotFor(key));
    el('room-title').title = row?.customer || '';
    onSelect();
  }

  function render(filtersChanged = false) {
    const game = el('room-game').value;
    const state = el('room-state').value;
    const search = el('room-search').value.trim().toLowerCase();
    const visible = records.filter(row => (!game || row.game === game) &&
      (!state || row.unanswered === (state === 'pending')) &&
      (!search || row.customer.includes(search) || row.preview.toLowerCase().includes(search)));
    if (selected && !(filtersChanged ? visible : records).some(row => keyOf(row) === selected)) choose(null);
    const currentIndex = visible.findIndex(row => keyOf(row) === selected);
    nextPending = [...visible.slice(currentIndex + 1),...visible.slice(0,Math.max(0,currentIndex))]
      .find(row => row.unanswered);
    remove.disabled = deleting || !selected;
    const active = records.find(row => keyOf(row) === selected);
    mark.disabled = savingMark || !(active?.unanswered || active?.manually_completed);
    mark.textContent = active?.manually_completed ? '↶ 완료 되돌리기' :
      active && !active.unanswered ? '✓ 답변 완료' : '✓ 답변 완료 처리';
    el('next-pending').disabled = !nextPending;
    const next = JSON.stringify([selected, visible.map(row => [keyOf(row),row.latest,row.unanswered,row.time])]);
    el('room-count').textContent = visible.length ? '상담 ' + visible.length + '건' : '조건에 맞는 상담이 없습니다.';
    if (next === signature) return;
    signature = next;
    const focused = rooms.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    rooms.replaceChildren(...visible.map(row => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.key = keyOf(row);
      btn.setAttribute('aria-pressed',String(btn.dataset.key === selected));
      const title = document.createElement('strong');
      title.textContent = gameName(row.game) + ' · ' + row.customer.slice(0,8);
      title.prepend(dotFor(btn.dataset.key));
      btn.title = '고객 ' + row.customer;
      const badge = document.createElement('span');
      badge.className = row.unanswered ? 'waiting' : 'answered';
      badge.textContent = row.unanswered ? '미답변' : '답변 완료';
      const preview = document.createElement('span');
      preview.className = 'room-preview';
      preview.textContent = row.preview;
      const time = document.createElement('small');
      time.textContent = row.time ? date.format(new Date(row.time)) : '';
      btn.append(title,badge,preview,time);
      btn.onclick = () => openRoom(row);
      return btn;
    }));
    if (focused) Array.from(rooms.children).find(btn => btn.dataset.key === focused)?.focus({preventScroll:true});
  }

  function openRoom(row) {
    choose(row);
    render();
    if (window.matchMedia('(max-width:900px)').matches) el('chat').scrollIntoView({block:'start'});
  }
  el('next-pending').onclick = () => { if (nextPending) openRoom(nextPending); };
  document.querySelector('.pending-card').addEventListener('click', () => {
    el('room-state').value = 'pending';
    el('room-game').value = '';
    el('room-search').value = '';
    render(true);
  });
  mark.onclick = async () => {
    const row = records.find(item => keyOf(item) === selected);
    if (!row || savingMark || (!row.unanswered && !row.manually_completed)) return;
    const key = selected;
    const done = !row.manually_completed;
    savingMark = true;
    mark.disabled = true;
    markStatus.textContent = '';
    try {
      const {error} = await db.rpc('mark_inquiry_answer', {
        room_game:row.game,room_customer:row.customer,last_seen:row.latest,done
      });
      if (error) throw error;
      const current = records.find(item => keyOf(item) === key);
      if (current?.latest === row.latest) {
        current.manually_completed = done;
        current.unanswered = !done;
        records.sort((a,b) => Number(b.unanswered)-Number(a.unanswered) || b.latest-a.latest);
        publish();
      }
    } catch (error) {
      if (key === selected) markStatus.textContent = error.message === 'room_changed'
        ? '대화가 변경되었습니다. 최근 메시지를 확인해 주세요.'
        : '상태를 저장하지 못했습니다. 다시 시도해 주세요.';
    } finally {
      savingMark = false;
      render();
      invalidate();
    }
  };
  remove.onclick = async () => {
    const row = records.find(item => keyOf(item) === selected);
    if (!row || deleting) return;
    const key = keyOf(row);
    const label = gameName(row.game) + ' · 고객 ' + row.customer.slice(0,8);
    if (!window.confirm(label + ' 상담을 삭제할까요?\n대화와 주문·입금 안내 내역이 함께 삭제되며 복구할 수 없습니다.')) return;
    deleting = true;
    remove.disabled = true;
    const status = el('delete-status');
    status.textContent = '삭제 중…';
    try {
      const {error} = await db.rpc('delete_inquiry_room', {
        room_game:row.game, room_customer:row.customer, last_seen:row.latest
      });
      if (error) throw error;
      generation++;
      records = records.filter(item => keyOf(item) !== key || item.latest > row.latest);
      if (selected === key) choose(null);
      drafts.delete(key);
      render();
      status.textContent = label + ' 상담을 삭제했습니다.';
    } catch (error) {
      status.textContent = error.message === 'room_changed'
        ? '새 메시지가 도착했습니다. 대화를 확인한 뒤 다시 삭제해 주세요.'
        : '삭제를 확인하지 못했습니다. 목록을 확인하고 다시 시도해 주세요.';
    } finally {
      deleting = false;
      remove.disabled = !selected;
      if (loading) refreshQueued = true;
      else await refresh();
    }
  };
  function publish() {
    const pending = records.filter(row => row.unanswered).length;
    consoleView.setCounts(records.length,pending);
    el('pending').textContent = '미답변 ' + pending + '건';
    render();
  }
  function receive(message) {
    const key = keyOf(message);
    const previous = records.find(row => keyOf(row) === key);
    if (previous && previous.latest >= message.id) return false;
    if (loading) { generation++; refreshQueued = true; }
    if (previous) previews.delete(previous.latest);
    previews.set(message.id,message);
    const payment = message.payment_for || paymentDetails(message,message.customer);
    records = records.filter(row => keyOf(row) !== key);
    records.push({game:message.game,customer:message.customer,latest:message.id,
      unanswered:message.sender === message.customer,time:message.created_at,
      preview:payment ? '입금 계좌를 전송했습니다.' : message.body});
    records.sort((a,b) => Number(b.unanswered)-Number(a.unanswered) || b.latest-a.latest);
    publish();
    return true;
  }
  async function refresh() {
    if (loading) return;
    const started = generation;
    loading = true;
    try {
      const rows = [];
      let before;
      for (;;) {
        let query = db.from('staff_inquiry_queue').select('game,customer,latest,unanswered,manually_completed')
          .order('latest',{ascending:false}).limit(200);
        if (before !== undefined) query = query.lt('latest',before);
        const result = await query;
        if (result.error) throw result.error;
        rows.push(...result.data);
        if (result.data.length < 200) break;
        before = result.data.at(-1).latest;
      }
      const missing = rows.map(row => row.latest).filter(id => !previews.has(id));
      for (let i = 0; i < missing.length; i += 100) {
        const result = await db.from('inquiry_messages').select('id,sender,body,created_at,payment_for').in('id',missing.slice(i,i+100));
        if (result.error) throw result.error;
        for (const msg of result.data) previews.set(msg.id,msg);
      }
      if (started !== generation) return;
      previews = new Map(rows.filter(row => previews.has(row.latest)).map(row => [row.latest,previews.get(row.latest)]));
      const known = new Map(records.map(row => [keyOf(row),row.latest]));
      const missed = initialized && rows.some(row => row.unanswered && row.latest > (known.get(keyOf(row)) ?? 0));
      initialized = true;
      records = rows.map(row => {
        const message = previews.get(row.latest);
        const payment = message && (message.payment_for || paymentDetails(message,row.customer));
        return {...row,preview:payment ? '입금 계좌를 전송했습니다.' : message?.body || '',time:message?.created_at};
      }).sort((a,b) => Number(b.unanswered) - Number(a.unanswered));
      publish();
      if (missed) onMissedMessage?.();
      return true;
    } catch {
      el('room-count').textContent = '상담 목록을 갱신하지 못했습니다. 잠시 후 다시 시도합니다.';
      return false;
    } finally {
      loading = false;
      if (refreshQueued) { refreshQueued = false; await refresh(); }
    }
  }
  el('room-search').oninput = () => render(true);
  el('room-game').onchange = el('room-state').onchange = () => render(true);
  return {
    refresh,receive,invalidate,
    hasLatest(id) { return records.some(row => String(row.latest) === id); },
    get selected() { return selected; },
    clearSentDraft(key,body) {
      if (drafts.get(key)?.trim() === body) drafts.delete(key);
    }
  };
}
