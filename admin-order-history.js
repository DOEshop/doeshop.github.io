import {parseOrder, renderOrder, gameIdentity} from './order-review.js?v=6';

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
  let shown = 0;

  function showMore() {
    const batch = visible.slice(shown,shown+25);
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
    more.hidden = shown >= visible.length;
  }

  function filter() {
    const game = byId('history-game').value;
    const notice = byId('history-notice').value;
    visible = orders.filter(item => (!game || item.game === game) &&
      (!notice || item.sent === (notice === 'sent')));
    totals();
    list.replaceChildren();
    shown = 0;
    showMore();
    status.textContent = visible.length ? '' : '이 조건에 해당하는 주문이 없습니다.';
  }

  function totals() {
    const priced = visible.filter(item => item.amount !== null);
    byId('history-count').textContent = won.format(visible.length)+'건';
    byId('history-amount').textContent = won.format(priced.reduce((sum,item)=>sum+item.amount,0))+'원';
    let sentAmount = 0;
    let excludedAmount = 0;
    for (const item of priced) {
      if (!item.sent) continue;
      if (item.duplicate) excludedAmount += item.amount;
      else sentAmount += item.amount;
    }
    byId('history-excluded-amount').textContent = won.format(excludedAmount)+'원';
    byId('history-sent-amount').textContent = won.format(sentAmount)+'원';
    byId('history-quote').textContent = won.format(visible.filter(item=>item.amount === null).length)+'건';
    byId('history-pending').textContent = won.format(visible.filter(item=>!item.sent).length)+'건';
  }

  async function load() {
    const request = ++generation;
    const days = Number(byId('history-period').value);
    byId('history-content').hidden = true;
    status.textContent = '주문 이력을 불러오는 중입니다.';
    const start = new Date();
    start.setTime(Math.floor((start.getTime()+9*3600000)/86400000)*86400000-9*3600000-(days-1)*86400000);
    const result = [];
    let before;
    try {
      for (;;) {
        let query = db.from('inquiry_messages').select('id,game,customer,sender,created_at,body,order_duplicates(order_id)')
          .or('body.like.POE2 주문*,body.like.디아블로4 주문*,body.like.디아블로 주문*')
          .order('id',{ascending:false}).limit(100);
        if (days) query = query.gte('created_at',start.toISOString());
        if (before) query = query.lt('id',before);
        const {data,error} = await query;
        if (request !== generation) return;
        if (error) throw error;
        const batch = [];
        for (const {body,sender,...row} of data) {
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
        if (data.length < 100) break;
        before = data.at(-1).id;
      }
      orders = result;
      filter();
      byId('history-content').hidden = false;
    } catch {
      if (request === generation) status.textContent = '주문 이력을 불러오지 못했습니다. 새로고침을 눌러 주세요.';
    }
  }
  byId('history-period').onchange = byId('history-refresh').onclick = load;
  byId('history-game').onchange = byId('history-notice').onchange = () => {
    if (!byId('history-content').hidden) filter();
  };
  more.onclick = showMore;
  return load;
}
