import {parseOrder, renderOrder, gameIdentity} from './order-review.js?v=7';

const won = new Intl.NumberFormat('ko-KR');
const clock = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
function element(tag,text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function setupOrderHistory(db) {
  const byId = id => document.getElementById(id);
  const list = byId('history-list');
  const more = byId('history-more');
  const status = byId('history-status');
  let generation = 0;
  let orders = [];
  let visible = [];
  let selectedDay = "";
  let listOrders = [];
  let shown = 0;
  let periodDates = [];
  const dayMs = 86400000;
  const koreaOffset = 9 * 3600000;
  const dayKey = timestamp => new Date(timestamp + koreaOffset).toISOString().slice(0,10);
  const emptyDay = () => ({count:0,diablo:0,poe:0,mobile:0,pc:0,unknown:0,amount:0,sent:{diablo:0,poe:0}});

  function showMore() {
    const batch = listOrders.slice(shown,shown+25);
    for (const item of batch) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      const game = item.game === 'poe' ? 'POE2' : '디아블로4';
      summary.append(element('strong','#'+item.id+' · '+game),element('time',clock.format(new Date(item.created_at))),
        element('span',gameIdentity(item.order.info)?.value || '고객 '+item.customer.slice(0,8)),
        element('b',item.order.total),element('small',item.sent ? '입금 안내 전송' : '입금 안내 미전송'));
      details.append(summary);
      details.addEventListener('toggle',() => {
        if (!details.open || details.children.length > 1) return;
        const content = document.createElement('div');
        content.className = 'history-detail';
        renderOrder(content,item.order,true);
        details.append(content);
      });
      const row = element('div','');
      row.className = 'history-order-row';
      const action = element('button','');
      action.type = 'button';
      function display() {
        action.textContent = item.duplicate ? '중복 해제' : '중복 처리';
        action.setAttribute('aria-label', '주문 #'+item.id+' '+action.textContent);
        row.classList.toggle('duplicate-order',item.duplicate);
        summary.querySelector('b').textContent = item.order.total + (item.duplicate ? ' · 전송액 제외' : '');
      }
      display();
      action.onclick = async () => {
        action.disabled = true;
        const next = !item.duplicate;
        try {
          const table = db.from('order_duplicates');
          const {error} = next ? await table.upsert({order_id:item.id},{ignoreDuplicates:true})
            : await table.delete().eq('order_id',item.id);
          if (error) throw error;
          item.duplicate = next;
          display();
          if (!row.isConnected) { await load(); return; }
          totals();
          status.textContent = '주문 #'+item.id+(next ? '을 중복 처리했습니다.' : '의 중복 처리를 해제했습니다.');
        } catch {
          status.textContent = '저장 여부를 확인하지 못했습니다. 새로고침 후 다시 시도해 주세요.';
        } finally { action.disabled = false; }
      };
      row.append(details,action);
      list.append(row);
    }
    shown += batch.length;
    more.hidden = shown >= listOrders.length;
  }

  function filter() {
    const game = byId('history-game').value;
    const notice = byId('history-notice').value;
    visible = orders.filter(item => (!game || item.game === game) &&
      (!notice || item.sent === (notice === 'sent')));
    totals();
    renderList();
  }

  function renderList() {
    listOrders = selectedDay ? visible.filter(item => dayKey(Date.parse(item.created_at)) === selectedDay) : visible;
    byId('history-list-title').textContent = selectedDay ? selectedDay.replaceAll('-', '.')+' 주문 목록' : '주문 목록';
    byId('history-clear-day').hidden = !selectedDay;
    list.replaceChildren();
    shown = 0;
    showMore();
    status.textContent = '';
    if (!listOrders.length) list.append(element('p','이 조건에 해당하는 주문이 없습니다.'));
  }

  function totals() {
    const daily = new Map(periodDates.map(day => [day,emptyDay()]));
    let excludedAmount = 0;
    let unpriced = 0;
    let pending = 0;
    for (const item of visible) {
      const day = dayKey(Date.parse(item.created_at));
      if (!daily.has(day)) daily.set(day,emptyDay());
      const bucket = daily.get(day);
      bucket.count++;
      bucket[item.order.device]++;
      if (item.game === 'diablo') bucket.diablo++;
      if (item.game === 'poe') bucket.poe++;
      if (!item.sent) pending++;
      if (item.amount === null) { unpriced++; continue; }
      bucket.amount += item.amount;
      if (item.sent && item.duplicate) excludedAmount += item.amount;
      if (item.sent && !item.duplicate) bucket.sent[item.game] += item.amount;
    }

    const total = emptyDay();
    const rows = [...daily.keys()].sort().reverse().map(day => {
      const bucket = daily.get(day);
      total.count += bucket.count;
      total.mobile += bucket.mobile;
      total.pc += bucket.pc;
      total.unknown += bucket.unknown;
      total.diablo += bucket.diablo;
      total.poe += bucket.poe;
      total.amount += bucket.amount;
      total.sent.diablo += bucket.sent.diablo;
      total.sent.poe += bucket.sent.poe;
      const tr = document.createElement('tr');
      const dateCell = element('th','');
      const button = element('button',day.replaceAll('-','.'));
      button.type = 'button';
      button.dataset.day = day;
      button.setAttribute('aria-pressed',String(day === selectedDay));
      button.onclick = () => {
        selectDay(day);
        byId('history-list-title').focus();
        byId('history-list-title').scrollIntoView({block:'start'});
      };
      dateCell.append(button);
      dateCell.scope = 'row';
      const countCell = element('td',won.format(bucket.count)+'건');
      const breakdown = element('small','디아4 '+won.format(bucket.diablo)+' · POE2 '+won.format(bucket.poe));
      breakdown.className = 'history-mobile-counts';
      const devices = element('small','모바일 '+won.format(bucket.mobile)+' · PC '+won.format(bucket.pc)+' · 미분류 '+won.format(bucket.unknown));
      devices.className = 'history-mobile-counts';
      countCell.append(devices,breakdown);
      const detailCells = [bucket.mobile,bucket.pc,bucket.unknown,bucket.diablo,bucket.poe].map(count => {
        const cell = element('td',won.format(count)+'건');
        cell.className = 'history-game-column';
        return cell;
      });
      tr.append(dateCell,countCell,...detailCells,
        element('td',won.format(bucket.amount)+'원'),element('td',won.format(bucket.sent.diablo + bucket.sent.poe)+'원'),
        element('td',won.format(bucket.sent.diablo)+'원'),element('td',won.format(bucket.sent.poe)+'원'));
      return tr;
    });
    byId('history-daily-rows').replaceChildren(...rows);
    byId('history-diablo-count').textContent = won.format(total.diablo)+'건';
    byId('history-poe-count').textContent = won.format(total.poe)+'건';
    for (const device of ['mobile','pc','unknown']) {
      byId('history-'+device+'-count').textContent = won.format(total[device])+'건';
    }
    byId('history-count').textContent = won.format(total.count)+'건';
    byId('history-amount').textContent = won.format(total.amount)+'원';
    byId('history-sent-amount').textContent = won.format(total.sent.diablo + total.sent.poe)+'원';
    byId('history-excluded-amount').textContent = won.format(excludedAmount)+'원';
    byId('history-quote').textContent = won.format(unpriced)+'건';
    byId('history-pending').textContent = won.format(pending)+'건';
  }

  function selectDay(day) {
    selectedDay = day;
    for (const button of byId('history-daily-rows').querySelectorAll('button')) {
      button.setAttribute('aria-pressed',String(button.dataset.day === selectedDay));
    }
    renderList();
  }

  byId('history-clear-day').onclick = () => {
    selectDay('');
    byId('history-list-title').focus();
  };

  let snapshot;
  async function load(reuse = false) {
    const request = ++generation;
    const days = Number(byId('history-period').value);
    byId('history-content').hidden = true;
    status.textContent = '주문 이력을 불러오는 중입니다.';
    const today = Math.floor((Date.now()+koreaOffset)/dayMs)*dayMs-koreaOffset;
    const start = new Date(today-(days-1)*dayMs);
    periodDates = Array.from({length:days},(_,i) => dayKey(today-i*dayMs));
    if (reuse && snapshot?.today === today && (!snapshot.days || (days && days <= snapshot.days))) {
      orders = days ? snapshot.orders.filter(item => Date.parse(item.created_at) >= start.getTime()) : snapshot.orders;
      filter();
      byId('history-content').hidden = false;
      return;
    }
    snapshot = null;
    const result = [];
    let before;
    try {
      for (;;) {
        let query = db.from('inquiry_messages').select('id,game,customer,sender,created_at,body,order_duplicates(order_id)')
          .or('body.like.POE2 주문*,body.like.디아블로4 주문*,body.like.디아블로 주문*')
          .order('id',{ascending:false}).limit(201);
        if (days) query = query.gte('created_at',start.toISOString());
        if (before) query = query.lt('id',before);
        const {data,error} = await query;
        if (request !== generation) return;
        if (error) throw error;
        const batch = [];
        const page = data.slice(0,200);
        for (const {body,sender,...row} of page) {
          if (sender !== row.customer) continue;
          const order = parseOrder(body);
          if (!order || !/^(디아블로4?|POE2) 주문$/.test(order.title)) continue;
          const amount = /^[\d,]+원$/.test(order.total) ? Number(order.total.slice(0,-1).replaceAll(',','')) : null;
          batch.push({...row,order,amount,duplicate:Boolean(row.order_duplicates?.order_id || row.order_duplicates?.length)});
        }
        if (batch.length) {
          const notices = await db.from('inquiry_messages').select('payment_for').in('payment_for',batch.map(item=>item.id));
          if (request !== generation) return;
          if (notices.error) throw notices.error;
          const sent = new Set(notices.data.map(row=>String(row.payment_for)));
          for (const item of batch) result.push({...item,sent:sent.has(String(item.id))});
        }
        if (data.length <= 200) break;
        before = page.at(-1).id;
      }
      snapshot = {today,days,orders:result};
      orders = result;
      filter();
      byId('history-content').hidden = false;
    } catch {
      if (request === generation) status.textContent = '주문 이력을 불러오지 못했습니다. 새로고침을 눌러 주세요.';
    }
  }
  byId('history-period').onchange = () => {
    selectedDay = '';
    load(true);
  };
  byId('history-refresh').onclick = () => load();
  byId('history-game').onchange = byId('history-notice').onchange = () => {
    if (!byId('history-content').hidden) filter();
  };
  more.onclick = showMore;
  return load;
}
