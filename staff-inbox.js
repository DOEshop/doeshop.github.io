import {paymentDetails} from './order-receipt.js?v=5';
export function setupInbox(db, consoleView, onSelect, onMissedMessage) {
  const el = id => document.getElementById(id);
  const rooms = el('rooms');
  const input = el('compose').elements.body;
  const drafts = new Map();
  let records = [];
  const size = 100;
  let loaded = [];
  let page = 0;
  let cursor = null;
  let pageStarts = [null];
  let more = false;
  let selected = '';
  let generation = 0;
  let busy = false;
  let inFlight;
  let searchTimer;
  let refreshTimer;
  let countTimer;
  let countRequest = 0;
  let latestPending;
  const arrivals = new Map();
  const duringRead = new Map();
  const notified = new Set();
  const filters = () => ({
    game_filter:el('room-game').value, state_filter:el('room-state').value,
    search_term:el('room-search').value.trim().toLowerCase()
  });
  let criteria = filters();
  let deleting = false;
  let savingMark = false;
  const mark = el('answer-mark');
  const markStatus = el('answer-feedback');
  function invalidate() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => {
      if (inFlight) await inFlight;
      void refresh();
    },120);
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
  window.setInterval(refreshPresence,60000);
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
    onSelect(row);
  }

  function render(filtersChanged = false) {
    const visible = records;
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
    el('room-count').textContent = busy ? '상담 목록을 불러오는 중입니다.' :
      visible.length ? '이 페이지 상담 '+visible.length+'건' : '조건에 맞는 상담이 없습니다.';
    el('room-prev').disabled = busy || page === 0;
    el('room-next').disabled = busy || (!more && (page+1)*size >= loaded.length);
    el('room-page').textContent = (page+1)+'페이지';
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
    resetFilters();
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
        showPage();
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
      arrivals.delete(key);
      loaded = loaded.filter(item => keyOf(item) !== key || item.latest > row.latest);
      if (selected === key) choose(null);
      drafts.delete(key);
      showPage();
      status.textContent = label + ' 상담을 삭제했습니다.';
    } catch (error) {
      status.textContent = error.message === 'room_changed'
        ? '새 메시지가 도착했습니다. 대화를 확인한 뒤 다시 삭제해 주세요.'
        : '삭제를 확인하지 못했습니다. 목록을 확인하고 다시 시도해 주세요.';
    } finally {
      deleting = false;
      remove.disabled = !selected;
      await refresh();
    }
  };
  function showPage() {
    page = Math.min(page,Math.max(0,Math.ceil(loaded.length/size)-1));
    records = loaded.slice(page*size,(page+1)*size).sort((a,b) =>
      Number(b.unanswered)-Number(a.unanswered) || b.latest-a.latest);
    render();
  }
  function matches(row) {
    return (!criteria.game_filter || row.game === criteria.game_filter) &&
      (!criteria.state_filter || row.unanswered === (criteria.state_filter === 'pending')) &&
      (!criteria.search_term || row.customer.includes(criteria.search_term) ||
       row.preview.toLowerCase().includes(criteria.search_term));
  }
  function mergeArrivals() {
    if (!arrivals.size) return;
    const result = new Map(loaded.map(row => [keyOf(row),row]));
    for (const [key,row] of arrivals) {
      if (result.get(key)?.latest > row.latest) continue;
      if (matches(row)) result.set(key,row);
      else result.delete(key);
    }
    loaded = [...result.values()].sort((a,b) => b.latest-a.latest);
    arrivals.clear();
  }
  async function updateCounts() {
    const request = ++countRequest;
    const {data,error} = await db.rpc('staff_inbox_totals');
    if (error) throw error;
    if (request !== countRequest) return;
    consoleView.setCounts(data.total,data.pending);
    el('pending').textContent = '미답변 '+data.pending+'건';
    if (latestPending !== undefined && data.latest_pending > latestPending &&
        !notified.has(data.latest_pending)) {
      notified.add(data.latest_pending);
      onMissedMessage?.();
    }
    latestPending = Math.max(latestPending || 0,data.latest_pending);
  }
  function receive(message, liveStateKnown) {
    const key = keyOf(message);
    const loadedRow = loaded.find(row => keyOf(row) === key);
    const queuedRow = arrivals.get(key);
    const previous = queuedRow && (!loadedRow || queuedRow.latest > loadedRow.latest) ? queuedRow : loadedRow;
    if (notified.has(message.id) || previous?.latest >= message.id) return false;
    notified.add(message.id);
    if (notified.size > 512) notified.delete(notified.values().next().value);
    const row = {game:message.game,customer:message.customer,latest:message.id,
      unanswered:message.sender === message.customer,time:message.created_at,
      preview:message.payment_for || paymentDetails(message,message.customer) ? '입금 계좌를 전송했습니다.' : message.body};
    if (!(arrivals.get(key)?.latest > row.latest)) arrivals.set(key,row);
    if (busy) duringRead.set(key,row);
    if (!page) {
      mergeArrivals();
      if (pageStarts.length === 1 && loaded.length > size) {
        loaded.length = size;
        cursor = loaded.at(-1).latest;
        more = true;
      }
    } else {
      const index = loaded.findIndex(item => keyOf(item) === key);
      if (index >= 0 && loaded[index].latest < row.latest) {
        if (matches(row)) loaded[index] = row;
        else loaded.splice(index,1);
      }
    }
    showPage();
    if (!liveStateKnown || busy || savingMark || deleting || previous?.unanswered !== row.unanswered) {
      clearTimeout(countTimer);
      countTimer = setTimeout(() => updateCounts().catch(invalidate),250);
    }
    return true;
  }
  async function readPage(before,index,append) {
    const request = ++generation;
    busy = true;
    duringRead.clear();
    render();
    let failed = false;
    try {
      const {data,error} = await db.rpc('staff_inbox_page',{before_id:before,...criteria});
      if (request !== generation) return;
      if (error) throw error;
      const prefix = append ? loaded : loaded.slice(0,index*size);
      const keys = new Set(prefix.map(keyOf));
      loaded = prefix.concat(data.rows.filter(row => !keys.has(keyOf(row))));
      cursor = data.rows.at(-1)?.latest ?? before;
      more = data.more;
      page = index;
      pageStarts.length = index+1;
      pageStarts[index] = before;
      for (const [key,row] of duringRead) arrivals.set(key,row);
      mergeArrivals();
      showPage();
      return true;
    } catch {
      failed = true;
      return false;
    } finally {
      if (request === generation) {
        busy = false;
        render();
        if (failed) el('room-count').textContent = '상담 목록을 불러오지 못했습니다. 다시 시도해 주세요.';
      }
    }
  }
  function refresh() {
    if (inFlight) return inFlight;
    const before = pageStarts[page] ?? (page ? loaded[page*size-1]?.latest : null);
    inFlight = Promise.all([readPage(before,page,false),updateCounts()])
      .then(([ok]) => ok).catch(() => false).finally(() => { inFlight = null; });
    return inFlight;
  }
  function resetFilters() {
    clearTimeout(searchTimer);
    criteria = filters();
    page = 0;
    loaded = [];
    records = [];
    arrivals.clear();
    more = false;
    cursor = null;
    pageStarts = [null];
    void readPage(null,0,false);
  }
  el('room-search').oninput = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(resetFilters,250);
  };
  el('room-game').onchange = el('room-state').onchange = resetFilters;
  el('room-prev').onclick = () => {
    if (busy || !page) return;
    page--;
    if (!page) mergeArrivals();
    showPage();
    rooms.scrollTop = 0;
  };
  el('room-next').onclick = async () => {
    if (busy) return;
    const next = page+1;
    if (next*size < loaded.length && (!more || (next+1)*size <= loaded.length)) {
      page = next;
      showPage();
    } else if (more) await readPage(cursor,next,true);
    rooms.scrollTop = 0;
  };
  return {
    refresh,receive,invalidate,
    hasLatest(id) { return loaded.some(row => String(row.latest) === id); },
    get selected() { return selected; },
    clearSentDraft(key,body) {
      if (drafts.get(key)?.trim() === body) drafts.delete(key);
    }
  };
}
