import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import Layout from './components/Layout';
import { PageLoader, Toasts } from './components/ui';
import Home from './pages/Home';
import Checkout from './pages/Checkout';
import Pay from './pages/Pay';
import { OrderStatus, OrdersList, ReceiptPage } from './pages/OrderPages';
import { Assistant, Login, NotFound, Register } from './pages/AuthPages';
import RequireCustomer from './components/RequireCustomer';

// Halaman pengelola dimuat terpisah agar website pelanggan tetap ringan di HP.
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders'));
const AdminOrderDetail = lazy(() => import('./pages/admin/AdminOrders').then((m) => ({ default: m.AdminOrderDetail })));
const AdminCatalog = lazy(() => import('./pages/admin/AdminCatalog'));
const AdminSettings = lazy(() => import('./pages/admin/AdminMisc').then((m) => ({ default: m.AdminSettings })));
const AdminFeedback = lazy(() => import('./pages/admin/AdminMisc').then((m) => ({ default: m.AdminFeedback })));
const AdminInsights = lazy(() => import('./pages/admin/AdminMisc').then((m) => ({ default: m.AdminInsights })));
const AdminGuide = lazy(() => import('./pages/admin/AdminMisc').then((m) => ({ default: m.AdminGuide })));

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="keranjang" element={<Checkout />} />
              <Route path="pesanan" element={<RequireCustomer><OrdersList /></RequireCustomer>} />
              <Route path="pesanan/:code" element={<RequireCustomer><OrderStatus /></RequireCustomer>} />
              <Route path="pesanan/:code/bayar" element={<RequireCustomer><Pay /></RequireCustomer>} />
              <Route path="pesanan/:code/struk" element={<RequireCustomer><ReceiptPage /></RequireCustomer>} />
              <Route path="asisten" element={<Assistant />} />
              <Route path="masuk" element={<Login />} />
              <Route path="daftar" element={<Register />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="pengelola/masuk" element={<Login admin />} />
            <Route path="pengelola" element={<AdminLayout />}>
              <Route index element={<AdminOrders />} />
              <Route path="pesanan/:code" element={<AdminOrderDetail />} />
              <Route path="katalog" element={<AdminCatalog />} />
              <Route path="insight" element={<AdminInsights />} />
              <Route path="feedback" element={<AdminFeedback />} />
              <Route path="pengaturan" element={<AdminSettings />} />
              <Route path="panduan" element={<AdminGuide />} />
            </Route>
          </Routes>
        </Suspense>
        <Toasts />
      </BrowserRouter>
    </AppProvider>
  );
}
