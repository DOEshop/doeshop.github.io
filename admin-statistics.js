export function setupStatistics(db) {
  const byId = id => document.getElementById(id);
  const period = byId('stats-period');
  const message = byId('stats-message');
  const format = new Intl.NumberFormat('ko-KR');
  let generation = 0;
  async function load() {
    const request = ++generation;
    const days = Number(period.value);
    message.textContent = '통계를 불러오는 중입니다.';
    try {
      const {data,error} = await db.rpc('shop_daily_stats',{days_back:days});
      if (request !== generation) return;
      if (error || !data?.length) throw new Error();
      const today = data[0];
      for (const key of ['visitors','views','rooms','orders']) byId('today-'+key).textContent = format.format(today[key]);
      byId('stats-rows').replaceChildren(...data.map(row => {
        const tr = document.createElement('tr');
        for (const key of ['day','visitors','views','diablo','poe','rooms','orders']) {
          const cell = document.createElement(key==='day'?'th':'td');
          if (key==='day') cell.scope='row';
          cell.textContent = key==='day' ? row.day.slice(5).replace('-','.') : format.format(row[key]);
          tr.append(cell);
        }
        return tr;
      }));
      byId('stats-content').hidden = false;
      message.textContent = '갱신 '+new Date().toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'});
    } catch {
      if (request !== generation) return;
      byId('stats-content').hidden = true;
      message.textContent = '통계를 불러오지 못했습니다. 새로고침을 눌러 주세요.';
    }
  }
  period.onchange = byId('stats-refresh').onclick = load;
  return load;
}
