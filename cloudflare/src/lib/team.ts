import { useEffect, useState } from 'react';
import type { TeamMember } from '../../shared/types';
import { api } from './api';

/** Everyone in the account (owners and admins only; members get an empty list). */
export function useTeam(enabled: boolean): TeamMember[] {
  const [members, setMembers] = useState<TeamMember[]>([]);
  useEffect(() => {
    if (!enabled) return;
    api<{ members: TeamMember[] }>('/api/admin/team')
      .then((d) => setMembers(d.members))
      .catch(() => undefined);
  }, [enabled]);
  return members;
}
