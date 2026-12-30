const panel = document.getElementById('purchase-panel');
const desktop = window.matchMedia('(min-width:1024px)');
const cartTab = document.getElementById('cart-tab');
const chatTab = document.getElementById('chat-tab');
let savedScroll;
function selectTab(chat) {
  cartTab.setAttribute('aria-selected',String(!chat));
  chatTab.setAttribute('aria-selected',String(chat));
  cartTab.tabIndex = chat ? -1 : 0;
  chatTab.tabIndex = chat ? 0 : -1;
}
function showCart() {
  if (panel.open) {
    const history = frame?.contentDocument?.getElementById('messages');
    if (history) savedScroll = history.scrollHeight - history.clientHeight - history.scrollTop < 2 ? Infinity : history.scrollTop;
    panel.close();
  }
  selectTab(false);
  cartTab.focus({preventScroll:true});
}
function dismissChat() {
  if (desktop.matches) showCart();
  else closeChat();
}
function closeChat() {
  if (!frame) return;
  const input = frame?.contentDocument?.querySelector('#compose textarea');
  if (input?.value) drafts.set(draftKey,input.value);
  else drafts.delete(draftKey);
  panel.close();
  setFolded(false);
  frame?.remove();
  frame = null;
  savedScroll = undefined;
  selectTab(false);
}
const drafts = new Map();
let frame;
let draftKey;

function openChat(url) {
  const game = url.searchParams.get('game');
  const action = url.searchParams.get('mode') === 'order' ? '주문' : '문의하기';
  const title = (game === 'poe' ? 'POE2' : '디아블로4') + ' ' + action;
  document.getElementById('purchase-title').textContent = title;
  if (frame && (draftKey === url.href || desktop.matches)) {
    frame.title = title + ' 대화';
    if (!panel.open) panel.show();
    selectTab(true);
    const history = frame.contentDocument?.getElementById('messages');
    if (history && savedScroll !== undefined) history.scrollTop = savedScroll === Infinity ? history.scrollHeight : savedScroll;
    savedScroll = undefined;
    setFolded(false);
    if (!desktop.matches) frame.focus();
    return;
  }
  closeChat();
  draftKey = url.href;
  frame = document.createElement('iframe');
  frame.id = 'chat-frame';
  frame.title = title + ' 대화';
  frame.addEventListener('load', () => {
    const doc = frame?.contentDocument;
    if (!doc) return;
    const input = doc.querySelector('#compose textarea');
    if (input && drafts.has(draftKey)) input.value = drafts.get(draftKey);
    doc.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); dismissChat(); }
    });
  });
  url.searchParams.set('panel','1');
  url.searchParams.set('chat','customer-session-3');
  frame.src = url.href;
  panel.append(frame);
  panel.classList.toggle('cart-aligned',action === '문의하기');
  panel.show();
  selectTab(true);
}

const chatLink = document.querySelector('.chat-launcher');
const contactActions = chatLink.parentElement;
const mobileActions = contactActions.parentElement;
const rail = document.querySelector('.commerce-rail');
function placeInquiryButton() {
  if (desktop.matches) rail.after(contactActions);
  else mobileActions.append(contactActions);
}
placeInquiryButton();
desktop.addEventListener('change', placeInquiryButton);

cartTab.onclick = showCart;
chatTab.onclick = () => {
  openChat(new URL(chatLink.href));
  chatTab.focus({preventScroll:true});
};
document.querySelector('.commerce-tabs').onkeydown = event => {
  if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  event.preventDefault();
  const toChat = event.key === 'End' || (event.key !== 'Home' && event.target === cartTab);
  (toChat ? chatTab : cartTab).click();
};
chatLink.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  openChat(new URL(chatLink.href));
});

