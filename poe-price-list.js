import {projectUrl, publishableKey} from './inquiry-config.js';
import {loadPublicPrices} from './poe-price-data.js?v=6';

const status = document.getElementById('price-status');
import {createCatalog} from './diablo-catalog.js?v=15';
const groups = document.getElementById('price-list');
const isPoe = groups.dataset.game === 'poe';
const source = isPoe ? 'poe_prices' : 'diablo_prices';
const retry = document.getElementById('price-retry');
function setStatus(text, failed = false) {
  if (status.textContent !== text) status.textContent = text;
  retry.hidden = !failed;
}
retry.onclick = () => {
  setStatus('가격 확인 중');
  refresh();
};
const catalog = createCatalog(groups, isPoe ? 'POE2' : '디아블로4');
const cacheKey = 'doeshop-public-prices-v1:' + source;
const maxPreviewAge = 5 * 60 * 1000;
const orderButton = document.getElementById('order-inquiry');
let preview = false;

let fromHome;
try { fromHome = window.frameElement?.catalogPrefetch; } catch { /* External embedding. */ }

function showRecentPrices() {
  try {
    let entry = fromHome?.time ? fromHome : null;
    try {
      const saved = JSON.parse(sessionStorage.getItem(cacheKey));
      if (saved && (!entry || saved.time > entry.time)) entry = saved;
    } catch { /* Home preloading also works without browser storage. */ }
    if (!entry || !Number.isFinite(entry.time) || entry.time > Date.now() ||
        Date.now() - entry.time > maxPreviewAge || !Array.isArray(entry.rows) || !entry.rows.length) return;
    if (!entry.rows.every(row => row && typeof row.name === 'string' && typeof row.price === 'string' && row.id != null)) return;
    catalog.render(entry.rows);
    groups.inert = true;
    orderButton.disabled = true;
    preview = true;
  } catch { /* Storage can be unavailable in private browsing. */ }
}

let fetching = false;
let refreshAgain = false;

async function refresh(pending) {
  if (fetching) {
    refreshAgain = true;
    return;
  }
  fetching = true;
  try {
    const prices = (pending && await pending) ?? await loadPublicPrices(projectUrl,publishableKey,source);
    if (preview) {
      groups.inert = false;
      orderButton.disabled = false;
      preview = false;
    }
    catalog.render(prices);
    try {
      sessionStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),rows:prices}));
    } catch { /* Prices remain usable when storage is full or unavailable. */ }
    setStatus(prices.length ? '✓ 최신 시세' : '등록 품목 없음');
  } catch {
    setStatus(preview ? '최근 시세 표시 중. 최신 가격 확인 실패' : '가격 조회 실패', true);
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
refresh(fromHome && (!fromHome.time || Date.now()-fromHome.time < 1000) ? fromHome.pending : null);
// Polling and returning to the tab also pick up changes if Realtime is unavailable.
if (window.supabase) subscribe();
else window.addEventListener('load',subscribe,{once:true});
document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleRefresh(); });
setInterval(() => { if (!document.hidden) scheduleRefresh(); },30000);
