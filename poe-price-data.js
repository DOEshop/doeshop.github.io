export async function loadPrices(db, table = 'poe_prices') {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const result = await db.from(table).select(table === 'diablo_prices' ? 'id,category,name,price' : 'id,name,price')
      .order('sort_rank',{ascending:true,nullsFirst:false}).order('created_at').order('id').range(offset, offset + 499);
    if (result.error) throw result.error;
    rows.push(...result.data);
    if (result.data.length < 500) return rows;
  }
}
