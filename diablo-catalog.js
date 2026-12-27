const wonFormat = new Intl.NumberFormat('ko-KR');

function unitPriceInWon(label) {
  const text = label.trim();
  if (text === '무료') return 0n;
  const match = /^(?:₩\s*)?(\d{1,3}(?:,\d{3})+|\d+)\s*(원)?$/.exec(text);
  return match ? BigInt(match[1].replaceAll(',', '')) : null;
}

export function createCatalog(list, gameName = '디아블로4') {
  const quantities = new Map();
  const reset = document.getElementById('order-reset');
  const inquiry = document.getElementById('order-inquiry');
  const details = document.getElementById('order-details');
  const summary = document.getElementById('order-items');
  const warning = document.getElementById('order-warning');
  const inquiryUrl = inquiry.href;
  let prices = [];
  let snapshot;

  function updateOrder() {
    const lines = [];
    let totalQuantity = 0;
    let totalWon = 0n;
    let needsQuote = false;
    summary.replaceChildren();
    for (const item of prices) {
      const quantity = quantities.get(item.id);
      if (!quantity) continue;
      totalQuantity += quantity;
      const unitPrice = unitPriceInWon(item.price);
      const subtotal = unitPrice === null ? null : unitPrice * BigInt(quantity);
      if (subtotal === null) needsQuote = true;
      else totalWon += subtotal;
      const subtotalLabel = subtotal === null ? '상담 후 확정' : wonFormat.format(subtotal) + '원';
      const line = (item.category ? '[' + item.category + '] ' : '') + item.name +
        ' · ' + item.price + ' × ' + quantity + '개 = ' + subtotalLabel;
      lines.push(line);
      const entry = document.createElement('li');
      entry.textContent = line;
      summary.append(entry);
    }
    const totalLabel = '총금액 ' + (needsQuote ? '상담 후 확정' : wonFormat.format(totalWon) + '원');
    document.getElementById('order-total').textContent = totalLabel;
    const message = lines.length ? [gameName + ' 구매문의', ...lines, totalLabel].join('\n') : '';
    document.getElementById('order-count').textContent = totalQuantity + '개';
    document.getElementById('order-empty').hidden = lines.length > 0;
    reset.disabled = !lines.length;
    if (message.length > 2000) {
      inquiry.removeAttribute('href');
      inquiry.setAttribute('aria-disabled','true');
      warning.textContent = '한 번에 보낼 수 있는 글자 수를 넘었습니다. 품목을 나누어 문의해 주세요.';
    } else {
      inquiry.removeAttribute('aria-disabled');
      warning.textContent = '';
      inquiry.href = inquiryUrl + (message ? '#' + new URLSearchParams({order:message}) : '');
    }
  }
  inquiry.addEventListener('click', event => {
    if (inquiry.hasAttribute('aria-disabled')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else details.open = false;
  }, true);

  function itemRow(item) {
    const row = document.createElement('div');
    row.className = 'catalog-row';
    const name = document.createElement('span');
    name.className = 'item-name';
    name.textContent = item.name;
    const price = document.createElement('span');
    price.className = 'item-price';
    price.textContent = item.price;
    const quantity = document.createElement('div');
    quantity.className = 'quantity';
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = '999';
    input.inputMode = 'numeric';
    input.setAttribute('aria-label',item.name + ' 수량');
    const minus = document.createElement('button');
    const plus = document.createElement('button');
    minus.type = plus.type = 'button';
    minus.textContent = '−';
    plus.textContent = '+';
    minus.setAttribute('aria-label',item.name + ' 수량 줄이기');
    plus.setAttribute('aria-label',item.name + ' 수량 늘리기');
    function display(value, editing = false) {
      if (!editing || input.value) input.value = String(value);
      row.classList.toggle('selected',value > 0);
      minus.disabled = !value;
      plus.disabled = value >= 999;
    }
    function change(value, editing = false) {
      const next = Math.max(0, Math.min(999, Math.trunc(Number(value) || 0)));
      if (next) quantities.set(item.id,next);
      else quantities.delete(item.id);
      display(next, editing);
      updateOrder();
    }
    minus.onclick = () => change((quantities.get(item.id) || 0) - 1);
    plus.onclick = () => change((quantities.get(item.id) || 0) + 1);
    input.oninput = () => change(input.value,true);
    input.onblur = () => display(quantities.get(item.id) || 0);
    display(quantities.get(item.id) || 0);
    quantity.append(minus,input,plus);
    row.append(name,price,quantity);
    return row;
  }

  function draw() {
    const sections = [];
    let previous;
    let section;
    for (const item of prices) {
      if (!section || previous !== item.category) {
        section = document.createElement('section');
        section.className = 'catalog-section';
        const title = document.createElement('h2');
        title.textContent = item.category || '미분류';
        section.append(title);
        sections.push(section);
        previous = item.category;
      }
      section.append(itemRow(item));
    }
    list.replaceChildren(...sections);
    updateOrder();
  }
  reset.onclick = () => {
    quantities.clear();
    details.open = false;
    draw();
  };
  return {
    render(items) {
      const next = JSON.stringify(items);
      if (snapshot === next) return;
      snapshot = next;
      prices = items;
      const ids = new Set(items.map(item => item.id));
      for (const id of quantities.keys()) if (!ids.has(id)) quantities.delete(id);
      draw();
    }
  };
}
