import {bindPriceDrag} from './price-order-drag.js';
import {loadPrices} from './poe-price-data.js?v=7';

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
  const collapsed = new Set();
  const entries = new Map();
  const families = new Map();
  function filterRows() {
    const search = findItem.value.trim().toLowerCase();
    let count = 0;
    for (const row of rows) {
      const entry = entries.get(row.id);
      const matches = ((row.category || '미분류') + ' ' + row.name).toLowerCase().includes(search) &&
        (!stateFilter.value || Boolean(row.is_hidden) === (stateFilter.value === 'hidden'));
      entry.hidden = !sorting && !matches && !(entry.contains(fields) && !fields.hidden);
      if (!entry.hidden) count++;
    }
    for (const family of families.values()) {
      family.hidden = !family.querySelector('.family-items > li:not([hidden])') && !family.contains(fields);
    }
    meta.textContent = sorting ? '품목 순서 · ' + rows.length + '개' :
      count ? '표시 ' + count + '개 / 전체 ' + rows.length + '개' : '표시할 품목이 없습니다.';
  }
  function mayLeave() {
    return !dirty || window.confirm('저장하지 않은 수정을 취소할까요?');
  }
  const itemOptions = form.elements.itemOptions;
  itemOptions.onclick = () => {
    const open = itemOptions.getAttribute('aria-expanded') !== 'true';
    itemOptions.setAttribute('aria-expanded',String(open));
    fields.classList.toggle('show-options',open);
    if (open) form.elements.category.focus();
  };
  function closeFields() {
    fields.classList.remove('inline-fields','show-options');
    itemOptions.hidden = true;
    itemOptions.setAttribute('aria-expanded','false');
    dirty = false;
    fields.hidden = true;
    home.append(fields);
    form.before(feedback);
    item.value = '';
  }
  function editRow(row, parentCategory) {
    if (save.disabled) return;
    const id = row?.id || '';
    if (row && !fields.hidden && item.value === id) { price.focus(); return; }
    if (!mayLeave()) return;
    closeFields();
    options(id);
    showItem();
    if (parentCategory !== undefined) form.elements.category.value = parentCategory;
    fields.querySelector('h3').textContent = row ? (row.category || '미분류') + ' › ' + row.name + ' 수정' :
      parentCategory !== undefined ? (parentCategory || '미분류') + ' › 소분류 추가' : '새 품목';
    remove.hidden = !row;
    fields.hidden = false;
    fields.append(feedback);
    if (row) {
      fields.classList.add('inline-fields');
      itemOptions.hidden = false;
      entries.get(id).append(fields);
    }
    else if (parentCategory !== undefined) families.get(parentCategory).querySelector('.family-editor').append(fields);
    (row ? price : itemName).focus();
    if (row) price.select();
  }
  fields.addEventListener('input', () => { dirty = true; });
  cancelEdit.onclick = () => {
    const id = item.value;
    closeFields();
    options('');
    setBusy(false);
    entries.get(id)?.querySelector('.edit-action').focus();
  };
  fields.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' && (event.target === itemName || event.target === price)) {
      event.preventDefault();
      if (!save.disabled && !event.repeat) form.requestSubmit(save);
    } else if (event.key === 'Escape' && !cancelEdit.disabled) {
      event.preventDefault();
      cancelEdit.click();
    }
  });
  findItem.oninput = stateFilter.onchange = () => {
    filterRows();
    if (findItem.value.trim() || stateFilter.value) {
      for (const [name,family] of families) if (!family.hidden) expandFamily(name,true);
    }
  };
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
  function expandFamily(name,open) {
    const family = families.get(name);
    family.querySelector('.family-toggle').setAttribute('aria-expanded',String(open));
    family.querySelector('.family-body').hidden = !open;
    if (open) collapsed.delete(name);
    else collapsed.add(name);
  }
  function updateFamilyVisibility(family,members) {
    const hiddenCount = members.filter(row => row.individually_hidden).length;
    const categoryHidden = members.some(row => row.category_hidden);
    family.querySelector('.family-count').textContent = '소분류 ' + members.length + '개' +
      (categoryHidden ? ' · 대분류 숨김' : '') + (hiddenCount ? ' · 개별 숨김 ' + hiddenCount + '개' : '');
    const action = family.querySelector('.family-visibility');
    action.textContent = categoryHidden ? '전체 복구' : '전체 숨김';
    action.setAttribute('aria-label',(members[0].category || '미분류') + ' ' + action.textContent);
  }
  function buildFamily(name,members,index) {
    const family = document.createElement('li');
    family.className = 'price-family';
    families.set(name,family);
    const bar = document.createElement('div');
    bar.className = 'family-bar';
    const heading = document.createElement('h3');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'family-toggle';
    const title = name || '미분류';
    const caption = document.createElement('small');
    caption.textContent = '대분류';
    const label = document.createElement('strong');
    label.textContent = title;
    const count = document.createElement('span');
    count.className = 'family-count';
    toggle.append(caption,label,count);
    toggle.onclick = () => expandFamily(name,collapsed.has(name));
    heading.append(toggle);
    const rename = document.createElement('button');
    rename.type = 'button';
    rename.textContent = '대분류명 수정';
    rename.setAttribute('aria-label',title + ' 대분류명 수정');
    rename.onclick = () => {
      if (!mayLeave()) return;
      if (!fields.hidden) { closeFields(); options(''); setBusy(false); }
      editCategory(name,members);
    };
    const add = document.createElement('button');
    add.type = 'button';
    add.textContent = '+ 소분류';
    add.setAttribute('aria-label',title + ' 소분류 추가');
    add.onclick = () => { expandFamily(name,true); editRow(null,name); };
    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = 'family-visibility';
    visibility.onclick = async () => {
      if (save.disabled) return;
      const hide = !members.some(row => row.category_hidden);
      const prompt = hide ? '‘' + title + '’의 소분류 ' + members.length + '개를 모두 숨길까요?' :
        '‘' + title + '’의 대분류 숨김을 해제할까요? 개별 숨김 품목은 계속 숨겨집니다.';
      if (!window.confirm(prompt) || !mayLeave()) return;
      closeFields();
      setBusy(true);
      try {
        const query = db.from(table).update({category_hidden:hide}, {count:'exact'});
        const result = await (name == null ? query.is('category',null) : query.eq('category',name));
        if (result.error) throw result.error;
        rows = await loadPrices(db,table);
        baseline = rows.map(row => row.id);
        feedback.textContent = title + (hide ? ' 대분류를 숨겼습니다.' : ' 대분류를 복구했습니다. 개별 숨김 설정은 유지됩니다.');
      } catch {
        feedback.textContent = '변경 결과를 확인할 수 없습니다. 새로고침 후 확인해 주세요.';
      } finally {
        options('');
        setBusy(false);
      }
    };
    bar.append(heading,rename,add,visibility);
    const body = document.createElement('div');
    body.id = prefix + '-family-' + index;
    body.className = 'family-body';
    toggle.setAttribute('aria-controls',body.id);
    const slot = document.createElement('div');
    slot.className = 'family-editor';
    const children = document.createElement('ul');
    children.className = 'family-items';
    children.setAttribute('aria-label',title + ' 소분류');
    children.append(...members.map(row => entries.get(row.id)));
    body.append(slot,children);
    family.append(bar,body);
    updateFamilyVisibility(family,members);
    expandFamily(name,!collapsed.has(name));
    return family;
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
    entries.clear();
    families.clear();
    rows.forEach((row,i) => {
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
        visibility.textContent = row.individually_hidden ? '복구' : '숨김';
        visibility.setAttribute('aria-label', row.name + ' ' + visibility.textContent);
        entry.classList.toggle('is-hidden',Boolean(row.is_hidden));
        category.textContent = sorting ? (i+1) + '. ' + (row.category || '미분류') : '';
        if (row.is_hidden) category.textContent += (sorting ? ' · ' : '') + (row.individually_hidden ? '개별 숨김' : '대분류 숨김');
      }
      showVisibility();
      visibility.onclick = async () => {
        if (save.disabled) return;
        const next = !row.individually_hidden;
        setBusy(true);
        try {
          const result = await db.from(table).update({individually_hidden:next}).eq('id',row.id)
            .select('individually_hidden,category_hidden,is_hidden').single();
          if (result.error || result.data?.individually_hidden !== next) throw new Error('visibility');
          Object.assign(row,result.data);
          showVisibility();
          updateFamilyVisibility(families.get(row.category),groups.get(row.category));
          filterRows();
          feedback.textContent = row.name + (next ? ' 항목을 개별 숨김으로 설정했습니다.' : row.category_hidden ? ' 항목의 개별 숨김을 해제했습니다. 대분류는 숨김 상태입니다.' : ' 항목을 시세표에 복구했습니다.');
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
      entries.set(row.id,entry);
    });
    list.replaceChildren(...(sorting ? entries.values() :
      Array.from(groups, ([name,members],index) => buildFamily(name,members,index))));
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
      const destination = groupRows().get(values.category);
      if (!original || original.category !== values.category) {
        values.category_hidden = Boolean(destination?.some(row => row.category_hidden));
      }
      const prices = db.from(table);
      let query;
      if (original) {
        query = prices.update(values).eq('id',id);
        for (const field of Object.keys(values)) {
          query = original[field] == null ? query.is(field,null) : query.eq(field,original[field]);
        }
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
      value.is_hidden = Boolean(value.individually_hidden || value.category_hidden);
      if (original) rows[rows.indexOf(original)] = value;
      else { rows.push(value); baseline.push(id); }
      closeFields();
      options('');
      entries.get(id)?.querySelector('.edit-action').focus();
      feedback.textContent = name + ' · ' + amount + ' 저장 완료';
    } catch { feedback.textContent = '저장 결과를 확인할 수 없습니다. 다시 시도해 주세요.'; }
    finally { setBusy(false); }
  };
}
