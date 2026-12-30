export function setupStatistics(db) {
  const byId = id => document.getElementById(id);
  const period = byId('stats-period');
  const message = byId('stats-message');
  const format = new Intl.NumberFormat('ko-KR');
  let generation = 0;
  let loadingLive = false;
  async function refreshLive() {
    if (loadingLive || location.hash !== '#stats' || document.hidden) return;
    loadingLive = true;
    try {
      const {data,error} = await db.rpc('shop_live_devices');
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
      for (const key of ['visitors','diablo','poe']) {
        byId('live-'+key).textContent = '—';
        byId('devices-'+key).textContent = '';
      }
      byId('live-updated').textContent = '연결을 확인하는 중입니다. 잠시 후 다시 조회합니다.';
    } finally {
      loadingLive = false;
    }
  }
  window.setInterval(refreshLive,15000);
  document.addEventListener('visibilitychange',refreshLive);
  async function load() {
    refreshLive();
    const request = ++generation;
    const days = Number(period.value);
    message.textContent = '통계를 불러오는 중입니다.';
    try {
      const {data,error} = await db.rpc('shop_daily_device_stats',{days_back:days});
      if (request !== generation) return;
      if (error || !data?.length) throw new Error();
      const today = data[0];
      for (const key of ['visitors','views','rooms','orders']) byId('today-'+key).textContent = format.format(today[key]);
      byId('stats-rows').replaceChildren(...data.map(row => {
        const tr = document.createElement('tr');
        for (const key of ['day','visitors','mobile','pc','unclassified','views','diablo','poe','rooms','orders']) {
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
