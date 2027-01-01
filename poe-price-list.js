import {projectUrl, publishableKey} from './inquiry-config.js';
import {loadPublicSnapshot} from './poe-price-data.js?v=8';

const status = document.getElementById('price-status');
import {createCatalog} from './diablo-catalog.js?v=16';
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

let revision = null;
let currentRead;
let refreshAgain = false;

function refresh(pending) {
  if (currentRead) {
    refreshAgain = true;
    return currentRead;
  }
  currentRead = readSnapshot(pending).finally(() => {
    currentRead = null;
    if (refreshAgain) {
      refreshAgain = false;
      refresh();
    }
  });
  return currentRead;
}

export async function verifyOrderPrices() {
  // A read started before confirmation may have used an older revision.
  while (currentRead) await currentRead;
  return refresh();
}

async function readSnapshot(pending) {
  try {
    let snapshot = pending && await pending;
    if (!snapshot) snapshot = await loadPublicSnapshot(projectUrl,publishableKey,source,revision);
    if (snapshot.rows !== null) {
      catalog.render(snapshot.rows);
      revision = snapshot.revision;
      try {
        sessionStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),rows:snapshot.rows}));
      } catch { /* Prices remain usable when storage is full or unavailable. */ }
      if (fromHome) {
        Object.assign(fromHome,{time:Date.now(),rows:snapshot.rows,revision,pending:Promise.resolve(snapshot)});
      }
      setStatus(snapshot.rows.length ? '✓ 최신 시세' : '등록 품목 없음');
    } else {
      setStatus(groups.querySelector('.item-price') ? '✓ 최신 시세' : '등록 품목 없음');
    }
    if (preview) {
      groups.inert = false;
      orderButton.disabled = false;
      preview = false;
    }
    return true;
  } catch {
    setStatus(preview ? '최근 시세 표시 중. 최신 가격 확인 실패' : '가격 조회 실패', true);
    return false;
  }
}

let refreshTimer;
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refresh,100);
}

let pollTimer;
let pollDelay;
function setPolling(connected) {
  const delay = connected ? 120000 : 30000;
  if (delay === pollDelay) return;
  pollDelay = delay;
  clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (!document.hidden) scheduleRefresh(); },delay);
}

function subscribe() {
  if (!window.supabase) return;
  const {createClient} = window.supabase;
  const db = createClient(projectUrl, publishableKey, {auth:{storageKey:'doeshop-public-prices', persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}});
  db.channel('public-' + source).on('postgres_changes',
    {event:'UPDATE',schema:'public',table:'catalog_versions',filter:'catalog=eq.'+source},event => {
      if (event.new.revision !== revision) scheduleRefresh();
    })
    .subscribe(state => {
      const connected = state === 'SUBSCRIBED';
      setPolling(connected);
      if (connected) scheduleRefresh();
    });
}

showRecentPrices();
const oldPrefetch = fromHome?.time && Date.now()-fromHome.time >= 1000;
if (oldPrefetch) {
  // Keep the existing preview read-only until its version is confirmed.
  catalog.render(fromHome.rows);
  revision = fromHome.revision;
  preview = true;
  groups.inert = true;
  orderButton.disabled = true;
}
refresh(oldPrefetch ? null : fromHome?.pending);
// Polling and returning to the tab also pick up changes if Realtime is unavailable.
setPolling(false);
if (window.supabase) subscribe();
else window.addEventListener('load',subscribe,{once:true});
document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleRefresh(); });
