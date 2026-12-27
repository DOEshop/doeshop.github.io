import { projectUrl, publishableKey } from './inquiry-config.js?v=2';

const el = id => document.getElementById(id);
const game = new URLSearchParams(location.search).get('game') === 'poe' ? 'poe' : 'diablo';
const admin = document.body.hasAttribute('data-admin');
if (!admin) {
  const action = new URLSearchParams(location.search).get('mode') === 'order' ? '주문' : '구매문의';
  const title = (game === 'poe' ? 'POE2' : '디아블로4') + ' ' + action;
  el('heading').textContent = title;
  document.title = title + ' · DOEshop';
}
const status = message => { el('status').textContent = message; };

const order = !admin && new URLSearchParams(location.search).get('mode') === 'order'
  && new URLSearchParams(location.hash.slice(1)).get('order');

async function start() {
  if (!projectUrl || !publishableKey) {
    status('비공개 상담을 준비 중입니다. 아직 문의를 접수하지 않습니다.');
    return;
  }
  const { createClient } = window.supabase || await import('https://esm.sh/@supabase/supabase-js@2.49.4');
  const makeClient = storageKey => createClient(projectUrl, publishableKey, {auth: {...(storageKey ? {storageKey} : {}), detectSessionInUrl: admin}});
  let db = makeClient(admin ? 'doeshop-admin-session' : undefined);
  async function customerSession() {
    const {data,error} = await db.auth.getSession();
    if (error) throw error;
    return data.session?.user;
  }
  let userRecord;
  if (admin) {
    const {data,error} = await db.auth.getUser();
    if (error && data.user) throw error;
    userRecord = data.user;
  } else {
    // The server validates the session token and row permissions on every message query.
    userRecord = await customerSession();
    if (userRecord && !userRecord.is_anonymous) {
      db = makeClient('doeshop-customer-session');
      userRecord = await customerSession();
    }
    if (!userRecord) {
      status('비공개 대화를 시작하고 있습니다.');
      try {
        const {data,error} = await db.auth.signInAnonymously();
        if (error || !data.user) throw error || new Error('Missing guest session');
        userRecord = data.user;
      } catch {
        status('연결하지 못했습니다. 잠시 후 다시 연결해 주세요.');
        el('auth').hidden = false;
        el('retry').onclick = () => location.reload();
        return;
      }
    }
    status('대화 내역을 불러오는 중입니다.');
  }
  if (!userRecord) {
    status('상담 관리자 계정으로 로그인해 주세요.');
    el('login').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const email = form.elements.email.value.trim();
      const button = form.querySelector('button[type=submit]') || form.querySelector('button');
      if (button.disabled) return;
      button.disabled = true;
      try {
        const result = await db.auth.signInWithOtp({email, options: {shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname}});
        if (result.error) throw result.error;
        status('관리자 이메일로 보낸 로그인 링크를 열어 주세요.');
      } catch { status('로그인을 진행하지 못했습니다. 계정 정보를 확인하고 잠시 후 다시 시도해 주세요.'); }
      finally { button.disabled = false; }
    };
    return;
  }
  const user = userRecord.id;
  db.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') location.reload(); });
  let consoleView;
  if (admin) {
    const role = await db.from('inquiry_staff').select('user_id').eq('user_id',user).maybeSingle();
    if (role.error) throw role.error;
    if (!role.data) {
      status('이 계정에는 구매문의 관리 권한이 없습니다.');
      el('logout').hidden = false;
      el('logout').onclick = () => db.auth.signOut({scope:'local'});
      return;
    }
    const {setupAdminConsole} = await import('./admin-console.js?v=2');
    consoleView = setupAdminConsole(db);
    for (const [prefix, table] of [['price','poe_prices'], ['diablo-price','diablo_prices']]) {
      if (!el(prefix + '-editor')) continue;
      import('./poe-price-editor.js?v=11').then(module => module.setupPriceEditor(db, prefix, table)).catch(() => {
        el(prefix + '-editor').hidden = false;
        el(prefix + '-form').hidden = true;
        el(prefix + '-feedback').textContent = '시세표 편집기를 열 수 없습니다. 새로고침해 주세요.';
      });
    }
    el('inbox').hidden = false;
  }
  el('workspace').hidden = false;
  el('logout').hidden = !admin;
  el('logout').onclick = async () => {
    const result = await db.auth.signOut({scope:'local'});
    if (result.error) status('로그아웃하지 못했습니다. 다시 시도해 주세요.');
  };
  const rooms = el('rooms');
  const selectedRoom = () => admin ? rooms.value : game + '/' + user;
  const chatStatus = admin ? text => { el('chat-status').textContent = text; } : status;
  let version = 0;
  let messageLimit = 100;
  async function refresh() {
    const current = ++version;
    if (admin) {
      const all = [];
      const pageSize = 200;
      let before = null;
      while (true) {
        let query = db.from('inquiry_inbox').select('game,customer,latest,unanswered').order('latest',{ascending:false}).limit(pageSize);
        if (before !== null) query = query.lt('latest',before);
        const list = await query;
        if (current !== version) return;
        if (list.error) throw list.error;
        all.push(...list.data);
        if (list.data.length < pageSize) break;
        before = list.data.at(-1).latest;
      }
      // The query already orders each group by most recent message.
      const pending = all.filter(row => row.unanswered);
      const answered = all.filter(row => !row.unanswered);
      const summary = el('pending');
      const countText = '미답변 문의 ' + pending.length + '건';
      if (summary && summary.textContent !== countText) summary.textContent = countText;
      consoleView.setCounts(all.length,pending.length);
      const gameFilter = el('room-game').value;
      const options = pending.concat(answered).filter(row => !gameFilter || row.game === gameFilter).map(row => {
        const label = row.game === 'poe' ? 'POE2' : '디아블로4';
        const state = row.unanswered ? '[미답변] ' : '[답변 완료] ';
        return new Option(state + label + ' · 고객 ' + row.customer, row.game + '/' + row.customer);
      });
      const selected = rooms.value;
      rooms.replaceChildren(...options);
      if (options.some(option => option.value === selected)) rooms.value = selected;
      if (selected !== rooms.value) {
        el('compose').reset();
        el('messages').replaceChildren();
        messageLimit = 100;
      }
    }
    const key = selectedRoom();
    el('chat').hidden = !key;
    if (!key) { chatStatus('표시할 상담이 없습니다.'); return; }
    const [roomGame,customer] = key.split('/');
    const messages = [];
    let hasOlder = false;
    while (messages.length < messageLimit) {
      const size = Math.min(100, messageLimit - messages.length);
      let query = db.from('inquiry_messages').select('id,sender,body,created_at').eq('game',roomGame)
        .eq('customer',customer).order('id',{ascending:false}).limit(size + 1);
      if (messages.length) query = query.lt('id',messages.at(-1).id);
      const result = await query;
      if (current !== version || key !== selectedRoom()) return;
      if (result.error) throw result.error;
      messages.push(...result.data.slice(0,size));
      hasOlder = result.data.length > size;
      if (!hasOlder) break;
    }
    if (admin) el('older').hidden = !hasOlder;
    const history = el('messages');
    const atBottom = history.scrollHeight - history.clientHeight - history.scrollTop < 32;
    history.replaceChildren(...messages.reverse().map(row => {
      const li = document.createElement('li');
      li.className = row.sender === customer ? 'customer-message' : 'staff-message';
      const by = row.sender === customer ? '고객' : '관리자';
      li.textContent = by + ' · ' + new Date(row.created_at).toLocaleString('ko-KR') + '\n' + row.body;
      return li;
    }));
    if (atBottom && document.documentElement.classList.contains('embedded-chat')) history.scrollTop = history.scrollHeight;
    chatStatus(messages.length ? '최근 메시지를 표시합니다.' : '첫 문의를 작성해 주세요.');
  }
  const update = () => refresh().catch(() => {
    chatStatus('대화를 불러오지 못했습니다. 잠시 후 다시 시도합니다.');
    if (admin) consoleView.setCounts('—','—');
  });
  if (admin) el('room-game').onchange = () => {
    rooms.replaceChildren();
    el('chat').hidden = true;
    chatStatus('상담 목록을 불러오는 중입니다.');
    update();
  };
  if (admin) el('older').onclick = () => { messageLimit += 100; update(); };
  if (rooms) rooms.onchange = () => { messageLimit = 100; el('messages').replaceChildren(); el('compose').reset(); update(); };
  if (order && order.trim() && order.length <= el('compose').elements.body.maxLength) {
    const confirm = el('confirm-order');
    el('review-body').textContent = order;
    el('message-entry').hidden = true;
    el('order-review').hidden = false;
    confirm.onclick = async () => {
      if (confirm.disabled) return;
      confirm.disabled = true;
      el('review-status').textContent = '주문을 전송하고 있습니다.';
      try {
        const {error} = await db.from('inquiry_messages').insert({game, customer:user, body:order});
        if (error) throw error;
      } catch {
        el('review-status').textContent = '전송을 확인하지 못했습니다. 대화 내역을 확인한 후 다시 시도해 주세요.';
        confirm.disabled = false;
        await update();
        return;
      }
      history.replaceState(null, '', location.pathname + location.search);
      el('order-review').hidden = true;
      el('message-entry').hidden = false;
      await update();
    };
  }
  const compose = el('compose');
  if (!admin) {
    compose.elements.body.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
          event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      if (!event.repeat && compose.elements.body.value.trim()) compose.requestSubmit();
    });
  }
  compose.onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = form.elements.body.value.trim();
    const key = selectedRoom();
    if (!body || !key) return;
    const [roomGame,customer] = key.split('/');
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const sent = await db.from('inquiry_messages').insert({game:roomGame, customer, body});
      if (sent.error) throw sent.error;
      if (selectedRoom() === key && form.elements.body.value.trim() === body) form.reset();
      await update();
    } catch { chatStatus('메시지를 전송하지 못했습니다. 다시 시도해 주세요.'); }
    finally { button.disabled = false; }
  };
  if (admin && el('soundToggle')) {
    const {setupInquirySound} = await import('./inquiry-sound.js?v=3');
    setupInquirySound(db, user, () => { if (!document.hidden) update(); });
  }
  await update();
  setInterval(() => { if (!document.hidden) update(); }, 5000);
}
start().catch(() => status('상담 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'));
