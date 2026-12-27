import {loadPrices} from './poe-price-data.js?v=2';

export async function setupPriceEditor(db, prefix = 'price', table = 'poe_prices') {
  const editor = document.getElementById(prefix + '-editor');
  const form = document.getElementById(prefix + '-form');
  const feedback = document.getElementById(prefix + '-feedback');
  const item = form.elements.namedItem('item');
  const {itemName, price} = form.elements;
  const save = form.querySelector('button');
  let rows = [];
  let newId = crypto.randomUUID();
  function showItem() {
    const row = rows.find(row => row.id === item.value);
    if (form.elements.category) form.elements.category.value = row?.category || '';
    itemName.value = row?.name || '';
    price.value = row?.price || '';
    newId = crypto.randomUUID();
    feedback.textContent = '';
  }
  function options(selected) {
    item.replaceChildren(new Option('새 항목 등록',''), ...rows.map(row => new Option([row.category, row.name, row.price].filter(Boolean).join(' · '),row.id)));
    item.value = selected;
  }
  editor.hidden = false;
  form.hidden = true;
  try { rows = await loadPrices(db, table); }
  catch { feedback.textContent = '시세표를 불러올 수 없습니다. 새로고침해 주세요.'; return; }
  options('');
  form.hidden = false;
  item.onchange = showItem;
  form.onsubmit = async event => {
    event.preventDefault();
    const name = itemName.value.trim();
    const amount = price.value.trim();
    if (!name || !amount) { feedback.textContent = '항목명과 가격을 모두 입력해 주세요.'; return; }
    if (save.disabled) return;
    const original = rows.find(row => row.id === item.value);
    const id = original?.id || newId;
    for (const control of form.elements) control.disabled = true;
    try {
      const values = {name, price:amount};
      if (form.elements.category) values.category = form.elements.category.value.trim();
      const prices = db.from(table);
      let query;
      if (original) {
        query = prices.update(values).eq('id',id);
        for (const field of Object.keys(values)) query = query.eq(field, original[field]);
      } else {
        query = prices.insert({id,...values});
      }
      const saved = await query.select('id').maybeSingle();
      if (saved.error || !saved.data) {
        const check = await db.from(table).select(Object.keys(values).join(',')).eq('id',id).maybeSingle();
        if (check.error || Object.entries(values).some(([field,v]) => check.data?.[field] !== v)) {
          feedback.textContent = original && !saved.error ? '다른 곳에서 값이 변경되었습니다. 새로고침 후 확인해 주세요.' : '저장하지 못했습니다. 다시 시도해 주세요.';
          return;
        }
      }
      const value = {id,...values};
      if (original) rows[rows.indexOf(original)] = value;
      else rows.push(value);
      options(id);
      feedback.textContent = '저장했습니다. 홈페이지 시세표에 반영됩니다.';
    } catch { feedback.textContent = '저장 결과를 확인할 수 없습니다. 다시 시도해 주세요.'; }
    finally { for (const control of form.elements) control.disabled = false; }
  };
}
