function textElement(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function productRow(match, index) {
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
  detail.id = 'review-detail-' + index;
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

export function renderOrderReview(container, order) {
  const lines = order.split('\n');
  const total = lines.at(-1);
  const products = lines.slice(1,-1).map(line => line.match(/^(.+) · (.+) × (\d+)개 = (.+)$/));
  if (!total.startsWith('총금액 ') || !products.length || products.some(match => !match)) {
    container.replaceChildren(textElement('p',order,'review-fallback'));
    return;
  }
  const labels = document.createElement('div');
  labels.className = 'review-line review-labels';
  labels.append(...['품목','수량','소계'].map(label => textElement('span',label)));
  const sum = document.createElement('p');
  sum.className = 'review-total';
  sum.append(textElement('span','총금액'),textElement('strong',total.slice(4)));
  container.replaceChildren(labels,...products.map(productRow),sum);
}
