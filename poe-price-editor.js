import {bindPriceDrag} from './price-order-drag.js';
import {loadPrices} from './poe-price-data.js?v=6';

export async function setupPriceEditor(db, prefix = 'price', table = 'poe_prices') {
  const editor = document.getElementById(prefix + '-editor');
  const form = document.getElementById(prefix + '-form');
  const feedback = document.getElementById(prefix + '-feedback');
  const item = form.elements.namedItem('item');
  const {itemName, price} = form.elements;
  const save = form.querySelector('button[type=submit]');
  const {up, down, sortSave} = form.elements;
  let baseline = [];
  const remove = form.elements.namedItem('removeItem');
  const dialog = document.getElementById('price-delete');
  const fields = form.querySelector('.item-fields');
  const home = form.querySelector('.edit-home');
  const {findItem,visibility:stateFilter,browse,organize,newItem,cancelEdit} = form.elements;
  let sorting = false;
  let dirty = false;
  function setBusy(busy) {
    for (const control of form.elements) control.disabled = busy;
    remove.disabled = busy || !item.value;
    const at = rows.findIndex(row => row.id === item.value);
    up.disabled = busy || at <= 0;
    down.disabled = busy || at < 0 || at === rows.length - 1;
    sortSave.disabled = busy || rows.every((row,i) => row.id === baseline[i]);
  }
  let rows = [];
  let newId = crypto.randomUUID();
  function showItem() {
    const row = rows.find(row => row.id === item.value);
    if (form.elements.category) form.elements.category.value = row?.category || '';
    itemName.value = row?.name || '';
    price.value = row?.price || '';
    setBusy(false);
    newId = crypto.randomUUID();
    feedback.textContent = '';
  }
  const categoryList = form.querySelector('.category-rows');
  const itemList = form.querySelector('.price-rows:not(.category-rows)');
  const meta = form.querySelector('.manager-meta');
  function filterRows() {
    const search = findItem.value.trim().toLowerCase();
    let count = 0;
    for (const [index, entry] of Array.from(itemList.children).entries()) {
      const row = rows[index];
      const matches = (row.category + ' ' + row.name).toLowerCase().includes(search) &&
        (!stateFilter.value || Boolean(row.is_hidden) === (stateFilter.value === 'hidden'));
      entry.hidden = !sorting && !matches && !(entry.contains(fields) && !fields.hidden);
      if (!entry.hidden) count++;
    }
    meta.textContent = sorting ? '품목 순서 · ' + rows.length + '개' :
      count ? '표시 ' + count + '개 / 전체 ' + rows.length + '개' : '표시할 품목이 없습니다.';
  }
  function mayLeave() {
    return !dirty || window.confirm('저장하지 않은 수정을 취소할까요?');
  }
  function closeFields() {
    dirty = false;
    fields.hidden = true;
    home.append(fields);
    form.before(feedback);
    item.value = '';
  }
  function editRow(row) {
    if (save.disabled) return;
    const id = row?.id || '';
    if (!fields.hidden && item.value === id) { price.focus(); return; }
    if (!mayLeave()) return;
    closeFields();
    options(id);
    showItem();
    fields.querySelector('h3').textContent = row ? row.name + ' 수정' : '새 품목';
    remove.hidden = !row;
    fields.hidden = false;
    fields.append(feedback);
    if (row) Array.from(itemList.children).find(entry => entry.dataset.id === id).append(fields);
    (row ? price : itemName).focus();
    if (row) price.select();
  }
  fields.addEventListener('input', () => { dirty = true; });
  cancelEdit.onclick = () => { closeFields(); options(''); setBusy(false); };
  findItem.oninput = stateFilter.onchange = filterRows;
  findItem.onkeydown = event => { if (event.key === 'Enter') event.preventDefault(); };
  function setMode(next) {
    if (sorting === next || !mayLeave()) return;
    if (sorting && !sortSave.disabled && !window.confirm('저장하지 않은 순서 변경을 취소할까요?')) return;
    if (sorting && !sortSave.disabled) {
      const byId = new Map(rows.map(row => [row.id,row]));
      rows = baseline.map(id => byId.get(id));
    }
    closeFields();
    sorting = next;
    form.classList.toggle('sorting',next);
    form.querySelector('.manager-search').hidden = newItem.hidden = next;
    form.querySelector('.manager-order').hidden = !next;
    browse.setAttribute('aria-pressed',String(!next));
    organize.setAttribute('aria-pressed',String(next));
    options(''); setBusy(false);
    feedback.textContent = '';
  }
  organize.onclick = () => setMode(true);
  browse.onclick = () => setMode(false);
  function groupRows() {
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.category)) groups.set(row.category, []);
      groups.get(row.category).push(row);
    }
    return groups;
  }
  if (categoryList) {
    bindPriceDrag(categoryList, (source, target, after) => {
      const groups = groupRows();
      const categories = [...groups.keys()];
      const from = categories.indexOf(source);
      const at = categories.indexOf(target);
      if (from < 0 || at < 0 || from === at) return;
      const to = at + Number(after) - Number(from < at);
      if (to === from) return;
      categories.splice(from, 1);
      categories.splice(to, 0, source);
      rows = categories.flatMap(category => groups.get(category));
      orderChanged();
    }, () => !save.disabled);
  }
  function editCategory(category, members) {
    const modal = document.getElementById('category-rename');
    if (modal.open || save.disabled) return;
    const renameForm = modal.querySelector('form');
    const input = renameForm.elements.newCategory;
    const status = modal.querySelector('.rename-status');
    const game = table === 'diablo_prices' ? '디아블로4' : 'POE2';
    modal.querySelector('#rename-description').textContent =
      game + '의 ‘' + (category || '미분류') + '’ 분류에 속한 모든 항목에 적용됩니다. 현재 ' + members.length + '개입니다.';
    status.textContent = '';
    input.value = category;
    renameForm.elements.cancelRename.onclick = () => modal.close();
    modal.oncancel = event => { if (input.disabled) event.preventDefault(); };
    renameForm.onsubmit = async event => {
      event.preventDefault();
      const next = input.value.trim();
      if (!next || next === category || groupRows().has(next)) {
        status.textContent = !next ? '새 분류명을 입력해 주세요.' :
          next === category ? '현재 이름과 같습니다.' : '이미 사용 중인 분류명입니다.';
        input.focus();
        return;
      }
      if (input.disabled) return;
      for (const control of renameForm.elements) control.disabled = true;
      setBusy(true);
      try {
        const result = await db.from(table).update({category:next}, {count:'exact'}).eq('category',category);
        if (result.error) throw result.error;
        if (!result.count) {
          status.textContent = '변경할 항목이 없습니다. 새로고침 후 확인해 주세요.';
          return;
        }
        if (members.some(row => row.id === item.value) && form.elements.category.value === category) {
          form.elements.category.value = next;
        }
        for (const row of members) row.category = next;
        options(item.value);
        modal.close();
        feedback.textContent = result.count + '개 항목의 분류명을 ‘' + next + '’로 변경했습니다.';
      } catch {
        status.textContent = '저장 결과를 확인할 수 없습니다. 새로고침 후 확인해 주세요.';
      } finally {
        for (const control of renameForm.elements) control.disabled = false;
        setBusy(false);
      }
    };
    modal.showModal();
    input.select();
  }
  function deleteCategory(category, members) {
    const modal = document.getElementById('category-delete');
    if (modal.open || save.disabled) return;
    const game = table === 'diablo_prices' ? '디아블로4' : 'POE2';
    const name = category || '미분류';
    const ids = members.map(row => row.id);
    modal.querySelector('#category-delete-description').textContent =
      game + ' 시세표에서 ‘' + name + '’ 분류와 포함된 항목 ' + ids.length +
      '개를 모두 삭제할까요? 삭제하면 복구할 수 없습니다.';
    modal.returnValue = 'cancel';
    modal.addEventListener('close', async () => {
      if (modal.returnValue !== 'delete') return;
      setBusy(true);
      try {
        const {data, error} = await db.rpc('delete_price_category', {
          game_table:table, category_name:category, expected_ids:ids
        });
        if (error) throw error;
        if (data !== ids.length) throw new Error('unexpected_count');
        const removed = new Set(ids);
        const clearSelection = removed.has(item.value);
        baseline = baseline.filter(id => !removed.has(id));
        rows = rows.filter(row => !removed.has(row.id));
        options(clearSelection ? '' : item.value);
        if (clearSelection) showItem();
        feedback.textContent = '‘' + name + '’ 분류와 항목 ' + data + '개를 삭제했습니다.';
      } catch (error) {
        feedback.textContent = error.message === 'category_changed'
          ? '분류에 포함된 항목이 바뀌어 삭제를 중단했습니다. 새로고침 후 다시 확인해 주세요.'
          : '삭제 결과를 확인할 수 없습니다. 새로고침 후 확인해 주세요.';
      } finally { setBusy(false); }
    }, {once:true});
    modal.showModal();
  }
  function options(selected) {
    item.value = selected;
    const groups = groupRows();
    form.querySelector('datalist').replaceChildren(...Array.from(groups.keys(),name => new Option(name)));
    if (categoryList) {
      categoryList.replaceChildren(...Array.from(groups, ([category, members]) => {
        const entry = document.createElement('li');
        entry.dataset.id = category;
        const grip = document.createElement('span');
        grip.className = 'price-grip';
        grip.textContent = '⠿';
        grip.setAttribute('aria-hidden','true');
        const label = document.createElement('span');
        label.textContent = (category || '미분류') + ' · ' + members.length + '개 항목';
        label.className = 'category-label';
        const rename = document.createElement('button');
        rename.type = 'button';
        rename.textContent = '이름 변경';
        rename.setAttribute('aria-label', (category || '미분류') + ' 분류 이름 변경');
        rename.onclick = () => editCategory(category, members);
        const removeCategory = document.createElement('button');
        removeCategory.type = 'button';
        removeCategory.textContent = '삭제';
        removeCategory.setAttribute('aria-label', (category || '미분류') + ' 분류 삭제');
        removeCategory.onclick = () => deleteCategory(category, members);
        entry.append(grip,label,rename,removeCategory);
        return entry;
      }));
    }
    const list = itemList;
    list.replaceChildren(...rows.map((row,i) => {
      const entry = document.createElement('li');
      entry.dataset.id = row.id;
      const handle = document.createElement('span');
      handle.className = 'price-grip';
      handle.textContent = '⠿';
      handle.setAttribute('aria-hidden','true');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'price-choice';
      button.setAttribute('aria-pressed',String(row.id === selected));
      const label = document.createElement('span');
      const category = document.createElement('small');
      category.textContent = row.category || '미분류';
      const name = document.createElement('b');
      name.textContent = row.name;
      label.append(category,name);
      const amount = document.createElement('strong');
      amount.textContent = row.price;
      button.append(label,amount);
      button.onclick = () => {
        if (!sorting) { editRow(row); return; }
        if (item.value === row.id) return;
        item.value = row.id;
        for (const other of list.querySelectorAll('.price-choice')) other.setAttribute('aria-pressed',String(other === button));
        showItem();
      };
      const visibility = document.createElement('button');
      visibility.type = 'button';
      function showVisibility() {
        visibility.textContent = row.is_hidden ? '복구' : '숨김';
        visibility.setAttribute('aria-label', row.name + ' ' + visibility.textContent);
        entry.classList.toggle('is-hidden',Boolean(row.is_hidden));
        category.textContent = (sorting ? (i+1) + '. ' : '') + (row.category || '미분류') + (row.is_hidden ? ' · 숨김' : '');
      }
      showVisibility();
      visibility.onclick = async () => {
        if (save.disabled) return;
        const next = !row.is_hidden;
        setBusy(true);
        try {
          const result = await db.from(table).update({is_hidden:next}).eq('id',row.id)
            .select('is_hidden').single();
          if (result.error || result.data?.is_hidden !== next) throw new Error('visibility');
          row.is_hidden = next;
          showVisibility();
          filterRows();
          feedback.textContent = row.name + (next ? ' 항목을 시세표에서 숨겼습니다.' : ' 항목을 시세표에 복구했습니다.');
        } catch {
          feedback.textContent = '공개 상태를 확인할 수 없습니다. 새로고침 후 확인해 주세요.';
        } finally { setBusy(false); }
      };
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'edit-action';
      edit.textContent = '수정';
      edit.setAttribute('aria-label',row.name + ' 수정');
      edit.onclick = () => editRow(row);
      entry.append(handle,button,edit,visibility);
      return entry;
    }));
    filterRows();
  }
  function orderChanged() {
    options(item.value);
    setBusy(false);
    feedback.textContent = sortSave.disabled ? '저장된 순서입니다.' : '순서 저장을 누르면 홈페이지에 반영됩니다.';
  }
  newItem.onclick = () => editRow(null);
  bindPriceDrag(itemList, (id, target, after) => {
    if (save.disabled) return;
    const from = rows.findIndex(row => row.id === id);
    const at = rows.findIndex(row => row.id === target);
    if (from < 0 || at < 0 || from === at) return;
    const to = at + Number(after) - Number(from < at);
    if (to === from) return;
    rows.splice(to,0,rows.splice(from,1)[0]);
    orderChanged();
  }, () => sorting && !save.disabled);
  editor.hidden = false;
  form.before(feedback);
  form.hidden = true;
  try { rows = await loadPrices(db, table); }
  catch { feedback.textContent = '시세표를 불러올 수 없습니다. 새로고침해 주세요.'; return; }
  baseline = rows.map(row => row.id);
  function move(step) {
    const id = item.value;
    const index = rows.findIndex(row => row.id === id);
    const next = index + step;
    if (index < 0 || next < 0 || next >= rows.length) return;
    [rows[index], rows[next]] = [rows[next], rows[index]];
    options(id);
    setBusy(false);
    feedback.textContent = sortSave.disabled ? '저장된 순서입니다.' : '순서 저장을 누르면 홈페이지에 반영됩니다.';
  }
  up.onclick = () => move(-1);
  down.onclick = () => move(1);
  sortSave.onclick = async () => {
    if (sortSave.disabled) return;
    setBusy(true);
    const ids = rows.map(row => row.id);
    try {
      const result = await db.rpc('save_price_order',{game_table:table, previous_ids:baseline, ordered_ids:ids});
      if (result.error) throw result.error;
      baseline = ids;
      feedback.textContent = '시세표 순서를 저장했습니다.';
    } catch (error) {
      feedback.textContent = error.message === 'order_changed'
        ? '다른 관리자가 목록을 변경했습니다. 새로고침 후 다시 정렬해 주세요.'
        : '순서를 저장하지 못했습니다. 다시 시도해 주세요.';
    } finally { setBusy(false); }
  };
  options('');
  setBusy(false);
  form.hidden = false;

  remove.onclick = () => {
    const row = rows.find(entry => entry.id === item.value);
    if (!row || save.disabled || dialog.open) return;
    const game = table === 'diablo_prices' ? '디아블로4' : 'POE2';
    const label = [row.category, row.name, row.price].filter(Boolean).join(' · ');
    document.getElementById('delete-description').textContent =
      game + ' 시세표에서 ‘' + label + '’ 항목을 삭제할까요?';
    dialog.returnValue = 'cancel';
    dialog.addEventListener('close', async () => {
      if (dialog.returnValue !== 'delete') return;
      setBusy(true);
      try {
        let query = db.from(table).delete().eq('id',row.id).eq('name',row.name).eq('price',row.price);
        if (row.category !== undefined) query = query.eq('category',row.category);
        const result = await query.select('id').maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) {
          feedback.textContent = '항목이 변경되었거나 이미 삭제되었습니다. 새로고침 후 확인해 주세요.';
          return;
        }
        baseline = baseline.filter(id => id !== row.id);
        rows = rows.filter(entry => entry.id !== row.id);
        closeFields();
        options('');
        showItem();
        feedback.textContent = '시세표에서 삭제했습니다.';
      } catch { feedback.textContent = '삭제 결과를 확인할 수 없습니다. 새로고침 후 확인해 주세요.'; }
      finally { setBusy(false); }
    }, {once:true});
    dialog.showModal();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (fields.hidden) return;
    const name = itemName.value.trim();
    const amount = price.value.trim();
    if (!name || !amount) { feedback.textContent = '항목명과 가격을 모두 입력해 주세요.'; return; }
    if (save.disabled) return;
    const original = rows.find(row => row.id === item.value);
    const id = original?.id || newId;
    setBusy(true);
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
      const value = {...original,id,...values};
      if (original) rows[rows.indexOf(original)] = value;
      else { rows.push(value); baseline.push(id); }
      closeFields();
      options('');
      feedback.textContent = name + ' · ' + amount + ' 저장 완료';
    } catch { feedback.textContent = '저장 결과를 확인할 수 없습니다. 다시 시도해 주세요.'; }
    finally { setBusy(false); }
  };
}
