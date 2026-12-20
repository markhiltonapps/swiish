import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Check, Sparkles } from 'lucide-react';
import { FREE_FEATURES, PRO_FEATURES, PRO_PRICE, TRIAL_DAYS } from '../../shared/plans';
import { Alert, Button, FullPageSpinner, TextInput } from '../components/ui';
import { errorMessage } from '../lib/api';
import { useSession } from '../lib/session';

/** Self-serve sign-up: a free account in one step, then straight into making the first card. */
export default function Signup() {
  const { loading, user, needsSetup, signup, appName } = useSession();
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', email: '', password: '', company: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  if (loading) return <FullPageSpinner />;
  // First run of a fresh install: the app owner sets up on /admin, not here.
  if (needsSetup) return <Navigate to="/admin" replace />;
  if (user && !busy) return <Navigate to="/app" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signup(f);
      navigate('/admin/cards/new?welcome=1', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-5">
      <div className="grid w-full max-w-3xl gap-6 md:grid-cols-[1fr_1.1fr] md:items-center">
        <div className="order-2 space-y-4 md:order-1">
          <div>
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Free forever</p>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
              {FREE_FEATURES.map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-slate-900 p-4 text-white">
            <p className="text-xs font-semibold tracking-wider text-amber-300 uppercase">
              Pro · {PRO_PRICE} per person / month
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-200">
              {PRO_FEATURES.map((t) => (
                <li key={t} className="flex gap-2">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-amber-300" /> {t}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-400">Try Pro free for {TRIAL_DAYS} days whenever you’re ready.</p>
          </div>
        </div>

        <form onSubmit={submit} className="order-1 space-y-4 rounded-3xl bg-white p-7 shadow-xl ring-1 ring-slate-200 md:order-2">
          <div className="text-center">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <Sparkles className="size-6" />
            </div>
            <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">{appName}</p>
            <h1 className="mt-1 text-xl font-bold">Create your free card</h1>
            <p className="mt-1 text-sm text-slate-500">No credit card needed.</p>
          </div>
          <TextInput label="Your name" autoComplete="name" required autoFocus value={f.name} onChange={set('name')} />
          <TextInput label="Email" type="email" autoComplete="username" required value={f.email} onChange={set('email')} hint="This is how you’ll sign in." />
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
          <TextInput label="Company (optional)" autoComplete="organization" value={f.company} onChange={set('company')} />
          {/* Hidden from people; bots fill it in. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} className="hidden" aria-hidden="true" />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" loading={busy} className="w-full py-3">
            Create my card
          </Button>
          <p className="text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/app" className="font-semibold text-slate-900 underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
