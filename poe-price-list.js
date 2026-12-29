import {projectUrl, publishableKey} from './inquiry-config.js';
import {loadPublicPrices} from './poe-price-data.js?v=6';

const status = document.getElementById('price-status');
import {createCatalog} from './diablo-catalog.js?v=11';
const groups = document.getElementById('price-list');
const isPoe = groups.dataset.game === 'poe';
const source = isPoe ? 'poe_prices' : 'diablo_prices';
const failure = () => { status.textContent = '가격을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'; };
const catalog = createCatalog(groups, isPoe ? 'POE2' : '디아블로4');
const cacheKey = 'doeshop-public-prices-v1:' + source;
const maxPreviewAge = 5 * 60 * 1000;
const orderButton = document.getElementById('order-inquiry');
let preview = false;

function showRecentPrices() {
  try {
    const entry = JSON.parse(sessionStorage.getItem(cacheKey));
    if (!entry || !Number.isFinite(entry.time) || entry.time > Date.now() ||
        Date.now() - entry.time > maxPreviewAge || !Array.isArray(entry.rows) || !entry.rows.length) return;
    if (!entry.rows.every(row => row && typeof row.name === 'string' && typeof row.price === 'string' && row.id != null)) return;
    catalog.render(entry.rows);
    groups.inert = true;
    orderButton.disabled = true;
    preview = true;
    status.textContent = '최근 시세입니다. 최신 가격을 확인하고 있습니다.';
  } catch { /* Storage can be unavailable in private browsing. */ }
}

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
    if (preview) {
      groups.inert = false;
      orderButton.disabled = false;
      preview = false;
    }
    catalog.render(prices);
    try {
      sessionStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),rows:prices}));
    } catch { /* Prices remain usable when storage is full or unavailable. */ }
    status.textContent = prices.length ? '' : '아직 등록된 가격이 없습니다.';
  } catch {
    if (preview) status.textContent = '최근 시세입니다. 최신 가격을 확인한 후 주문할 수 있습니다.';
    else failure();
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

function subscribe() {
  if (!window.supabase) return;
  const {createClient} = window.supabase;
  const db = createClient(projectUrl, publishableKey, {auth:{storageKey:'doeshop-public-prices', persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}});
  db.channel('public-' + source).on('postgres_changes',
    {event:'*',schema:'public',table:source},scheduleRefresh)
    .subscribe(state => { if (state === 'SUBSCRIBED') scheduleRefresh(); });
}

showRecentPrices();
refresh();
// Polling and returning to the tab also pick up changes if Realtime is unavailable.
if (window.supabase) subscribe();
else window.addEventListener('load',subscribe,{once:true});
document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleRefresh(); });
setInterval(() => { if (!document.hidden) scheduleRefresh(); },30000);
