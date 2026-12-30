const columns = 'id,category,name,price';
const pageSize = 500;

async function readPages(fetchPage) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchPage(offset);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function loadPrices(db, table = 'poe_prices') {
  return readPages(async offset => {
    const result = await db.from(table).select(columns + ',is_hidden,individually_hidden,category_hidden')
      .order('sort_rank',{ascending:true,nullsFirst:false}).order('created_at').order('id').range(offset, offset + pageSize - 1);
    if (result.error) throw result.error;
    return result.data;
  });
}

export async function loadPublicSnapshot(projectUrl,publishableKey,table,revision = null) {
  const response = await fetch(new URL('/rest/v1/rpc/public_catalog_snapshot',projectUrl),{
    method:'POST', cache:'no-store',
    headers:{apikey:publishableKey,'Content-Type':'application/json'},
    body:JSON.stringify({catalog_name:table,known_revision:revision})
  });
  if (!response.ok) throw new Error('Price request failed: '+response.status);
  return response.json();
}
