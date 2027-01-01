import {parseOrder} from './order-review.js?v=7';

const emptyCounts = () => ({diablo:0,poe:0,mobile:0,pc:0,unknown:0});
const koreaDay = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});

async function loadDailyOrders(db, days, isCurrent) {
  const counts = new Map(days.map(row => [row.day,emptyCounts()]));
  const start = days.at(-1).day+'T00:00:00+09:00';
  const end = new Date(Date.parse(days[0].day+'T00:00:00+09:00')+86400000).toISOString();
  let before;
  while (isCurrent()) {
    let query = db.from('inquiry_messages').select('id,game,sender,customer,body,created_at')
      .or('body.like.POE2 주문*,body.like.디아블로4 주문*,body.like.디아블로 주문*')
      .is('payment_for',null).gte('created_at',start).lt('created_at',end)
      .order('id',{ascending:false}).limit(200);
    if (before) query = query.lt('id',before);
    const {data,error} = await query;
    if (error) throw error;
    for (const row of data) {
      if (row.sender !== row.customer || !/^(디아블로4?|POE2) 주문\n/.test(row.body) || !row.body.includes('\n\n주문 정보\n')) continue;
      const bucket = counts.get(koreaDay.format(new Date(row.created_at)));
      bucket[row.game]++;
      bucket[parseOrder(row.body)?.device || 'unknown']++;
    }
    if (data.length < 200) break;
    before = data.at(-1).id;
  }
  return counts;
}

export function setupStatistics(db) {
  const byId = id => document.getElementById(id);
  const period = byId('stats-period');
  const message = byId('stats-message');
  const format = new Intl.NumberFormat('ko-KR');
  let generation = 0;
  let liveGeneration = 0;
  async function refreshLive() {
    const request = ++liveGeneration;
    try {
      const {data,error} = await db.rpc('shop_live_devices');
      if (request !== liveGeneration) return;
      if (error || !Array.isArray(data)) throw new Error();
      for (const key of ['visitors','diablo','poe']) {
        const rows = key === 'visitors' ? data : data.filter(row => row.screen === key);
        const counts = ['mobile','pc','unclassified'].map(device =>
          rows.reduce((sum,row) => sum + Number(row[device]),0));
        byId('live-'+key).textContent = format.format(counts.reduce((sum,n) => sum+n,0))+'명';
        byId('devices-'+key).textContent = counts.map((n,i) =>
          ['모바일','PC','미분류'][i]+' '+format.format(n)+'명').join(' · ');
      }
      byId('live-updated').textContent = '최근 갱신 '+new Date().toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'});
    } catch {
      if (request !== liveGeneration) return;
      for (const key of ['visitors','diablo','poe']) {
        byId('live-'+key).textContent = '—';
        byId('devices-'+key).textContent = '';
      }
      byId('live-updated').textContent = '접속자 수를 불러오지 못했습니다. 새로고침을 눌러 주세요.';
    }
  }
  let snapshot;
  function renderDaily(data,dailyOrders,updated) {
    const today = data[0];
    if (dailyOrders) {
      for (const row of data) {
        const counts = dailyOrders.get(row.day);
        row.orders = counts.diablo + counts.poe;
      }
    }
    for (const key of ['visitors','views','rooms','orders']) byId('today-'+key).textContent = format.format(today[key]);
    byId('stats-rows').replaceChildren(...data.map(row => {
      const tr = document.createElement('tr');
      for (const key of ['day','visitors','mobile','pc','unclassified','views','diablo','poe','rooms','orders']) {
        const cell = document.createElement(key==='day'?'th':'td');
        if (key==='day') cell.scope='row';
        cell.textContent = key==='day' ? row.day.slice(5).replace('-','.') : format.format(row[key]);
        tr.append(cell);
      }
      const counts = dailyOrders?.get(row.day);
      for (const key of ['mobile','pc','unknown','diablo','poe']) {
        const cell = tr.insertCell();
        cell.textContent = counts ? format.format(counts[key]) : '—';
      }
      return tr;
    }));
    byId('stats-content').hidden = false;
    message.textContent = !dailyOrders ? '주문 세부 집계를 불러오지 못했습니다. 새로고침해 주세요.' : '갱신 '+updated.toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'});
  }
  async function loadDaily(reuse = false) {
    const request = ++generation;
    const days = Number(period.value);
    if (reuse && snapshot?.rows.length >= days && snapshot.rows[0].day === koreaDay.format(new Date())) {
      renderDaily(snapshot.rows.slice(0,days),snapshot.dailyOrders,snapshot.updated);
      return;
    }
    snapshot = null;
    message.textContent = '통계를 불러오는 중입니다.';
    try {
      const {data,error} = await db.rpc('shop_daily_device_stats',{days_back:days});
      if (request !== generation) return;
      if (error || !data?.length) throw new Error();
      let dailyOrders;
      try {
        dailyOrders = await loadDailyOrders(db,data,() => request === generation);
      } catch { /* Keep visit totals available if the breakdown cannot be loaded. */ }
      if (request !== generation) return;
      const updated = new Date();
      if (dailyOrders) snapshot = {rows:data, dailyOrders, updated};
      renderDaily(data,dailyOrders,updated);
    } catch {
      if (request !== generation) return;
      byId('stats-content').hidden = true;
      message.textContent = '통계를 불러오지 못했습니다. 새로고침을 눌러 주세요.';
    }
  }
  function load() {
    return Promise.all([refreshLive(),loadDaily()]);
  }
  period.onchange = () => loadDaily(true);
  byId('stats-refresh').onclick = load;
  return load;
}
