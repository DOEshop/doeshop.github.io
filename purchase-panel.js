const panel = document.getElementById('purchase-panel');
function closeChat() {
  if (!panel.open) return;
  const input = frame?.contentDocument?.querySelector('#compose textarea');
  if (input?.value) drafts.set(draftKey,input.value);
  else drafts.delete(draftKey);
  panel.close();
  frame?.remove();
  frame = null;
}
const drafts = new Map();
let frame;
let draftKey;

function openChat(url) {
  const game = url.searchParams.get('game');
  if (panel.open && draftKey === url.href) {
    frame.focus();
    return;
  }
  closeChat();
  draftKey = url.href;
  const action = url.searchParams.get('mode') === 'order' ? '주문' : '구매문의';
  const title = (game === 'poe' ? 'POE2' : '디아블로4') + ' ' + action;
  document.getElementById('purchase-title').textContent = title;
  frame = document.createElement('iframe');
  frame.title = title + ' 대화';
  frame.addEventListener('load', () => {
    const doc = frame?.contentDocument;
    if (!doc) return;
    const input = doc.querySelector('#compose textarea');
    if (input && drafts.has(draftKey)) input.value = drafts.get(draftKey);
    doc.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); closeChat(); }
    });
  });
  url.searchParams.set('panel','1');
  url.searchParams.set('chat','customer-session-3');
  frame.src = url.href;
  panel.append(frame);
  panel.classList.toggle('cart-aligned',action === '구매문의');
  panel.show();
}

const chatLink = document.querySelector('.chat-launcher');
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
panel.querySelector('button').addEventListener('click', closeChat);
panel.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.isComposing) { event.preventDefault(); closeChat(); }
});
