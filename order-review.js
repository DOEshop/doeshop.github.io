function textElement(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

let detailNumber = 0;

function productRow(match) {
  const [line, name, , quantity, subtotal] = match;
  const row = document.createElement('div');
  row.className = 'review-product';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'review-line';
  button.append(textElement('span',name,'review-name'),
    textElement('span','×' + quantity,'review-quantity'),
    textElement('strong',subtotal,'review-subtotal'));
  const detail = textElement('p',line,'review-detail');
  detail.id = 'review-detail-' + ++detailNumber;
  button.setAttribute('aria-controls',detail.id);
  let pinned = false;
  let hovering = false;
  let focused = false;
  let dismissed = false;
  function display() {
    const open = pinned || (!dismissed && (hovering || focused));
    row.classList.toggle('pinned',pinned);
    detail.hidden = !open;
    button.setAttribute('aria-expanded',String(open));
  }
  row.onpointerenter = event => {
    if (event.pointerType === 'touch') return;
    hovering = true;
    dismissed = false;
    display();
  };
  row.onpointerleave = () => { hovering = false; display(); };
  button.onfocus = () => { focused = button.matches(':focus-visible'); dismissed = false; display(); };
  button.onblur = () => { focused = false; display(); };
  button.onclick = () => { pinned = !pinned; dismissed = !pinned; display(); };
  button.onkeydown = event => {
    if (event.key === 'Escape' && !detail.hidden) {
      event.stopPropagation();
      event.preventDefault();
      pinned = false;
      dismissed = true;
      display();
    }
  };
  display();
  row.append(button,detail);
  return row;
}

export function parseOrder(order) {
  const separator = '\n\n주문 정보\n';
  const boundary = order.indexOf(separator);
  const rawInfo = boundary < 0 ? '' : order.slice(boundary + separator.length);
  const deviceLine = /^([^\n]+\n)주문 기기: (모바일|PC|미분류)\n(?=입금자 성명: )/;
  const label = deviceLine.exec(rawInfo)?.[2];
  const device = label === '모바일' ? 'mobile' : label === 'PC' ? 'pc' : 'unknown';
  const info = rawInfo.replace(deviceLine,'$1');
  const lines = (boundary < 0 ? order : order.slice(0,boundary)).split(/\r?\n/);
  if (lines.length === 1 && info && /^(디아블로4|POE2) 주문$/.test(lines[0])) {
    return {title:lines[0],products:[],total:'상담 후 확정',info,device};
  }
  const total = lines.at(-1);
  const products = lines.slice(1,-1).map(line => line.match(/^(.+) · (.+) × (\d+)개 = (.+)$/));
  if (!total.startsWith('총금액 ') || !products.length || products.some(match => !match)) return null;
  return {title:lines[0],products,total:total.slice(4),info,device};
}

function staffTable(products) {
  const table = document.createElement('table');
  table.className = 'order-table';
  table.setAttribute('aria-label','주문 품목 상세');
  const head = table.createTHead().insertRow();
  for (const label of ['품목','단가','수량','소계']) {
    const th = textElement('th',label);
    th.scope = 'col';
    head.append(th);
  }
  const body = table.createTBody();
  for (const [,name,unit,quantity,subtotal] of products) {
    const row = body.insertRow();
    for (const value of [name,unit,quantity + '개',subtotal]) row.insertCell().textContent = value;
  }
  return table;
}

export function gameIdentity(info) {
  const match = /^(배틀태그|캐릭터명 또는 계정명|계정명|캐릭터명):[ \t]*([^\r\n]+)/.exec(info);
  if (!match || !match[2].trim()) return null;
  return {label:match[1],value:match[2].trim(),length:match[0].length};
}

export function identityControls({label,value}) {
  const copy = textElement('button',value,'copy-game-id');
  copy.type = 'button';
  copy.title = label + ' 복사';
  copy.setAttribute('aria-label',value + ' 복사');
  const feedback = textElement('span','','identity-feedback');
  feedback.setAttribute('role','status');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(value);
      feedback.textContent = '복사됨';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(copy);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      feedback.textContent = '선택한 값을 직접 복사해 주세요.';
    }
  };
  return [copy,feedback];
}

export function renderOrder(container, {products,total,info}, staff = false) {
  const labels = document.createElement('div');
  labels.className = 'review-line review-labels';
  labels.append(...['품목','수량','소계'].map(label => textElement('span',label)));
  const sum = document.createElement('p');
  sum.className = 'review-total';
  sum.append(textElement('span','총금액'),textElement('strong',total));
  if (staff) container.replaceChildren(staffTable(products),sum);
  else {
    container.classList.add('compact-order');
    container.replaceChildren(labels,...products.map(productRow),sum);
  }
  if (info) {
    const details = textElement('p',info);
    details.style.whiteSpace = 'pre-wrap';
    const identity = staff && gameIdentity(info);
    if (identity) details.replaceChildren(identity.label + ': ',...identityControls(identity),info.slice(identity.length));
    container.append(details);
  }
}
