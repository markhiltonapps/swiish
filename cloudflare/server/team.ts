import type { Role, TeamMember } from '../shared/types';
import { HttpError } from './http';

export const TEAM_SELECT = `SELECT u.id, u.name, u.email, u.role, u.is_active, u.must_change_password, u.last_login_at, u.created_at,
  (SELECT COUNT(*) FROM cards c WHERE c.owner_user_id = u.id) AS card_count,
  (SELECT COUNT(*) FROM leads l WHERE l.user_id = u.id) AS lead_count
  FROM users u`;

export interface TeamRow extends Omit<TeamMember, 'is_active' | 'must_change_password'> {
  is_active: number;
  must_change_password: number;
}

export function toTeamMember(r: TeamRow): TeamMember {
  return { ...r, is_active: r.is_active === 1, must_change_password: r.must_change_password === 1 };
}

/** Roles that can be given from the Team page. "owner" is set only when an account is created. */
export function assignableRole(value: unknown): Exclude<Role, 'owner'> {
  if (value === 'admin' || value === 'member') return value;
  throw new HttpError(400, 'Role must be admin or member');
}

export function isUniqueEmailError(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed: users\.email/i.test(err.message);
}

export const EMAIL_TAKEN = 'That email address already has a login';
