import {readAccount} from './payment-account.js';
let account;
let pendingLabel = '계좌를 불러오는 중입니다.';

function currentPayment() {
  return account ? paymentBox(account) : element('div',pendingLabel,'receipt-payment');
}

export function watchPaymentAccount(db) {
  let version = 0;
  async function refresh() {
    const request = ++version;
    const {data,error} = await readAccount(db);
    if (request !== version) return;
    pendingLabel = '입금 계좌를 확인할 수 없습니다. 잠시 후 다시 확인해 주세요.';
    const next = error ? null : data;
    if (account !== undefined && JSON.stringify(account) === JSON.stringify(next)) return;
    account = next;
    document.querySelectorAll('.order-receipt .receipt-payment').forEach(box => box.replaceWith(currentPayment()));
  }
  db.channel('order-payment-account').on('postgres_changes',
    {event:'UPDATE',schema:'public',table:'order_payment_account'},refresh
  ).subscribe(state => { if (state === 'SUBSCRIBED') refresh(); });
  refresh();
  window.addEventListener('focus',refresh);
  setInterval(() => { if (!document.hidden) refresh(); },30000);
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function paymentBox({bank,number,holder}) {
  const box = element('div','','receipt-payment');
  const digits = element('span',number,'receipt-account');
  const bankLine = element('strong',bank + ' ');
  bankLine.append(digits);
  const copy = element('button','계좌번호 복사');
  copy.type = 'button';
  const status = element('span','','receipt-copy-status');
  status.setAttribute('role','status');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(number.replace(/[-\s]/g,''));
      status.textContent = '계좌번호를 복사했습니다.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(digits);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = '계좌번호를 선택했습니다. 복사 메뉴를 이용해 주세요.';
    }
  };
  box.append(element('small','입금 계좌'),bankLine,element('span','예금주 ' + holder),copy,status);
  return box;
}

export function orderReceipt(order,content) {
  const receipt = element('div','','order-receipt');
  const heading = element('div','','receipt-heading');
  const mark = element('span','✓','receipt-check');
  mark.setAttribute('aria-hidden','true');
  heading.append(mark,element('strong','주문이 접수되었습니다'));
  const payer = order.info?.split('\n').find(line => line.startsWith('입금자 성명: '))?.slice(8);
  const facts = element('dl','','receipt-facts');
  for (const [label,value] of [['주문 금액',order.total],['입금자명',payer]]) {
    if (!value) continue;
    const pair = document.createElement('div');
    pair.append(element('dt',label),element('dd',value));
    facts.append(pair);
  }
  const details = element('details','','receipt-items');
  details.append(element('summary','주문 내역 보기'),content);
  receipt.append(heading,facts);
  receipt.append(currentPayment());
  receipt.append(details);
  return receipt;
}
