const desktop = matchMedia('(min-width:1024px)');
const dialogue = document.getElementById('dialogue');
const fold = document.getElementById('chat-fold');
let frame;
let mobileOpen = false;
let readingPosition;

function showConversation(open) {
  mobileOpen = open;
  updateConversation();
}

function updateConversation() {
  const visible = desktop.matches || mobileOpen;
  if (visible === !dialogue.hidden) return;
  const history = frame?.contentDocument?.getElementById('messages');
  if (!visible && history) {
    const atBottom = history.scrollHeight - history.clientHeight - history.scrollTop <= 2;
    readingPosition = atBottom ? Infinity : history.scrollTop;
  }
  dialogue.hidden = !visible;
  fold.setAttribute('aria-expanded', String(visible));
  fold.textContent = visible ? '대화 접기' : '대화 펼치기';
  if (!visible) return;
  if (!frame) {
    frame = document.createElement('iframe');
    frame.id = 'chat-frame';
    frame.title = (dialogue.dataset.game === 'poe' ? 'POE2' : '디아블로4') + ' 주문·문의 대화';
    frame.src = 'inquiry.html?game=' + dialogue.dataset.game + '&panel=1&chat=customer-session-3';
    frame.addEventListener('load', () => {
      frame.contentDocument?.addEventListener('keydown', event => {
        if (!desktop.matches && event.key === 'Escape' && !event.isComposing) {
          event.preventDefault();
          showConversation(false);
          fold.focus();
        }
      });
    });
    dialogue.append(frame);
  } else if (history && readingPosition !== undefined) {
    history.scrollTop = readingPosition === Infinity ? history.scrollHeight : readingPosition;
    readingPosition = undefined;
  }
}

fold.onclick = () => showConversation(dialogue.hidden);
desktop.addEventListener('change', updateConversation);
updateConversation();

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
  showConversation(true);
};
