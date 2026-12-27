export async function loadPrices(db) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const result = await db.from('poe_prices').select('id,name,price')
      .order('created_at').order('id').range(offset, offset + 499);
    if (result.error) throw result.error;
    rows.push(...result.data);
    if (result.data.length < 500) return rows;
  }
}
