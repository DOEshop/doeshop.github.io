import {projectUrl,publishableKey} from './inquiry-config.js';
import {loadPublicSnapshot} from './poe-price-data.js?v=8';

const tables = new Map([['#poe-prices','poe_prices'],['#diablo-prices','diablo_prices']]);
const entries = new Map();

export function prefetchCatalog(hash) {
  const table = tables.get(hash);
  if (!table) return;
  const previous = entries.get(hash);
  if (previous && (!previous.time || Date.now()-previous.time < 30000)) return previous;
  const entry = {time:0,rows:null};
  entry.pending = loadPublicSnapshot(projectUrl,publishableKey,table).then(snapshot => {
    entry.rows = snapshot.rows;
    entry.revision = snapshot.revision;
    entry.time = Date.now();
    return snapshot;
  }).catch(() => {
    entries.delete(hash);
    return null;
  });
  entries.set(hash,entry);
  return entry;
}
