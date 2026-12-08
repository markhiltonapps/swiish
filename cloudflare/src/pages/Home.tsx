import { Link } from 'react-router-dom';
import { IdCard, ScanLine, LayoutDashboard } from 'lucide-react';
import { useSession } from '../lib/session';

export default function Home() {
  const { appName } = useSession();
  const tile =
    'flex items-center gap-4 rounded-2xl bg-white p-5 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-slate-300 active:scale-[0.99]';
  return (
    <div className="flex min-h-screen items-center justify-center p-5">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <IdCard className="size-7" />
          </div>
          <h1 className="text-2xl font-bold">{appName}</h1>
          <p className="mt-1 text-sm text-slate-500">Digital business cards for your team.</p>
        </div>
        <Link to="/admin" className={tile}>
          <LayoutDashboard className="size-6 text-slate-700" />
          <span>
            <span className="block font-semibold">Admin dashboard</span>
            <span className="block text-sm text-slate-500">Manage cards, leads and analytics</span>
          </span>
        </Link>
        <Link to="/scan" className={tile}>
          <ScanLine className="size-6 text-slate-700" />
          <span>
            <span className="block font-semibold">Scan a business card</span>
            <span className="block text-sm text-slate-500">Turn a paper card into a contact or lead</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
