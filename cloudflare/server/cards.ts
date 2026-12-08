import { isManager } from '../shared/types';
import type { AuthUser } from './auth';
import { HttpError } from './http';

/**
 * Who a card belongs to. Members always own their cards; owners and admins may pick
 * anyone active in their own account (default: themselves).
 */
export async function resolveCardOwner(db: D1Database, user: AuthUser, requested: unknown): Promise<number> {
  if (!isManager(user.role)) return user.id;
  const id = Number(requested);
  if (!requested || !Number.isInteger(id) || id === user.id) return user.id;
  const row = await db
    .prepare('SELECT id FROM users WHERE id = ? AND account_id = ? AND is_active = 1')
    .bind(id, user.account_id)
    .first<{ id: number }>();
  if (!row) throw new HttpError(400, 'Choose a person from your team as the card owner');
  return row.id;
}
