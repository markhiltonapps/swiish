import { NavLink, Outlet, Link } from 'react-router-dom';
import { Building2, ChartColumn, ChevronLeft, House, IdCard, LogOut, ScanLine, Settings, Sparkles, UserCog, Users } from 'lucide-react';
import AuthGate from '../../components/AuthGate';
import { cx } from '../../components/ui';
import { useSession } from '../../lib/session';

export default function AdminLayout() {
  return (
    <AuthGate subtitle="Sign in to manage your cards and leads.">
      <Dashboard />
    </AuthGate>
  );
}

function Dashboard() {
  const { user, account, manager, appName, logout } = useSession();
  const NAV = [
    { to: '/admin', label: manager ? 'Cards' : 'My cards', icon: IdCard, end: true },
    { to: '/admin/leads', label: 'Leads', icon: Users },
    { to: '/admin/analytics', label: 'Analytics', icon: ChartColumn },
    ...(manager ? [{ to: '/admin/team', label: 'Team', icon: UserCog }] : []),
    ...(user?.is_platform_admin ? [{ to: '/admin/accounts', label: 'Customers', icon: Building2 }] : []),
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <Link
            to="/app"
            className="-ml-1 flex shrink-0 items-center gap-0.5 rounded-xl py-1.5 pr-3 pl-1.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
          >
            <ChevronLeft className="size-4" /> <House className="size-4" />
            <span className="ml-1">Home</span>
          </Link>
          <Link to="/admin" className="min-w-0 leading-tight">
            <span className="block truncate font-bold">{account?.name || appName}</span>
            <span className="block truncate text-xs text-slate-500">{user?.name}</span>
          </Link>
          <nav className="hidden gap-1 md:flex">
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
            <Link
              to="/admin/billing"
              className={cx(
                'flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ring-1',
                account?.pro ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-amber-400 text-slate-900 ring-amber-500 hover:bg-amber-300',
              )}
            >
              <Sparkles className="size-3.5" /> {account?.pro ? 'Pro' : 'Try Pro'}
            </Link>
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
      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        style={{ gridTemplateColumns: `repeat(${NAV.length}, minmax(0, 1fr))` }}
      >
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              cx('flex min-w-0 flex-col items-center gap-0.5 truncate py-2 text-[10px] font-medium', isActive ? 'text-slate-900' : 'text-slate-400')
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
