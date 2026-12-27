import {projectUrl, publishableKey} from './inquiry-config.js';
import {loadPrices} from './poe-price-data.js';

const status = document.getElementById('price-status');
const table = document.getElementById('price-table');
const failure = () => { status.textContent = '가격을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'; };
async function start() {
  const {createClient} = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
  const db = createClient(projectUrl, publishableKey, {auth:{storageKey:'doeshop-public-prices', persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}});
  let version = 0;
  async function refresh() {
    const current = ++version;
    try {
      const prices = await loadPrices(db);
      if (current !== version) return;
      table.tBodies[0].replaceChildren(...prices.map(item => {
        const row = document.createElement('tr');
        row.insertCell().textContent = item.name;
        row.insertCell().textContent = item.price;
        return row;
      }));
      table.hidden = prices.length === 0;
      status.textContent = prices.length ? '' : '아직 등록된 가격이 없습니다.';
    } catch { if (current === version) failure(); }
  }
  db.channel('public-poe-prices').on('postgres_changes',
    {event:'*',schema:'public',table:'poe_prices'},refresh)
    .subscribe(state => { if (state === 'SUBSCRIBED') refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 30000);
  await refresh();
}
start().catch(failure);
