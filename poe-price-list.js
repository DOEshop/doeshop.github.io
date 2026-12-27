import {projectUrl, publishableKey} from './inquiry-config.js';
import {loadPrices} from './poe-price-data.js?v=4';

const status = document.getElementById('price-status');
import {createCatalog} from './diablo-catalog.js?v=6';
const groups = document.getElementById('price-list');
const isPoe = groups.dataset.game === 'poe';
const source = isPoe ? 'poe_prices' : 'diablo_prices';
const failure = () => { status.textContent = '가격을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'; };
async function start() {
  const {createClient} = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
  const db = createClient(projectUrl, publishableKey, {auth:{storageKey:'doeshop-public-prices', persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}});
  const catalog = createCatalog(groups, isPoe ? 'POE2' : '디아블로4');
  let version = 0;
  async function refresh() {
    const current = ++version;
    try {
      const prices = await loadPrices(db,source);
      if (current !== version) return;
      catalog.render(prices);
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
