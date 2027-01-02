import {orderReceipt,paymentBox,paymentDetails} from './order-receipt.js?v=6';
import {parseOrder,renderOrder,gameIdentity,identityControls} from './order-review.js?v=7';
import { projectUrl, publishableKey } from './inquiry-config.js?v=2';

const el = id => document.getElementById(id);
const game = new URLSearchParams(location.search).get('game') === 'poe' ? 'poe' : 'diablo';
const admin = document.body.hasAttribute('data-admin');
if (!admin) {
  const action = new URLSearchParams(location.search).get('mode') === 'order' ? '주문' : '문의하기';
  const title = (game === 'poe' ? 'POE2' : '디아블로4') + ' ' + action;
  el('heading').textContent = title;
  document.title = title + ' · DOEshop';
}
const status = message => { el('status').textContent = message; };

async function start() {
  if (!projectUrl || !publishableKey) {
    status('비공개 상담을 준비 중입니다. 아직 문의를 접수하지 않습니다.');
    return;
  }
  let db,userRecord;
  if (admin) {
    const { createClient } = window.supabase || await import('https://esm.sh/@supabase/supabase-js@2.49.4');
    db = createClient(projectUrl,publishableKey,{auth:{storageKey:'doeshop-admin-session',detectSessionInUrl:true}});
    const {data,error} = await db.auth.getUser();
    if (error && data.user) throw error;
    userRecord = data.user;
  } else {
    try {
      const {connectCustomer} = await import('./customer-chat.js?v=2');
      ({db,user:userRecord} = await connectCustomer());
    } catch {
      status('연결하지 못했습니다. 잠시 후 다시 연결해 주세요.');
      el('auth').hidden = false;
      el('retry').onclick = () => location.reload();
      return;
    }
    status('대화 내역을 불러오는 중입니다.');
  }
  if (!userRecord) {
    el('auth').hidden = false;
    const form = el('login');
    const email = form.elements.email;
    const password = form.elements.gatePassword;
    const check = el('check-password');
    const send = form.querySelector('button[type=submit]');
    let verified = false;
    let busy = false;
    function controls() {
      send.disabled = busy || !verified || !email.validity.valid;
      check.disabled = busy || !password.value;
    }
    const instructions = '관리자 이메일과 비밀번호를 입력한 후 비밀번호 확인을 눌러 주세요.';
    status(instructions);
    function resetVerification() {
      verified = false;
      controls();
      status(instructions);
    }
    password.oninput = resetVerification;
    email.oninput = resetVerification;
    async function verifyPassword() {
      const result = await db.rpc('verify_staff_login_password',{candidate:password.value});
      if (result.error) throw result.error;
      verified = result.data === 'ok';
      if (!verified) status(result.data === 'limited' ? '확인 시도가 많습니다. 5분 뒤 다시 시도해 주세요.' : '비밀번호를 확인해 주세요.');
      return verified;
    }
    function setBusy(value) {
      busy = value;
      password.readOnly = email.readOnly = value;
      controls();
    }
    check.onclick = async () => {
      if (busy || !form.reportValidity()) return;
      setBusy(true);
      try {
        if (await verifyPassword()) status('비밀번호를 확인했습니다. 이메일 로그인 링크를 요청해 주세요.');
      } catch { verified = false; status('비밀번호를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.'); }
      finally { setBusy(false); }
    };
    password.onkeydown = event => {
      if (event.key === 'Enter' && !verified) { event.preventDefault(); check.click(); }
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (send.disabled || !verified || !form.reportValidity()) return;
      setBusy(true);
      try {
        if (!await verifyPassword()) return;
        const result = await db.auth.signInWithOtp({email:email.value.trim(), options: {shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname}});
        if (result.error) throw result.error;
        password.value = '';
        verified = false;
        status('관리자 이메일로 보낸 로그인 링크를 열어 주세요.');
      } catch { status('로그인 링크를 요청하지 못했습니다. 잠시 후 다시 시도해 주세요.'); }
      finally { setBusy(false); }
    };
    controls();
    return;
  }
  const user = userRecord.id;
  db.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') location.reload(); });
  let consoleView;
  if (admin) {
    const role = await db.from('inquiry_staff').select('user_id').eq('user_id',user).maybeSingle();
    if (role.error) throw role.error;
    if (!role.data) {
      status('이 계정에는 문의 관리 권한이 없습니다.');
      el('logout').hidden = false;
      el('logout').onclick = () => db.auth.signOut({scope:'local'});
      return;
    }
    const {setupAdminConsole} = await import('./admin-console.js?v=30');
    consoleView = setupAdminConsole(db);
    el('inbox').hidden = false;
  }
  el('workspace').hidden = false;
  if (!admin) {
    try { window.top.dispatchEvent(new Event('doeshop-chat-view')); } catch { /* External embedding. */ }
  }
  el('logout').hidden = !admin;
  el('logout').onclick = async () => {
    const result = await db.auth.signOut({scope:'local'});
    if (result.error) status('로그아웃하지 못했습니다. 다시 시도해 주세요.');
  };
  let inbox;
  const selectedRoom = () => admin ? inbox.selected : game + '/' + user;
  const chatStatus = admin ? text => { el('chat-status').textContent = text; } : status;
  let pendingMacro = null;
  function renderPendingMacro() {
    const indicator = el('macro-send-status');
    if (!indicator) return;
    const visible = pendingMacro && pendingMacro.room === selectedRoom();
    indicator.hidden = !visible;
    indicator.textContent = visible ? '전송 중… '+pendingMacro.body : '';
  }
  let version = 0;
  const fields = 'id,game,customer,sender,body,created_at,payment_for';
  let readyRoom = '';
  let newest = 0;
  let recoveryAnchor;
  let buffered = new Map();
  let sentOrders = new Set();
  let notifyStaff = () => {};
  const initialMessageLimit = admin ? 40 : 100;
  let messageLimit = initialMessageLimit;
  const recentPages = new Map();
  let pageRevision = 0;
  function invalidatePages(room) {
    ++pageRevision;
    if (room) recentPages.delete(room);
    else recentPages.clear();
  }
  const orderTotals = new Map();
  let optionsKey;
  const roomOrders = new Map();
  let chosenOrder = '';
  const sending = new Map();
  function disableAccountButtons(disabled) {
    el('send-account').disabled = disabled;
    el('macro-account').disabled = disabled;
  }
  function showPaymentOrders(orders) {
    const select = el('payment-order');
    const signature = JSON.stringify(orders);
    if (signature !== optionsKey) {
      optionsKey = signature;
      if (!orders.some(([id]) => id === chosenOrder)) chosenOrder = '';
      select.replaceChildren(...orders.map(([id,label]) => new Option(label,id)));
      if (orders.length) select.value = chosenOrder || orders[0][0];
      else select.add(new Option('미전송 주문 없음',''));
    }
    select.disabled = orders.length <= 1 || sending.has(select.value);
    disableAccountButtons(!select.value || sending.has(select.value));
  }
  function updatePaymentOptions() {
    const pending = [...roomOrders].filter(([id]) => !sentOrders.has(id))
      .sort(([a],[b]) => Number(b)-Number(a)).map(([id,entry]) => [id,entry.label]);
    showPaymentOrders(pending);
  }
  const recentButton = el('recent-order');
  let latestOrderId;
  let latestPayment;
  function showRoomIdentity() {
    const target = el('room-identity');
    let latestId = 0;
    let identity;
    for (const [id,{order}] of roomOrders) {
      if (Number(id) <= latestId) continue;
      const candidate = gameIdentity(order.info);
      if (candidate) {
        latestId = Number(id);
        identity = candidate;
      }
    }
    if (target.dataset.order === String(latestId)) return;
    target.dataset.order = String(latestId);
    target.replaceChildren(...(identity ? identityControls(identity) : []));
  }
  function isCustomerOrder(row, customer) {
    return !row.payment_for && row.sender === customer &&
      /^(POE2|디아블로4?) 주문\r?\n/.test(row.body) && parseOrder(row.body);
  }
  function showLinkedPayment(card) {
    const slot = card.querySelector('.recent-payment') || document.createElement('div');
    slot.className = 'recent-payment';
    const signature = latestPayment ? String(latestPayment.id) : 'pending';
    if (slot.dataset.notice === signature) return;
    slot.dataset.notice = signature;
    slot.replaceChildren();
    if (latestPayment) {
      const account = paymentDetails(latestPayment,user);
      if (account) {
        const notice = paymentBox(account,latestOrderId);
        notice.querySelector('.payment-total').textContent = orderTotals.get(latestOrderId) || '금액 확인 필요';
        slot.append(notice);
      } else slot.textContent = '입금 안내를 불러올 수 없습니다.';
    } else slot.textContent = '관리자 확인 후 입금 안내가 표시됩니다.';
    card.querySelector('.order-receipt').append(slot);
  }
  if (recentButton) recentButton.onclick = () => {
    const card = el('messages').querySelector('.sent-order[data-id="' + latestOrderId + '"]');
    if (!card) return;
    card.querySelector('.receipt-items').open = true;
    showLinkedPayment(card);
    card.tabIndex = -1;
    card.focus({preventScroll:true});
    card.scrollIntoView({block:'start',behavior:'instant'});
  };
  async function refresh(selectedLatest) {
    const current = ++version;
    const subscribedAtStart = connected;
    readyRoom = '';
    const key = selectedRoom();
    el('chat').hidden = !key;
    if (!key) { chatStatus('목록에서 답장할 상담을 선택하세요.'); return; }
    const [roomGame,customer] = key.split('/');
    const revision = pageRevision;
    const cached = admin && connected && selectedLatest && recentPages.get(key);
    const reuse = cached && String(cached.rows[0]?.id) === String(selectedLatest) &&
      Date.now() - cached.time < 60000 && messageLimit === initialMessageLimit;
    const messages = reuse ? [...cached.rows] : [];
    let hasOlder = reuse && cached.hasOlder;
    while (!reuse && messages.length < messageLimit) {
      const size = Math.min(100, messageLimit - messages.length);
      let query = db.from('inquiry_messages').select('id,sender,body,created_at,payment_for').eq('game',roomGame)
        .eq('customer',customer).order('id',{ascending:false}).limit(size + 1);
      if (messages.length) query = query.lt('id',messages.at(-1).id);
      const result = await query;
      if (current !== version || key !== selectedRoom()) return;
      if (result.error) throw result.error;
      messages.push(...result.data.slice(0,size));
      hasOlder = result.data.length > size;
      if (!hasOlder) break;
    }
    if (admin && !reuse && subscribedAtStart && connected && revision === pageRevision &&
        messageLimit === initialMessageLimit && messages.length) {
      recentPages.delete(key);
      recentPages.set(key,{rows:[...messages],hasOlder,time:Date.now()});
      if (recentPages.size > 8) recentPages.delete(recentPages.keys().next().value);
    }
    if (recentButton) {
      let latest = messages.find(row => isCustomerOrder(row,customer));
      let notice = latest && messages.find(row => String(row.payment_for) === String(latest.id));
      if (!latest && hasOlder) {
        // A busy conversation can push the order and its payment outside the chat window.
        let before = messages.at(-1).id;
        while (!latest) {
          const older = await db.from('inquiry_messages').select('id,sender,body,created_at,payment_for')
            .eq('game',roomGame).eq('customer',customer).eq('sender',customer).lt('id',before)
            .or('body.like.POE2 주문*,body.like.디아블로4 주문*,body.like.디아블로 주문*')
            .order('id',{ascending:false}).limit(20);
          if (current !== version) return;
          if (older.error) throw older.error;
          latest = older.data.find(row => isCustomerOrder(row,customer));
          if (older.data.length < 20) break;
          before = older.data.at(-1).id;
        }
        if (latest) {
          notice = messages.find(row => String(row.payment_for) === String(latest.id));
          if (!notice) {
            const result = await db.from('inquiry_messages').select('id,sender,body,created_at,payment_for')
              .eq('game',roomGame).eq('customer',customer).eq('payment_for',latest.id)
              .order('id',{ascending:false}).limit(1);
            if (current !== version) return;
            if (result.error) throw result.error;
            notice = result.data[0];
          }
          messages.push(latest);
        }
      }
      if (latestOrderId !== String(latest?.id)) el('messages').querySelector('.recent-payment')?.remove();
      latestOrderId = latest ? String(latest.id) : null;
      latestPayment = notice;
      if (latest) orderTotals.set(latestOrderId,parseOrder(latest.body).total);
      recentButton.hidden = !latest;
    }
    const orderHistory = [...messages];
    if (admin && hasOlder) {
      const history = el('messages');
      if (!history.querySelector('li[data-id]')) {
        const entries = messages.slice().reverse().map(row => {
          const li = messageNode(row,customer);
          const pending = li.querySelector('.order-payment-state, .payment-total');
          if (pending) pending.textContent = '입금 안내 확인 중…';
          return li;
        });
        history.replaceChildren(...entries);
        history.scrollTop = history.scrollHeight;
        chatStatus('');
      }
      let before = messages.at(-1).id;
      for (;;) {
        const older = await db.from('inquiry_messages').select('id,sender,body,payment_for')
          .eq('game',roomGame).eq('customer',customer).lt('id',before)
          .or('payment_for.not.is.null,body.like.POE2 주문*,body.like.디아블로4 주문*,body.like.디아블로 주문*')
          .order('id',{ascending:false}).limit(200);
        if (current !== version || key !== selectedRoom()) return;
        if (older.error) throw older.error;
        orderHistory.push(...older.data);
        if (older.data.length < 200) break;
        before = older.data.at(-1).id;
      }
    }
    sentOrders = new Set(orderHistory.map(row => row.payment_for).filter(Boolean).map(String));
    if (admin) {
      roomOrders.clear();
      const pending = [];
      for (const row of orderHistory) {
        if (row.sender !== customer || !/^(POE2|디아블로4?) 주문\r?\n/.test(row.body)) continue;
        const order = parseOrder(row.body);
        if (!order) continue;
        const id = String(row.id);
        const label = order.title + ' #' + id + ' · ' + order.total;
        orderTotals.set(id,order.total);
        roomOrders.set(id,{order,label});
        if (!sentOrders.has(id)) pending.push([id,label]);
      }
      showRoomIdentity();
      el('inspect-items').disabled = !roomOrders.size;
      showPaymentOrders(pending);
    }
    for (const row of messages) {
      if (sentOrders.has(String(row.id))) orderTotals.set(String(row.id),parseOrder(row.body)?.total);
    }
    const missing = [...sentOrders].filter(id => !orderTotals.has(id));
    for (let i = 0; i < missing.length; i += 100) {
      const orders = await db.from('inquiry_messages').select('id,body').eq('game',roomGame)
        .eq('customer',customer).in('id',missing.slice(i,i+100));
      if (current !== version || key !== selectedRoom()) return;
      for (const row of orders.data || []) orderTotals.set(String(row.id),parseOrder(row.body)?.total);
    }
    if (admin) el('older').hidden = !hasOlder;
    const history = el('messages');
    const atBottom = history.scrollHeight - history.clientHeight - history.scrollTop < 32;
    const nodes = new Map(Array.from(history.children,li => [li.dataset.id,li]));
    const ids = new Set(messages.map(row => String(row.id)));
    for (const [id,li] of nodes) if (!ids.has(id)) li.remove();
    let next = history.firstElementChild;
    let added = false;
    for (const row of messages.reverse()) {
      const id = String(row.id);
      let li = nodes.get(id);
      if (!li) {
        added = true;
        li = messageNode(row,customer);
      }
      decorate(li,row);
      if (li !== next) history.insertBefore(li,next);
      next = li.nextElementSibling;
    }
    if (recentButton && latestOrderId) {
      const expanded = history.querySelector('.sent-order[data-id="' + latestOrderId + '"] .recent-payment');
      if (expanded) showLinkedPayment(expanded.closest('li'));
    }
    if (added && atBottom && (admin || document.documentElement.classList.contains('embedded-chat'))) history.scrollTop = history.scrollHeight;
    newest = messages.at(-1)?.id ?? 0;
    if (!subscribedAtStart || !connected) recoveryAnchor ??= newest;
    readyRoom = key;
    chatStatus(messages.length ? '' : '첫 문의를 작성해 주세요.');
    for (const row of buffered.values()) appendMessage(row);
    buffered.clear();
  }
  function messageNode(row,customer) {
    const id = String(row.id);
    const li = document.createElement('li');
    li.dataset.id = id;
    const account = paymentDetails(row,customer);
    const fromCustomer = !row.payment_for && row.sender === customer;
    li.className = fromCustomer ? 'customer-message' : 'staff-message';
    const by = fromCustomer ? '고객' : '관리자';
    const meta = by + ' · ' + new Date(row.created_at).toLocaleString('ko-KR');
    const orderData = fromCustomer && /^(디아블로4|디아블로|POE2) 주문\r?\n/.test(row.body) && parseOrder(row.body);
    if (orderData) {
      li.classList.add('sent-order');
      const stamp = document.createElement('small');
      stamp.textContent = meta;
      const heading = document.createElement('strong');
      heading.textContent = orderData.title + ' #' + id;
      const content = document.createElement('div');
      renderOrder(content,orderData,admin);
      li.append(stamp,heading,admin ? content : orderReceipt(orderData,content));
      if (admin) {
        const state = document.createElement('small');
        state.className = 'order-payment-state';
        li.append(state);
      }
    } else if (account || row.payment_for) {
      const stamp = document.createElement('small');
      stamp.textContent = meta;
      li.classList.add('payment-notice');
      li.append(stamp,account ? paymentBox(account,row.payment_for) : '입금 안내를 불러올 수 없습니다.');
    } else li.textContent = meta + '\n' + row.body;

    return li;
  }
  function decorate(li,row) {
    const id = String(row.id);
    if (row.payment_for) {
      const value = li.querySelector('.payment-total');
      if (value) value.textContent = orderTotals.get(String(row.payment_for)) || '금액 확인 필요';
    }
    if (admin) {
      const state = li.querySelector('.order-payment-state');
      if (state) state.textContent = sentOrders.has(id) ? '계좌 전송 완료' : '계좌 미전송';
    }
  }

  function appendMessage(row) {
    const key = row.game + '/' + row.customer;
    if (key !== selectedRoom()) return;
    if (key !== readyRoom) { buffered.set(row.id,row); return; }
    const history = el('messages');
    if (history.querySelector('[data-id="' + row.id + '"]')) return;
    newest = Math.max(newest,Number(row.id));
    const id = String(row.id);
    const order = isCustomerOrder(row,row.customer);
    if (order) {
      orderTotals.set(id,order.total);
      if (admin) {
        roomOrders.set(id,{order,label:order.title + ' #' + id + ' · ' + order.total});
        showRoomIdentity();
        el('inspect-items').disabled = false;
      } else if (!latestOrderId || Number(id) > Number(latestOrderId)) {
        history.querySelector('.recent-payment')?.remove();
        latestOrderId = id;
        latestPayment = null;
        recentButton.hidden = false;
      }
    }
    if (row.payment_for) {
      const ref = String(row.payment_for);
      sentOrders.add(ref);
      if (ref === latestOrderId) latestPayment = row;
      const prior = history.querySelector('[data-id="' + ref + '"] .order-payment-state');
      if (prior) prior.textContent = '계좌 전송 완료';
    }
    if (admin && (order || row.payment_for)) updatePaymentOptions();
    const atBottom = history.scrollHeight - history.clientHeight - history.scrollTop < 32;
    const li = messageNode(row,row.customer);
    decorate(li,row);
    let after = history.lastElementChild;
    while (after && Number(after.dataset.id) > Number(row.id)) after = after.previousElementSibling;
    if (after) after.after(li); else history.prepend(li);
    if (atBottom) history.scrollTop = history.scrollHeight;
    if (row.payment_for && !orderTotals.has(String(row.payment_for))) {
      db.from('inquiry_messages').select('body').eq('id',row.payment_for).eq('game',row.game)
        .eq('customer',row.customer).maybeSingle().then(({data}) => {
          const total = data && parseOrder(data.body)?.total;
          if (total && key === selectedRoom()) {
            orderTotals.set(String(row.payment_for),total);
            decorate(li,row);
          }
        }).catch(() => {});
    }
    if (row.payment_for && String(row.payment_for) === latestOrderId) {
      const card = history.querySelector('.sent-order[data-id="' + latestOrderId + '"]');
      if (card?.querySelector('.recent-payment')) showLinkedPayment(card);
    }
    chatStatus('');
  }
  let historyRead;
  function update(force = false, selectedLatest) {
    const room = selectedRoom();
    if (!force && historyRead?.room === room && historyRead.limit === messageLimit) return historyRead.promise;
    const request = {room,limit:messageLimit};
    historyRead = request;
    request.promise = refresh(selectedLatest).catch(() => {
      if (historyRead !== request) return;
      retryRecovery();
      chatStatus('대화를 불러오지 못했습니다. 잠시 후 다시 시도합니다.');
    }).finally(() => { if (historyRead === request) historyRead = null; });
    return request.promise;
  }
  if (admin) {
    const {setupInbox} = await import('./staff-inbox.js?v=12');
    const select = el('payment-order');
    const send = el('send-account');
    const feedback = el('payment-feedback');
    const inspector = el('item-inspector');
    const orderPicker = el('inspect-order');
    orderPicker.onchange = () => {
      const entry = roomOrders.get(orderPicker.value);
      if (!entry) { inspector.close(); return; }
      const detail = el('inspect-detail');
      renderOrder(detail,entry.order,true);
      if (!entry.order.products.length) {
        detail.querySelector('table').replaceWith('이 주문에는 등록된 품목이 없습니다.');
      }
    };
    el('inspect-items').onclick = () => {
      if (!roomOrders.size) return;
      orderPicker.replaceChildren(...Array.from(roomOrders,([id,entry]) => new Option(entry.label,id)));
      if (roomOrders.has(select.value)) orderPicker.value = select.value;
      orderPicker.onchange();
      inspector.showModal();
    };
    select.onchange = () => {
      chosenOrder = select.value;
      disableAccountButtons(!chosenOrder || sending.has(chosenOrder));
      feedback.textContent = '';
    };
    el('macro-account').onclick = () => {
      closeMacros();
      send.click();
    };
    send.onclick = async () => {
      const id = select.value;
      const room = selectedRoom();
      if (!id || !room || send.disabled) return;
      const attempt = {room,received:false,interrupted:!connected};
      sending.set(id,attempt);
      let succeeded = false;
      select.disabled = true;
      disableAccountButtons(true);
      feedback.textContent = '계좌번호 전송 중…';
      try {
        const {error} = await db.rpc('send_order_account',{order_id:id});
        if (error) throw error;
        succeeded = true;
        if (room === selectedRoom()) feedback.textContent = '주문 #' + id + ' 계좌 전송 완료';
      } catch {
        if (room === selectedRoom()) feedback.textContent = '전송 결과를 확인하고 있습니다.';
      } finally {
        try {
          if (!succeeded || !attempt.received || attempt.interrupted || !connected) {
            await recover();
          }
        } finally {
          sending.delete(id);
          if (room === selectedRoom() && readyRoom === room) {
            updatePaymentOptions();
            if (!succeeded) feedback.textContent = sentOrders.has(id)
              ? '주문 #' + id + ' 계좌 전송 완료' : '전송 결과를 확인하지 못했습니다. 주문 상태를 확인해 주세요.';
          }
        }
      }
    };
    inbox = setupInbox(db, consoleView, row => {
      closeMacros();
      renderPendingMacro();
      optionsKey = undefined;
      chosenOrder = '';
      feedback.textContent = '';
      roomOrders.clear();
      showRoomIdentity();
      if (inspector.open) inspector.close();
      el('inspect-items').disabled = true;
      showPaymentOrders([]);
      buffered.clear();
      recoveryAnchor = undefined;
      newest = 0;
      messageLimit = initialMessageLimit;
      el('messages').replaceChildren();
      if (row) {
        const preview = document.createElement('li');
        preview.textContent = '최근 메시지 · ' + row.preview.slice(0,180);
        el('messages').append(preview);
        chatStatus('대화 내역을 불러오는 중입니다.');
      }
      el('older').hidden = true;
      update(false,row?.latest);
    },() => notifyStaff());
    const olderButton = el('older');
    olderButton.onclick = async () => {
      const room = selectedRoom();
      const current = version;
      const history = el('messages');
      const first = history.firstElementChild;
      if (olderButton.disabled || !room || readyRoom !== room || !first) return;
      const [roomGame,customer] = room.split('/');
      olderButton.disabled = true;
      try {
        const result = await db.from('inquiry_messages').select('id,sender,body,created_at,payment_for')
          .eq('game',roomGame).eq('customer',customer).lt('id',first.dataset.id)
          .order('id',{ascending:false}).limit(101);
        if (version !== current || room !== selectedRoom()) return;
        if (result.error) throw result.error;
        const page = result.data.slice(0,100);
        const nodes = page.reverse().map(row => {
          const node = messageNode(row,customer);
          decorate(node,row);
          return node;
        });
        const top = first.getBoundingClientRect().top;
        history.prepend(...nodes);
        history.scrollTop += first.getBoundingClientRect().top - top;
        messageLimit += page.length;
        olderButton.hidden = result.data.length <= 100;
        chatStatus('');
      } catch {
        if (version === current && room === selectedRoom()) chatStatus('이전 메시지를 불러오지 못했습니다. 다시 시도해 주세요.');
      } finally { olderButton.disabled = false; }
    };
  }
  async function sync() {
    if (admin) await inbox.refresh();
    await update(true);
  }
  const compose = el('compose');
  compose.elements.body.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
        event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat && compose.elements.body.value.trim()) compose.requestSubmit();
  });
  let sendingReply = false;
  const macroToggle = el('macro-toggle');
  const macroPanel = el('macro-panel');
  const macroButtons = macroPanel ? [...macroPanel.querySelectorAll('button:not(#macro-account)')] : [];
  function closeMacros() {
    macroToggle?.setAttribute('aria-expanded','false');
  }
  if (macroToggle) {
    macroToggle.onclick = () => macroToggle.setAttribute('aria-expanded',String(macroToggle.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('pointerdown',event => {
      if (!macroToggle.parentElement.contains(event.target)) closeMacros();
    });
    document.addEventListener('keydown',event => {
      if (event.key === 'Escape' && macroToggle.getAttribute('aria-expanded') === 'true') {
        closeMacros();
        macroToggle.focus();
      }
    });
    for (const button of macroButtons) {
      button.onclick = event => {
        if (event.detail > 1 || sendingReply) return;
        if (macroToggle.getAttribute('aria-expanded') === 'true') macroToggle.focus();
        closeMacros();
        void sendReply(button.textContent,false);
      };
    }
  }
  compose.onsubmit = event => {
    event.preventDefault();
    void sendReply(compose.elements.body.value.trim(),true);
  };
  async function sendReply(body,fromDraft) {
    const key = selectedRoom();
    if (!body || !key || sendingReply) return;
    const [roomGame,customer] = key.split('/');
    const submitButton = compose.querySelector('button[type=submit],button:not([type])');
    sendingReply = true;
    if (submitButton) submitButton.disabled = true;
    for (const button of macroButtons) button.disabled = true;
    const message = {game:roomGame,customer,body};
    if (!fromDraft) {
      pendingMacro = {room:key,body};
      renderPendingMacro();
    }
    try {
      const sent = await db.from('inquiry_messages').insert(message)
        .select(fromDraft ? fields : 'id,sender,created_at').single();
      if (sent.error) throw sent.error;
      if (fromDraft) {
        if (selectedRoom() === key && compose.elements.body.value.trim() === body) compose.elements.body.value = '';
        if (admin) inbox.clearSentDraft(key,body);
      }
      receive(fromDraft ? sent.data : {...message,payment_for:null,...sent.data});
    } catch {
      if (selectedRoom() === key) chatStatus('전송 여부를 확인하지 못했습니다. 대화 내역을 확인해 주세요.');
    } finally {
      if (!fromDraft) {
        pendingMacro = null;
        renderPendingMacro();
      }
      sendingReply = false;
      if (submitButton) submitButton.disabled = false;
      for (const button of macroButtons) button.disabled = false;
    }
  }
  const retryDelays = [10000,30000,60000];
  let retryStep = 0;
  let retryTimer;
  let recovering = false;
  let queued = false;
  let connected = false;
  function receive(row) {
    if (!admin && (row.customer !== user || row.game !== game)) return;
    if (admin) invalidatePages(row.game + '/' + row.customer);
    if (admin && inbox.receive(row,connected && !recovering) && row.sender === row.customer) notifyStaff();
    appendMessage(row);
  }
  function retryRecovery() {
    if (retryTimer) return;
    const delay = connected ? retryDelays[0] : retryDelays[retryStep];
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (!connected) retryStep = Math.min(retryStep + 1,retryDelays.length - 1);
      void recover();
    },delay);
  }
  async function recover() {
    if (recovering) { queued = true; return; }
    recovering = true;
    if (readyRoom) recoveryAnchor ??= newest;
    try {
      if (admin && await inbox.refresh() === false) retryRecovery();
      const key = selectedRoom();
      if (!key || key !== readyRoom) { await update(); return; }
      const [roomGame,customer] = key.split('/');
      const baseline = recoveryAnchor ?? newest;
      const query = () => db.from('inquiry_messages').select(fields).eq('game',roomGame).eq('customer',customer);
      const roomVersion = version;
      let cursor = baseline;
      let includeAnchor = Boolean(baseline);
      let anchorDeleted = false;
      let recoveredCount = 0;
      for (;;) {
        // Include the anchor once so detecting its deletion costs no separate request.
        const size = includeAnchor ? 101 : 100;
        const range = includeAnchor ? query().gte('id',cursor) : query().gt('id',cursor);
        const page = await range.order('id').limit(size);
        if (roomVersion !== version || key !== selectedRoom()) return;
        if (page.error) throw page.error;
        if (includeAnchor) anchorDeleted = String(page.data[0]?.id) !== String(baseline);
        for (const row of page.data) {
          if (includeAnchor && String(row.id) === String(baseline)) continue;
          appendMessage(row);
          recoveredCount++;
        }
        if (page.data.length) cursor = page.data.at(-1).id;
        includeAnchor = false;
        if (page.data.length < size) break;
      }
      if (anchorDeleted) {
        messageLimit = Math.max(messageLimit,recoveredCount + 100);
        await update(true);
        if (key !== selectedRoom()) return;
      }
      if (!queued && connected) recoveryAnchor = undefined;
      else if (!queued) recoveryAnchor = cursor;
    } catch { retryRecovery(); }
    finally {
      recovering = false;
      if (!connected) retryRecovery();
      if (queued) { queued = false; void recover(); }
    }
  }
  if (admin && el('soundToggle')) {
    const {setupInquirySound} = await import('./inquiry-sound.js?v=9');
    notifyStaff = setupInquirySound(user);
  }
  const changes = {event:'INSERT',schema:'public',table:'inquiry_messages'};
  if (!admin) changes.filter = 'customer=eq.' + user;
  let deleteTimer;
  let liveChannel;
  let wakeTimer;
  function scheduleRecovery() {
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(recover,100);
  }
  function markGap() {
    for (const attempt of sending.values()) attempt.interrupted = true;
    invalidatePages();
    recoveryAnchor ??= newest;
    if (recovering) queued = true;
  }
  function subscribe() {
    const channel = db.channel(admin ? 'staff-inquiry-live' : 'customer-inquiry-live');
    liveChannel = channel;
    if (admin) channel.on('postgres_changes',{event:'*',schema:'public',table:'inquiry_answer_marks'},() => inbox.invalidate());
    channel.on('postgres_changes',changes,event => {
      if (channel !== liveChannel) return;
      const row = event.new;
      receive(row);
      const attempt = sending.get(String(row.payment_for));
      if (attempt && attempt.room === row.game + '/' + row.customer) attempt.received = true;
    })
      .on('postgres_changes',{event:'DELETE',schema:'public',table:'inquiry_messages'},event => {
        invalidatePages();
        const id = String(event.old.id);
        if (!el('messages').querySelector('[data-id="' + id + '"]') && !inbox?.hasLatest(id)) {
          if (admin) inbox.invalidate();
          return;
        }
        clearTimeout(deleteTimer);
        deleteTimer = setTimeout(sync,120);
      }).subscribe(state => {
        if (channel !== liveChannel) return;
        const wasConnected = connected;
        connected = state === 'SUBSCRIBED';
        if (connected) {
          clearTimeout(retryTimer);
          retryTimer = null;
          retryStep = 0;
          scheduleRecovery();
        } else {
          if (wasConnected) markGap();
          else recoveryAnchor ??= newest;
          retryRecovery();
          if (state === 'CLOSED') {
            liveChannel = null;
            setTimeout(() => { if (!liveChannel) subscribe(); },3000);
          }
        }
      });
  }
  subscribe();
  window.addEventListener('offline',markGap);
  window.addEventListener('online',scheduleRecovery);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) markGap();
    else scheduleRecovery();
  });
  // A successful subscription loads the inbox once. Keep HTTP available on networks that block WebSockets.
  if (admin) {
    setTimeout(() => { if (!connected && !recovering) void recover(); },600);
  } else await recover();
}
start().catch(() => status('상담 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'));
