import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import PublicCardPage from './pages/PublicCard';
import NotFound from './pages/NotFound';
import { SessionProvider } from './lib/session';
import { FullPageSpinner } from './components/ui';

// Admin and scanner code is split out so the public card page stays tiny.
const Home = lazy(() => import('./pages/Home'));
const AppHome = lazy(() => import('./pages/AppHome'));
const AppQr = lazy(() => import('./pages/AppQr'));
const Scan = lazy(() => import('./pages/Scan'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const CardsPage = lazy(() => import('./pages/admin/CardsPage'));
const CardEditor = lazy(() => import('./pages/admin/CardEditor'));
const LeadsPage = lazy(() => import('./pages/admin/LeadsPage'));
const AnalyticsPage = lazy(() => import('./pages/admin/AnalyticsPage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));
const TeamPage = lazy(() => import('./pages/admin/TeamPage'));
const AccountsPage = lazy(() => import('./pages/admin/AccountsPage'));
const BillingPage = lazy(() => import('./pages/admin/BillingPage'));
const Signup = lazy(() => import('./pages/Signup'));

export default function App() {
  return (
    <Routes>
      <Route path="/c/:slug" element={<PublicCardPage />} />
      <Route
        path="/"
        element={
          <Suspense fallback={<FullPageSpinner />}>
            <Home />
          </Suspense>
        }
      />
      <Route
        path="/*"
        element={
          <SessionProvider>
            <Suspense fallback={<FullPageSpinner />}>
              <Routes>
                <Route path="/signup" element={<Signup />} />
                <Route path="/app" element={<AppHome />} />
                <Route path="/app/qr" element={<AppQr />} />
                <Route path="/scan" element={<Scan />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<CardsPage />} />
                  <Route path="cards/new" element={<CardEditor />} />
                  <Route path="cards/:id" element={<CardEditor />} />
                  <Route path="leads" element={<LeadsPage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route path="team" element={<TeamPage />} />
                  <Route path="accounts" element={<AccountsPage />} />
                  <Route path="billing" element={<BillingPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </SessionProvider>
        }
      />
    </Routes>
  );
}
