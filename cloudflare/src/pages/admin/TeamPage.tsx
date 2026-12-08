import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Plus, UserCheck, UserX } from 'lucide-react';
import type { Role, TeamMember } from '../../../shared/types';
import { Alert, Button, Field, Modal, Spinner, TextInput, cx, inputClass } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' };
const ROLE_HELP = 'Members see only their own cards and leads. Admins see everyone’s and can manage the team.';

/** A readable temporary password, e.g. "maple-river-4821". */
function tempPassword(): string {
  const words = ['maple', 'river', 'cedar', 'harbor', 'summit', 'meadow', 'canyon', 'falcon', 'orbit', 'willow', 'ember', 'coral', 'prairie', 'glacier'];
  const r = crypto.getRandomValues(new Uint32Array(3));
  return `${words[r[0] % words.length]}-${words[r[1] % words.length]}-${1000 + (r[2] % 9000)}`;
}

export default function TeamPage() {
  const { user, account } = useSession();
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);
  const [resetFor, setResetFor] = useState<TeamMember | null>(null);

  const load = useCallback(() => {
    api<{ members: TeamMember[] }>('/api/admin/team')
      .then((d) => setMembers(d.members))
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const update = async (m: TeamMember, body: Record<string, unknown>, message: string) => {
    setError('');
    setNotice('');
    try {
      await api(`/api/admin/team/${m.id}`, { method: 'PUT', body });
      setNotice(message);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const canManage = (m: TeamMember) => m.id !== user?.id && m.role !== 'owner';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Team</h1>
          <p className="text-sm text-slate-500">People who can sign in to {account?.name}. {ROLE_HELP}</p>
        </div>
        <Button className="shrink-0" onClick={() => setAdding(true)}>
          <Plus className="size-4" /> Add person
        </Button>
      </div>
      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}
      {!members ? (
        <Spinner />
      ) : (
        <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
          {members.map((m) => (
            <div key={m.id} className={cx('flex flex-wrap items-center gap-3 border-b border-slate-100 p-4 last:border-0', !m.is_active && 'opacity-60')}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {m.name}
                  {m.id === user?.id && <span className="ml-1 text-sm font-normal text-slate-500">(you)</span>}
                  {!m.is_active && <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase">Deactivated</span>}
                  {m.is_active && m.must_change_password && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800 uppercase">Temporary password</span>
                  )}
                </p>
                <p className="truncate text-sm text-slate-500">{m.email}</p>
                <p className="text-xs text-slate-400">
                  {m.card_count} card{m.card_count === 1 ? '' : 's'} · {m.lead_count} lead{m.lead_count === 1 ? '' : 's'} ·{' '}
                  {m.last_login_at ? `last sign-in ${new Date(m.last_login_at.replace(' ', 'T') + 'Z').toLocaleDateString()}` : 'never signed in'}
                </p>
              </div>
              {canManage(m) ? (
                <select
                  className={inputClass + ' w-auto'}
                  value={m.role}
                  onChange={(e) => update(m, { role: e.target.value }, `${m.name} is now ${e.target.value === 'admin' ? 'an admin' : 'a member'}.`)}
                  aria-label={`Role for ${m.name}`}
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              ) : (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{ROLE_LABEL[m.role]}</span>
              )}
              {canManage(m) && (
                <div className="flex gap-1">
                  <Button variant="ghost" className="px-2" onClick={() => setResetFor(m)} aria-label={`Reset password for ${m.name}`} title="Reset password">
                    <KeyRound className="size-4" />
                  </Button>
                  {m.is_active ? (
                    <Button
                      variant="ghost"
                      className="px-2 text-red-600 hover:bg-red-50"
                      title="Deactivate"
                      aria-label={`Deactivate ${m.name}`}
                      onClick={() =>
                        confirm(`Deactivate ${m.name}? They are signed out and can't sign in. Their cards and leads stay in your account.`) &&
                        update(m, { is_active: false }, `${m.name} was deactivated.`)
                      }
                    >
                      <UserX className="size-4" />
                    </Button>
                  ) : (
                    <Button variant="ghost" className="px-2" title="Reactivate" aria-label={`Reactivate ${m.name}`} onClick={() => update(m, { is_active: true }, `${m.name} can sign in again.`)}>
                      <UserCheck className="size-4" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <AddPersonModal
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={(msg) => {
          setAdding(false);
          setNotice(msg);
          load();
        }}
      />
      <ResetPasswordModal
        member={resetFor}
        onClose={() => setResetFor(null)}
        onDone={(msg) => {
          setResetFor(null);
          setNotice(msg);
          load();
        }}
      />
    </div>
  );
}

function credentialsMessage(name: string, email: string, password: string): string {
  return `Send ${name} these sign-in details: ${window.location.origin}/app · ${email} · temporary password ${password}. They'll choose their own password when they first sign in.`;
}

function AddPersonModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (msg: string) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'member' | 'admin'>('member');
  const [password, setPassword] = useState(tempPassword);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName('');
    setEmail('');
    setRole('member');
    setPassword(tempPassword());
    setError('');
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/admin/team', { body: { name, email, role, password } });
      onAdded(credentialsMessage(name, email.trim().toLowerCase(), password));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Add a person">
      <form onSubmit={submit} className="space-y-4">
        <TextInput label="Name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <TextInput label="Email (their login)" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Role" hint={ROLE_HELP}>
          {(id) => (
            <select id={id} className={inputClass} value={role} onChange={(e) => setRole(e.target.value as 'member' | 'admin')}>
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          )}
        </Field>
        <TextInput
          label="Temporary password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="Share this with them. They must change it the first time they sign in."
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={busy} className="w-full">
          Add person
        </Button>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ member, onClose, onDone }: { member: TeamMember | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [password, setPassword] = useState(tempPassword);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPassword(tempPassword());
    setError('');
  }, [member]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/admin/team/${member.id}`, { method: 'PUT', body: { password } });
      onDone(credentialsMessage(member.name, member.email, password));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(member)} onClose={onClose} title={`Reset password for ${member?.name ?? ''}`}>
      <form onSubmit={submit} className="space-y-4">
        <TextInput
          label="New temporary password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="They are signed out everywhere and must choose a new password at next sign-in."
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={busy} className="w-full">
          Reset password
        </Button>
      </form>
    </Modal>
  );
}
