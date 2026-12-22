import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { AdminRoute } from '@/components/layout/AdminRoute';
import { AppShell } from '@/components/layout/AppShell';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { SetupRequired } from '@/components/layout/SetupRequired';
import { Splash } from '@/components/layout/Splash';
import { FullPageLoader } from '@/components/ui/Spinner';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import { CategoriesProvider } from '@/contexts/CategoriesContext';
import { NotificationsProvider } from '@/contexts/NotificationsContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { WishlistProvider } from '@/contexts/WishlistContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { ActivityPage } from '@/pages/ActivityPage';
import { CartsPage } from '@/pages/CartsPage';
import { DiscoverPage } from '@/pages/DiscoverPage';
import { FriendsPage } from '@/pages/FriendsPage';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { UserProfilePage } from '@/pages/UserProfilePage';
import { WelcomePage } from '@/pages/WelcomePage';
import { WishlistPage } from '@/pages/WishlistPage';

// The admin area is only loaded when an admin actually visits it, so regular
// members never download the admin code (dnd-kit, charts, management modals).
const AdminDashboardPage = lazy(() =>
  import('@/pages/admin/AdminDashboardPage').then((module) => ({ default: module.AdminDashboardPage })),
);
const AdminProductsPage = lazy(() =>
  import('@/pages/admin/AdminProductsPage').then((module) => ({ default: module.AdminProductsPage })),
);
const AdminCategoriesPage = lazy(() =>
  import('@/pages/admin/AdminCategoriesPage').then((module) => ({ default: module.AdminCategoriesPage })),
);
const AdminUsersPage = lazy(() =>
  import('@/pages/admin/AdminUsersPage').then((module) => ({ default: module.AdminUsersPage })),
);
const AdminCartsPage = lazy(() =>
  import('@/pages/admin/AdminCartsPage').then((module) => ({ default: module.AdminCartsPage })),
);

/** Resets scroll position on route changes (browser back/forward keeps it natively). */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function AppRoutes() {
  const { initializing } = useAuth();

  if (initializing) return <Splash />;

  return (
    <Routes>
      {/* ── Public ── */}
      <Route path="/welcome" element={<WelcomePage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* ── Signed-in app ── */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="discover" element={<DiscoverPage />} />
          <Route path="wishlist" element={<WishlistPage />} />
          <Route path="friends" element={<FriendsPage />} />
          <Route path="carts/received" element={<CartsPage key="received" role="received" />} />
          <Route path="carts/sent" element={<CartsPage key="sent" role="sent" />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="u/:username" element={<UserProfilePage />} />

          <Route path="admin" element={<AdminRoute />}>
            <Route
              element={
                <Suspense fallback={<FullPageLoader />}>
                  <AdminLayout />
                </Suspense>
              }
            >
              <Route index element={<AdminDashboardPage />} />
              <Route path="products" element={<AdminProductsPage />} />
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="carts" element={<AdminCartsPage />} />
            </Route>
          </Route>
        </Route>
      </Route>

      {/* ── Fallback ── */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  // The app cannot talk to a backend that does not exist yet — show honest setup steps.
  if (!isSupabaseConfigured) return <SetupRequired />;

  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <ToastProvider>
          <CategoriesProvider>
            <WishlistProvider>
              <CartProvider>
                <NotificationsProvider>
                  <AppRoutes />
                </NotificationsProvider>
              </CartProvider>
            </WishlistProvider>
          </CategoriesProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
