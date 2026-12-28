import {projectUrl, publishableKey} from './inquiry-config.js';
import {loadPublicPrices} from './poe-price-data.js?v=6';

const status = document.getElementById('price-status');
import {createCatalog} from './diablo-catalog.js?v=11';
const groups = document.getElementById('price-list');
const isPoe = groups.dataset.game === 'poe';
const source = isPoe ? 'poe_prices' : 'diablo_prices';
const failure = () => { status.textContent = '가격을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'; };
const catalog = createCatalog(groups, isPoe ? 'POE2' : '디아블로4');
let fetching = false;
let refreshAgain = false;

async function refresh() {
  if (fetching) {
    refreshAgain = true;
    return;
  }
  fetching = true;
  try {
    const prices = await loadPublicPrices(projectUrl,publishableKey,source);
    catalog.render(prices);
    status.textContent = prices.length ? '' : '아직 등록된 가격이 없습니다.';
  } catch {
    failure();
  } finally {
    fetching = false;
    if (refreshAgain) {
      refreshAgain = false;
      refresh();
    }
  }
}

let refreshTimer;
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refresh,100);
}

async function subscribe() {
  const {createClient} = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
  const db = createClient(projectUrl, publishableKey, {auth:{storageKey:'doeshop-public-prices', persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}});
  db.channel('public-' + source).on('postgres_changes',
    {event:'*',schema:'public',table:source},scheduleRefresh)
    .subscribe(state => { if (state === 'SUBSCRIBED') scheduleRefresh(); });
}

refresh();
// Polling and returning to the tab also pick up changes if Realtime is unavailable.
subscribe().catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleRefresh(); });
setInterval(() => { if (!document.hidden) scheduleRefresh(); },30000);
