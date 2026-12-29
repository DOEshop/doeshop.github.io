const wonFormat = new Intl.NumberFormat('ko-KR');

function unitPriceInWon(label) {
  const text = label.trim();
  if (text === '무료') return 0n;
  const match = /^(?:₩\s*)?(\d{1,3}(?:,\d{3})+|\d+)\s*(원)?$/.exec(text);
  return match ? BigInt(match[1].replaceAll(',', '')) : null;
}

function purchasedAmount(name, bundles) {
  // Read the quantity at the end. Earlier numbers can be levels or difficulty.
  const match = /(?:^|[^\d.,])((?:\d{1,3}(?:,\d{3})+|\d+))\s*(개|딥|억|만|셋|회|시간)\s*$/.exec(name);
  if (!match) return wonFormat.format(bundles) + '건';
  return wonFormat.format(BigInt(match[1].replaceAll(',', '')) * BigInt(bundles)) + match[2];
}

const categoryAliases = [
  ['디바인', '신성한 오브 딥 divine div'],
  ['엑잘티드', '엑잘 엑잘오브 exalted ex'],
  ['금화', '골드 gold'], ['골드', '금화 gold'],
  ['룬워드', '룬 세트 runeword'], ['소굴열쇠', '소굴키 열쇠 key'],
  ['잊힌영혼', '잊영'], ['선지자십자가', '메피 비축고'],
  ['메피스토', '메피'], ['바알런', '바알 버스']
];
const normalizeSearch = text => text.normalize('NFKC').toLowerCase().replace(/[\s,()]/g,'');

