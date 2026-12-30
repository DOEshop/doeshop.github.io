import {projectUrl,publishableKey} from './inquiry-config.js';
import {loadPublicPrices} from './poe-price-data.js?v=6';

const tables = new Map([['#poe-prices','poe_prices'],['#diablo-prices','diablo_prices']]);
const entries = new Map();

export function prefetchCatalog(hash) {
  const table = tables.get(hash);
  if (!table) return;
  const previous = entries.get(hash);
  if (previous && (!previous.time || Date.now()-previous.time < 30000)) return previous;
  const entry = {time:0,rows:null};
  entry.pending = loadPublicPrices(projectUrl,publishableKey,table).then(rows => {
    entry.rows = rows;
    entry.time = Date.now();
    return rows;
  }).catch(() => {
    entries.delete(hash);
    return null;
  });
  entries.set(hash,entry);
  return entry;
}
