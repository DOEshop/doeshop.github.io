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

export function loadPublicPrices(projectUrl, publishableKey, table) {
  const url = new URL('/rest/v1/' + table, projectUrl);
  url.searchParams.set('select', columns);
  url.searchParams.set('is_hidden', 'eq.false');
  url.searchParams.set('order','sort_rank.asc.nullslast,created_at.asc,id.asc');
  url.searchParams.set('limit',pageSize);
  return readPages(async offset => {
    url.searchParams.set('offset',offset);
    const response = await fetch(url,{headers:{apikey:publishableKey},cache:'no-store'});
    if (!response.ok) throw new Error('Price request failed: ' + response.status);
    return response.json();
  });
}