const orderButton = document.getElementById('order-inquiry');
const info = document.getElementById('order-info');
const form = document.getElementById('order-info-form');
const {identity,payer,note} = form.elements;
const error = document.getElementById('order-info-error');
orderButton.onclick = () => {
  error.textContent = '';
  info.showModal();
};
for (const button of form.querySelectorAll('[data-dismiss]')) button.onclick = () => info.close();
form.oninput = () => {
  error.textContent = '';
  document.getElementById('note-count').textContent = note.value.length + ' / 500';
};
const submitOrder = form.querySelector('[type=submit]');
info.addEventListener('cancel', event => { if (submitOrder.disabled) event.preventDefault(); });
form.onsubmit = async event => {
  event.preventDefault();
  if (!info.open || submitOrder.disabled) return;
  for (const field of [identity,payer]) {
    if (!field.value.trim()) {
      field.setCustomValidity('필수 항목을 입력해 주세요.');
      field.reportValidity();
      field.setCustomValidity('');
      return;
    }
  }
  if (orderButton.disabled) {
    error.textContent = '주문 내역을 확인하고 품목 수를 줄여 주세요.';
    return;
  }
  const url = new URL(orderButton.dataset.url,location.href);
  const poe = url.searchParams.get('game') === 'poe';
  const summary = orderButton.dataset.order || (poe ? 'POE2 주문' : '디아블로4 주문');
  const lines = [summary,'','주문 정보',(poe ? '캐릭터명 또는 계정명' : '배틀태그') + ': ' + identity.value.trim(),
    '입금자 성명: ' + payer.value.trim()];
  if (note.value.trim()) lines.push('추가 요청사항: ' + note.value.trim());
  const order = lines.join('\n');
  if (order.length > 2000) {
    error.textContent = '주문 내용이 2,000자를 초과했습니다. 요청사항이나 품목 수를 줄여 주세요.';
    return;
  }
  const controls = [...form.querySelectorAll('input,textarea,button')];
  controls.forEach(control => { control.disabled = true; });
  submitOrder.textContent = '전송 중…';
  error.textContent = '';
  try {
    const {connectCustomer} = await import('./customer-chat.js?v=2');
    const {db,user} = await connectCustomer();
    const result = await db.from('inquiry_messages').insert({game:poe ? 'poe' : 'diablo',customer:user.id,body:order});
    if (result.error) throw result.error;
  } catch {
    error.textContent = '전송을 확인하지 못했습니다. 대화 내역을 확인한 뒤 다시 시도해 주세요.';
    return;
  } finally {
    controls.forEach(control => { control.disabled = false; });
    submitOrder.textContent = '주문 확인';
  }
  document.getElementById('order-reset').click();
  info.close();
  openChat(url);
};
function notifyView() {
  try { window.top.dispatchEvent(new Event('doeshop-chat-view')); } catch { /* External embedding. */ }
}
const viewChanges = new MutationObserver(notifyView);
viewChanges.observe(panel,{attributes:true,attributeFilter:['open','class']});
viewChanges.observe(info,{attributes:true,attributeFilter:['open']});
const fold = document.getElementById('chat-fold');
let readingPosition;
function setFolded(folded) {
  if (panel.classList.contains('folded') === folded) return;
  const history = frame?.contentDocument?.getElementById('messages');
  if (folded && history) {
    readingPosition = history.scrollHeight - history.clientHeight - history.scrollTop < 2 ? Infinity : history.scrollTop;
  }
  panel.classList.toggle('folded',folded);
  fold.setAttribute('aria-expanded',String(!folded));
  fold.textContent = folded ? '대화 펼치기' : '대화 접기';
  if (!folded) {
    if (panel.open && history && readingPosition !== undefined) {
      history.scrollTop = readingPosition === Infinity ? history.scrollHeight : readingPosition;
    }
    readingPosition = undefined;
  }
}
fold.onclick = () => setFolded(!panel.classList.contains('folded'));
window.matchMedia('(min-width:1024px)').addEventListener('change',event => {
  if (event.matches) setFolded(false);
});
document.getElementById('chat-close').addEventListener('click', dismissChat);
panel.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.isComposing) { event.preventDefault(); closeChat(); }
});

const catalogLayout = document.querySelector('.catalog');
const headerCart = document.getElementById('title-cart');
const cartDetails = document.getElementById('order-details');
const count = document.getElementById('order-count');
function syncCount() {
  const bundles = count.textContent;
  document.getElementById('title-count').textContent = parseInt(bundles,10) || 0;
  headerCart.setAttribute('aria-label','장바구니 ' + bundles);
}
new MutationObserver(syncCount).observe(count,{childList:true,subtree:true,characterData:true});
syncCount();
function resetHeaderCart() {
  catalogLayout.classList.remove('header-cart');
  headerCart.setAttribute('aria-expanded','false');
}
headerCart.onclick = () => {
  if (panel.open) showCart();
  const open = !catalogLayout.classList.contains('header-cart');
  catalogLayout.classList.toggle('header-cart',open);
  cartDetails.open = open;
  headerCart.setAttribute('aria-expanded',String(open));
  headerCart.focus({preventScroll:true});
};
cartDetails.addEventListener('toggle',() => {
  if (!cartDetails.open) resetHeaderCart();
});
document.getElementById('title-chat').onclick = () => {
  cartDetails.open = false;
  resetHeaderCart();
  catalogLayout.classList.add('header-chat');
  if (panel.open && frame) setFolded(false);
  else openChat(new URL(chatLink.href));
};
chatLink.addEventListener('click',() => catalogLayout.classList.remove('header-chat'));
desktop.addEventListener('change',() => {
  resetHeaderCart();
  catalogLayout.classList.remove('header-chat');
});
