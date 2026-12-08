import { useState, type FormEvent } from 'react';
import { LockKeyhole } from 'lucide-react';
import { errorMessage } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Button, TextInput } from './ui';

export default function LoginForm({ title, subtitle, pinMode }: { title: string; subtitle: string; pinMode?: boolean }) {
  const { login, appName } = useSession();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-5">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-3xl bg-white p-7 shadow-xl ring-1 ring-slate-200">
        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <LockKeyhole className="size-6" />
          </div>
          <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">{appName}</p>
          <h1 className="mt-1 text-xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        </div>
        <TextInput
          label={pinMode ? 'PIN or admin password' : 'Admin password'}
          type="password"
          autoComplete="current-password"
          inputMode={pinMode ? 'text' : undefined}
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={busy} className="w-full py-3">
          Sign in
        </Button>
      </form>
    </div>
  );
}
