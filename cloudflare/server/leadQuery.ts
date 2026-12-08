import type { AuthUser } from './auth';
import { isManager } from '../shared/types';
import { leadScope } from './auth';

// Shared filtering for the leads list and CSV export, always limited to what the user may see.
export function leadFilters(url: URL, user: AuthUser): { where: string; binds: (string | number)[] } {
  const scope = leadScope(user, 'l');
  const clauses: string[] = [scope.sql];
  const binds: (string | number)[] = [...scope.binds];
  const userId = url.searchParams.get('user_id');
  if (isManager(user.role) && userId && /^\d+$/.test(userId)) {
    clauses.push('l.user_id = ?');
    binds.push(Number(userId));
  }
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
  return { where: `WHERE ${clauses.join(' AND ')}`, binds };
}