export function createCatalog(list, gameName = '디아블로4') {
  const categoryLinks = document.querySelector('.category-links');
  const quantities = new Map();
  const catalogControls = new Map();
  const selectedRows = new Map();
  const reset = document.getElementById('order-reset');
  const inquiry = document.getElementById('order-inquiry');
  const details = document.getElementById('order-details');
  const summary = document.getElementById('order-items');
  const warning = document.getElementById('order-warning');
  const panel = details.querySelector('.order-popover');
  const desktop = window.matchMedia('(min-width: 1024px)');
  const dock = document.querySelector('.dock-inner');
  function placeCart() {
    details.open = false;
    if (desktop.matches) dock.querySelector('.order-controls').before(panel);
    else details.append(panel);
  }
  desktop.addEventListener('change',placeCart);
  placeCart();
  function collapseCart() {
    details.open = false;
    details.querySelector('summary').focus({preventScroll:true});
  }
  document.getElementById('cart-collapse').addEventListener('click',collapseCart);
  details.addEventListener('keydown', event => {
    if (event.key === 'Escape' && details.open) collapseCart();
  });
  let prices = [];
  let snapshot;

  function updateOrder() {
    const lines = [];
    let totalQuantity = 0;
    let totalWon = 0n;
    let needsQuote = false;
    let nextEntry = summary.firstElementChild;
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
      let entry = selectedRows.get(item.id);
      if (!entry) {
        entry = selectionRow(item);
        selectedRows.set(item.id,entry);
      }
      entry.bundles.textContent = '×' + quantity;
      entry.subtotal.textContent = subtotalLabel;
      entry.amount.textContent = quantity + '묶음 · 총 ' + purchasedAmount(item.name, quantity);
      entry.cost.textContent = item.price + ' × ' + quantity + ' = ' + subtotalLabel;
      entry.control.display(quantity);
      if (entry.row !== nextEntry) summary.insertBefore(entry.row,nextEntry);
      nextEntry = entry.row.nextElementSibling;
    }
    const totalLabel = '총금액 ' + (needsQuote ? '상담 후 확정' : wonFormat.format(totalWon) + '원');
    document.getElementById('order-total').textContent = totalLabel;
    document.getElementById('rail-count').textContent = totalQuantity + '묶음';
    document.getElementById('cart-total').textContent = totalLabel;
    const message = lines.length ? [gameName + ' 주문', ...lines, totalLabel].join('\n') : '';
    document.getElementById('order-count').textContent = totalQuantity + '묶음';
    document.getElementById('order-empty').hidden = lines.length > 0;
    reset.disabled = !lines.length;
    if (message.length > 2000) {
      inquiry.disabled = true;
      inquiry.setAttribute('aria-disabled','true');
      warning.textContent = '한 번에 보낼 수 있는 글자 수를 넘었습니다. 품목을 나누어 문의해 주세요.';
    } else {
      inquiry.removeAttribute('aria-disabled');
      warning.textContent = '';
      inquiry.disabled = false;
      inquiry.dataset.order = message;
    }
  }
  inquiry.addEventListener('click', event => {
    if (inquiry.hasAttribute('aria-disabled')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else details.open = false;
  }, true);

  function setQuantity(id, value) {
    const next = Math.max(0, Math.min(999, Math.trunc(Number(value) || 0)));
    if (next) quantities.set(id,next);
    else {
      quantities.delete(id);
      const entry = selectedRows.get(id);
      if (entry) {
        if (entry.row.contains(document.activeElement)) (desktop.matches ? inquiry : panel.parentElement.querySelector('summary')).focus();
        entry.row.remove();
        selectedRows.delete(id);
      }
    }
    const catalog = catalogControls.get(id);
    catalog.row.classList.toggle('selected',next > 0);
    catalog.control.display(next);
    updateOrder();
  }

  function quantityControl(item) {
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
    function display(value) {
      if (input.value !== String(value)) input.value = String(value);
      minus.disabled = !value;
      plus.disabled = value >= 999;
    }
    minus.onclick = () => setQuantity(item.id,(quantities.get(item.id) || 0) - 1);
    plus.onclick = () => setQuantity(item.id,(quantities.get(item.id) || 0) + 1);
    input.oninput = () => {
      if (input.value !== '') setQuantity(item.id,input.value);
    };
    input.onchange = () => {
      if (input.value === '') setQuantity(item.id,0);
    };
    display(quantities.get(item.id) || 0);
    quantity.append(minus,input,plus);
    return {element:quantity, display};
  }

  function selectionRow(item) {
    const row = document.createElement('li');
    const title = [item.category, item.name].filter(Boolean).join(' · ');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'cart-product-line';
    toggle.title = title;
    const name = document.createElement('span');
    name.className = 'cart-product-name';
    name.textContent = title;
    const bundles = document.createElement('span');
    const subtotal = document.createElement('strong');
    toggle.append(name,bundles,subtotal);
    const detail = document.createElement('div');
    detail.className = 'cart-product-detail';
    detail.id = 'cart-detail-' + item.id;
    detail.hidden = true;
    toggle.setAttribute('aria-controls',detail.id);
    toggle.setAttribute('aria-expanded','false');
    toggle.onclick = () => {
      detail.hidden = !detail.hidden;
      toggle.setAttribute('aria-expanded',String(!detail.hidden));
    };
    const label = document.createElement('strong');
    label.textContent = title;
    const amount = document.createElement('div');
    const cost = document.createElement('div');
    const actions = document.createElement('div');
    actions.className = 'selection-actions';
    const control = quantityControl(item);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'selection-remove';
    remove.textContent = '삭제';
    remove.setAttribute('aria-label',item.name + ' 장바구니에서 삭제');
    remove.onclick = () => setQuantity(item.id,0);
    actions.append(control.element,remove);
    detail.append(label,amount,cost,actions);
    row.append(toggle,detail);
    return {row,bundles,subtotal,amount,cost,control};
  }

  function itemRow(item) {
    const row = document.createElement('div');
    row.className = 'catalog-row';
    const category = normalizeSearch(item.category || '');
    const aliases = categoryAliases.filter(([key]) => category.includes(key)).map(([,words]) => words);
    row.dataset.search = normalizeSearch([category,item.name,...aliases].join('|'));
    const name = document.createElement('span');
    name.className = 'item-name';
    name.textContent = item.name;
    const price = document.createElement('span');
    price.className = 'item-price';
    price.textContent = item.price;
    const control = quantityControl(item);
    catalogControls.set(item.id,{row,control});
    row.classList.toggle('selected',quantities.has(item.id));
    row.append(name,price,control.element);
    return row;
  }

  let activeCategory = null;
  const search = document.getElementById('catalog-search');
  const searchToggle = document.getElementById('search-toggle');
  const empty = document.getElementById('search-empty');
  function updateSearch() {
    applyFilter();
    list.parentElement.scrollTop = 0;
  }
  function toggleSearch(open) {
    searchToggle.setAttribute('aria-expanded',String(open));
    if (open) search.focus();
    else {
      search.value = '';
      updateSearch();
      searchToggle.focus();
    }
  }
  searchToggle.onclick = () => toggleSearch(searchToggle.getAttribute('aria-expanded') !== 'true');
  window.matchMedia('(max-width:767px)').addEventListener('change', event => {
    if (event.matches && search.value) searchToggle.setAttribute('aria-expanded','true');
  });
  search.oninput = updateSearch;
  search.onkeydown = event => {
    if (event.key === 'Escape' && !event.isComposing && searchToggle.offsetWidth) {
      event.preventDefault();
      toggleSearch(false);
    }
  };
  function applyFilter() {
    const tokens = search.value.trim().split(/\s+/).map(normalizeSearch).filter(Boolean);
    let matches = 0;
    for (const section of list.children) {
      const included = activeCategory === null || section.dataset.category === activeCategory;
      let shown = 0;
      for (const row of section.querySelectorAll('.catalog-row')) {
        row.hidden = !included || !tokens.every(token => row.dataset.search.includes(token));
        if (!row.hidden) shown++;
      }
      section.hidden = !shown;
      matches += shown;
    }
    empty.hidden = !prices.length || !tokens.length || matches > 0;
    for (const button of categoryLinks.children) {
      button.setAttribute('aria-pressed', (button.dataset.category ?? null) === activeCategory);
    }
  }
  function filterButton(category) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = category ?? '전체';
    if (category !== null) button.dataset.category = category;
    button.setAttribute('aria-controls',list.id);
    button.onclick = () => {
      if (activeCategory === category) return;
      activeCategory = category;
      applyFilter();
      list.parentElement.scrollTop = 0;
    };
    return button;
  }
  function draw() {
    catalogControls.clear();
    selectedRows.clear();
    summary.replaceChildren();
    const sections = [];
    const shortcuts = new Map();
    let previous;
    let section;
    for (const item of prices) {
      if (!section || previous !== item.category) {
        section = document.createElement('section');
        section.className = 'catalog-section';
        const title = document.createElement('h2');
        title.textContent = item.category || '미분류';
        section.dataset.category = title.textContent;
        if (!shortcuts.has(title.textContent)) shortcuts.set(title.textContent,filterButton(title.textContent));
        section.append(title);
        sections.push(section);
        previous = item.category;
      }
      section.append(itemRow(item));
    }
    list.replaceChildren(...sections);
    if (!shortcuts.has(activeCategory)) activeCategory = null;
    categoryLinks.replaceChildren(...(sections.length ? [filterButton(null), ...shortcuts.values()] : []));
    applyFilter();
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
