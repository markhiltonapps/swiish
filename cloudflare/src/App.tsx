import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import PublicCardPage from './pages/PublicCard';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import { SessionProvider } from './lib/session';
import { FullPageSpinner } from './components/ui';

// Admin and scanner code is split out so the public card page stays tiny.
const Scan = lazy(() => import('./pages/Scan'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const CardsPage = lazy(() => import('./pages/admin/CardsPage'));
const CardEditor = lazy(() => import('./pages/admin/CardEditor'));
const LeadsPage = lazy(() => import('./pages/admin/LeadsPage'));
const AnalyticsPage = lazy(() => import('./pages/admin/AnalyticsPage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));

export default function App() {
  return (
    <Routes>
      <Route path="/c/:slug" element={<PublicCardPage />} />
      <Route
        path="/*"
        element={
          <SessionProvider>
            <Suspense fallback={<FullPageSpinner />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/scan" element={<Scan />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<CardsPage />} />
                  <Route path="cards/new" element={<CardEditor />} />
                  <Route path="cards/:id" element={<CardEditor />} />
                  <Route path="leads" element={<LeadsPage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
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
