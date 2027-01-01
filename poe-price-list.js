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

let initialPrices;
try { initialPrices = window.frameElement?.initialPrices; } catch { /* External embedding. */ }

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
  } catch { /* Storage can be unavailable in private browsing. */ }
}

let revision = null;
let currentRead;
function refresh(pending) {
  if (!currentRead) {
    currentRead = readSnapshot(pending).finally(() => { currentRead = null; });
  }
  return currentRead;
}

export async function verifyOrderPrices() {
  // A read started before confirmation may have used an older revision.
  while (currentRead) await currentRead;
  return refresh();
}

async function readSnapshot(pending) {
  try {
    const snapshot = await (pending ?? loadPublicSnapshot(projectUrl,publishableKey,source,revision));
    if (!snapshot) throw new Error('Price request failed');
    if (snapshot.rows !== null) {
      catalog.render(snapshot.rows);
      revision = snapshot.revision;
      try {
        sessionStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),rows:snapshot.rows}));
      } catch { /* Prices remain usable when storage is full or unavailable. */ }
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

showRecentPrices();
refresh(initialPrices);
