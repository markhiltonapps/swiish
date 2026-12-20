import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, LockKeyhole, Sparkles } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Button, FullPageSpinner, TextInput } from './ui';

/**
 * Shows its children only to a signed-in person. Otherwise it shows first-run setup,
 * sign-in, or (for a temporary password) the "choose a new password" screen.
 */
export default function AuthGate({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  const { loading, user, needsSetup } = useSession();
  if (loading) return <FullPageSpinner />;
  if (!user) return needsSetup ? <SetupForm /> : <SignIn subtitle={subtitle} />;
  if (user.must_change_password) return <ForcedPasswordChange />;
  return <>{children}</>;
}

function Shell({ icon, title, subtitle, children, onSubmit }: { icon: ReactNode; title: string; subtitle: ReactNode; children: ReactNode; onSubmit: (e: FormEvent) => void }) {
  const { appName } = useSession();
  return (
    <div className="flex min-h-screen items-center justify-center p-5">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-7 shadow-xl ring-1 ring-slate-200">
        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-slate-900 text-white">{icon}</div>
          <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">{appName}</p>
          <h1 className="mt-1 text-xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        </div>
        {children}
      </form>
    </div>
  );
}

function useSubmit(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, submit };
}

function SignIn({ subtitle }: { subtitle: string }) {
  const { login } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recover, setRecover] = useState(false);
  const { busy, error, submit } = useSubmit(() => login(email, password));
  if (recover) return <RecoverForm email={email} onDone={() => setRecover(false)} />;
  return (
    <Shell icon={<LockKeyhole className="size-6" />} title="Sign in" subtitle={subtitle} onSubmit={submit}>
      <TextInput label="Email" type="email" autoComplete="username" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
      <TextInput
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && <Alert>{error}</Alert>}
      <Button type="submit" loading={busy} className="w-full py-3">
        Sign in
      </Button>
      <p className="text-center text-sm text-slate-600">
        New here?{' '}
        <Link to="/signup" className="font-semibold text-slate-900 underline">
          Create your free card
        </Link>
      </p>
      <p className="text-center text-xs text-slate-500">
        Forgot your password? Ask your account owner or admin to reset it on the Team page.{' '}
        <button type="button" className="font-medium text-slate-700 underline" onClick={() => setRecover(true)}>
          App owner reset
        </button>
      </p>
    </Shell>
  );
}

function RecoverForm({ email: initialEmail, onDone }: { email: string; onDone: () => void }) {
  const [adminPassword, setAdminPassword] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const { busy, error, submit } = useSubmit(async () => {
    await api('/api/auth/recover', { body: { admin_password: adminPassword, email, password } });
    setDone(true);
  });
  return (
    <Shell
      icon={<KeyRound className="size-6" />}
      title="Reset a password"
      subtitle="For the app owner: uses the ADMIN_PASSWORD set in Cloudflare."
      onSubmit={submit}
    >
      {done ? (
        <Alert kind="success">Password reset. You can sign in with the new password now.</Alert>
      ) : (
        <>
          <TextInput label="Admin password (from Cloudflare)" type="password" required value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} />
          <TextInput label="Email of the login to reset" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <TextInput
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" loading={busy} className="w-full py-3">
            Reset password
          </Button>
        </>
      )}
      <Button type="button" variant="ghost" className="w-full" onClick={onDone}>
        Back to sign in
      </Button>
    </Shell>
  );
}

function SetupForm() {
  const { setup } = useSession();
  const [f, setF] = useState({ admin_password: '', account_name: '', name: '', email: '', password: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const { busy, error, submit } = useSubmit(() => setup(f));
  return (
    <Shell
      icon={<Sparkles className="size-6" />}
      title="Create your login"
      subtitle="One-time setup. Your existing cards and leads will move into your account."
      onSubmit={submit}
    >
      <TextInput
        label="Current admin password"
        type="password"
        autoComplete="off"
        required
        value={f.admin_password}
        onChange={set('admin_password')}
        hint="The ADMIN_PASSWORD you set in Cloudflare. It proves you own this app."
      />
      <TextInput label="Company name" required value={f.account_name} onChange={set('account_name')} />
      <TextInput label="Your name" autoComplete="name" required value={f.name} onChange={set('name')} />
      <TextInput label="Your email" type="email" autoComplete="username" required value={f.email} onChange={set('email')} />
      <TextInput
        label="Choose a password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        value={f.password}
        onChange={set('password')}
        hint="At least 8 characters."
      />
      {error && <Alert>{error}</Alert>}
      <Button type="submit" loading={busy} className="w-full py-3">
        Create account
      </Button>
    </Shell>
  );
}

function ForcedPasswordChange() {
  const { user, logout } = useSession();
  return (
    <div className="flex min-h-screen items-center justify-center p-5">
      <div className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-7 shadow-xl ring-1 ring-slate-200">
        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <KeyRound className="size-6" />
          </div>
          <h1 className="text-xl font-bold">Welcome, {user?.name.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-slate-500">You signed in with a temporary password. Choose your own to continue.</p>
        </div>
        <ChangePasswordForm currentLabel="Temporary password" submitLabel="Save and continue" />
        <Button variant="ghost" className="w-full" onClick={logout}>
          Sign out
        </Button>
      </div>
    </div>
  );
}

export function ChangePasswordForm({ currentLabel = 'Current password', submitLabel = 'Change password', onDone }: { currentLabel?: string; submitLabel?: string; onDone?: () => void }) {
  const { changePassword } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [ok, setOk] = useState(false);
  const { busy, error, submit } = useSubmit(async () => {
    setOk(false);
    if (next !== confirm) throw new Error('The new passwords do not match');
    await changePassword(current, next);
    setCurrent('');
    setNext('');
    setConfirm('');
    setOk(true);
    onDone?.();
  });
  return (
    <form onSubmit={submit} className="space-y-4">
      <TextInput label={currentLabel} type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      <TextInput
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        value={next}
        onChange={(e) => setNext(e.target.value)}
        hint="At least 8 characters."
      />
      <TextInput label="Repeat new password" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {error && <Alert>{error}</Alert>}
      {ok && <Alert kind="success">Password changed. Your other devices have been signed out.</Alert>}
      <Button type="submit" loading={busy} className="w-full">
        {submitLabel}
      </Button>
    </form>
  );
}
