const panel = document.getElementById('purchase-panel');
const closeChat = () => panel.close();
const drafts = new Map();
let frame;
let draftKey;

function openChat(url) {
  const game = url.searchParams.get('game');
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
  if (action === '주문') url.searchParams.set('review','5');
  frame.src = url.href;
  panel.append(frame);
  panel.classList.toggle('cart-aligned',action === '구매문의');
  panel.showModal();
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
form.onsubmit = event => {
  event.preventDefault();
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
  url.hash = new URLSearchParams({order}).toString();
  info.close();
  openChat(url);
};
panel.querySelector('button').addEventListener('click', closeChat);
panel.addEventListener('close', () => {
  const input = frame?.contentDocument?.querySelector('#compose textarea');
  if (input?.value) drafts.set(draftKey,input.value);
  else drafts.delete(draftKey);
  frame?.remove();
  frame = null;
});
