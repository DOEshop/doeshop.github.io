import {projectUrl, publishableKey} from './inquiry-config.js';
import {loadPrices} from './poe-price-data.js?v=4';

const status = document.getElementById('price-status');
const table = document.getElementById('price-table');
const groups = document.getElementById('price-list');
const source = groups ? 'diablo_prices' : 'poe_prices';
function renderPriceTable(prices) {
  const bodies = [];
  let previous;
  let body;
  for (const item of prices) {
    if (!body || previous !== item.category) {
      body = document.createElement('tbody');
      const heading = document.createElement('th');
      heading.scope = 'rowgroup';
      heading.colSpan = 2;
      heading.textContent = item.category || '미분류';
      body.insertRow().append(heading);
      bodies.push(body);
      previous = item.category;
    }
    const row = body.insertRow();
    row.insertCell().textContent = item.name;
    row.insertCell().textContent = item.price;
  }
  table.replaceChildren(table.tHead, ...bodies);
}
const failure = () => { status.textContent = '가격을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'; };
async function start() {
  const {createClient} = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
  const db = createClient(projectUrl, publishableKey, {auth:{storageKey:'doeshop-public-prices', persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}});
  const catalog = groups ? (await import('./diablo-catalog.js')).createCatalog(groups) : null;
  let version = 0;
  async function refresh() {
    const current = ++version;
    try {
      const prices = await loadPrices(db,source);
      if (current !== version) return;
      if (groups) {
        catalog.render(prices);
      } else {
        renderPriceTable(prices);
        table.hidden = prices.length === 0;
      }
      status.textContent = prices.length ? '' : '아직 등록된 가격이 없습니다.';
    } catch { if (current === version) failure(); }
  }
  let refreshTimer;
  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh,100);
  }
  db.channel('public-' + source).on('postgres_changes',
    {event:'*',schema:'public',table:source},scheduleRefresh)
    .subscribe(state => { if (state === 'SUBSCRIBED') refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 30000);
  await refresh();
}
start().catch(failure);
