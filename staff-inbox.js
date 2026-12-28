import {paymentDetails} from './order-receipt.js?v=5';
export function setupInbox(db, consoleView, onSelect) {
  const el = id => document.getElementById(id);
  const rooms = el('rooms');
  const input = el('compose').elements.body;
  const drafts = new Map();
  let records = [];
  let previews = new Map();
  let selected = '';
  let loading = false;
  let signature;
  let nextPending;
  const date = new Intl.DateTimeFormat('ko-KR', {
    month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Seoul'
  });
  const keyOf = row => row.game + '/' + row.customer;
  const gameName = game => game === 'poe' ? 'POE2' : '디아블로4';

  function choose(row) {
    const key = row ? keyOf(row) : '';
    if (key === selected) return;
    if (selected && input.value) drafts.set(selected,input.value);
    else drafts.delete(selected);
    selected = key;
    input.value = drafts.get(key) || '';
    el('room-title').textContent = row ? gameName(row.game) + ' · 고객 ' + row.customer.slice(0,8) : '';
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
  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const rows = [];
      let before;
      for (;;) {
        let query = db.from('inquiry_inbox').select('game,customer,latest,unanswered')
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
      previews = new Map(rows.filter(row => previews.has(row.latest)).map(row => [row.latest,previews.get(row.latest)]));
      records = rows.map(row => {
        const message = previews.get(row.latest);
        const payment = message && (message.payment_for || paymentDetails(message,row.customer));
        return {...row,preview:payment ? '입금 계좌를 전송했습니다.' : message?.body || '',time:message?.created_at};
      }).sort((a,b) => Number(b.unanswered) - Number(a.unanswered));
      const pending = records.filter(row => row.unanswered).length;
      consoleView.setCounts(records.length,pending);
      el('pending').textContent = '미답변 ' + pending + '건';
      render();
    } catch {
      el('room-count').textContent = '상담 목록을 갱신하지 못했습니다. 잠시 후 다시 시도합니다.';
    } finally { loading = false; }
  }
  el('room-search').oninput = () => render(true);
  el('room-game').onchange = el('room-state').onchange = () => render(true);
  return {
    refresh,
    get selected() { return selected; },
    clearSentDraft(key,body) {
      if (drafts.get(key)?.trim() === body) drafts.delete(key);
    }
  };
}
