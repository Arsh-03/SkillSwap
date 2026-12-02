import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthModal } from './components/ui/AuthModal';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { Layout } from './components/layout/Layout';
import { WatermelonSeedPulse } from './components/ui/WatermelonLoader';
import { OnboardingPage } from './pages/OnboardingPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { MapPage } from './pages/MapPage';
import { WorksPage } from './pages/WorksPage';
import { ProfilePage } from './pages/ProfilePage';
import { ShopDetailPage } from './pages/ShopDetailPage';

function AppRoutes() {
  const { user, isHydrating } = useAuth();

  if (isHydrating) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF5F7]/40 px-4">
        <div className="w-full max-w-md">
          <WatermelonSeedPulse label="Checking session…" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route
          path="/shop/:slug"
          element={
            <Layout>
              <ShopDetailPage />
            </Layout>
          }
        />
        <Route path="/login" element={<OnboardingPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DiscoverPage />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/works" element={<WorksPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/shop/:slug" element={<ShopDetailPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
          <AuthModal />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
