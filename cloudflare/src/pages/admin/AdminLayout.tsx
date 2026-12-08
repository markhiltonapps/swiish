import { NavLink, Outlet, Link } from 'react-router-dom';
import { ChartColumn, House, IdCard, LogOut, ScanLine, Settings, Users } from 'lucide-react';
import LoginForm from '../../components/LoginForm';
import { Alert, Button, FullPageSpinner, cx } from '../../components/ui';
import { useSession } from '../../lib/session';

const NAV = [
  { to: '/admin', label: 'Cards', icon: IdCard, end: true },
  { to: '/admin/leads', label: 'Leads', icon: Users },
  { to: '/admin/analytics', label: 'Analytics', icon: ChartColumn },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout() {
  const { loading, role, appName, logout } = useSession();
  if (loading) return <FullPageSpinner />;
  if (!role) return <LoginForm title="Admin dashboard" subtitle="Sign in to manage your team's cards." />;
  if (role !== 'admin') {
    return (
      <div className="mx-auto max-w-sm space-y-4 p-6 pt-24 text-center">
        <Alert>Your PIN only gives access to the card scanner.</Alert>
        <div className="flex justify-center gap-2">
          <Link to="/scan" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">
            Open scanner
          </Link>
          <Button variant="secondary" onClick={logout}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20 sm:pb-0">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <Link to="/app" className="-ml-1 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" aria-label="App home">
            <House className="size-5" />
          </Link>
          <Link to="/admin" className="font-bold">
            {appName}
          </Link>
          <nav className="hidden gap-1 sm:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cx('rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100')
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/scan" className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <ScanLine className="size-4" /> <span className="hidden sm:inline">Scanner</span>
            </Link>
            <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Sign out">
              <LogOut className="size-5" />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
      {/* Bottom tab bar on phones */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              cx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', isActive ? 'text-slate-900' : 'text-slate-400')
            }
          >
            <n.icon className="size-5" />
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
