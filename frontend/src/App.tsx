import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthModal } from './components/ui/AuthModal';
import { Layout } from './components/layout/Layout';
import { OnboardingPage } from './pages/OnboardingPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { MapPage } from './pages/MapPage';
import { WorksPage } from './pages/WorksPage';
import { ProfilePage } from './pages/ProfilePage';
import { ShopDetailPage } from './pages/ShopDetailPage';

function AppRoutes() {
  const { user } = useAuth();

  if (!user) {
    return (
      <Routes>
        <Route path="/shop/:slug" element={<Layout><ShopDetailPage /></Layout>} />
        <Route path="*" element={<OnboardingPage />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route
          path="/"
          element={user.role === 'vendor' ? <WorksPage /> : <DiscoverPage />}
        />
        <Route path="/map" element={<MapPage />} />
        <Route path="/works" element={<WorksPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/shop/:slug" element={<ShopDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
        <AuthModal />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
