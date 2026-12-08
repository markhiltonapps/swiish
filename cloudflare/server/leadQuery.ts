// Shared filtering for the leads list and CSV export.
export function leadFilters(url: URL): { where: string; binds: (string | number)[] } {
  const clauses: string[] = [];
  const binds: (string | number)[] = [];
  const cardId = url.searchParams.get('card_id');
  if (cardId === 'none') clauses.push('l.card_id IS NULL');
  else if (cardId && /^\d+$/.test(cardId)) {
    clauses.push('l.card_id = ?');
    binds.push(Number(cardId));
  }
  const source = url.searchParams.get('source');
  if (source === 'exchange' || source === 'scan') {
    clauses.push('l.source = ?');
    binds.push(source);
  }
  const q = url.searchParams.get('q')?.trim().slice(0, 100);
  if (q) {
    const like = "LIKE ? ESCAPE '\\'";
    clauses.push(`(l.name ${like} OR l.email ${like} OR l.company ${like} OR l.phone ${like})`);
    const pattern = `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`;
    binds.push(pattern, pattern, pattern, pattern);
  }
  return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', binds };
}
