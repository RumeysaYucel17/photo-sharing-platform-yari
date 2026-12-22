import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import 'react-photo-album/rows.css';
import 'yet-another-react-lightbox/styles.css';
import 'driver.js/dist/driver.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/fraunces';
import './styles.css';

import Landing from './pages/Landing.jsx';
import { CustomerLogin, CustomerRegister, StudioLogin, StudioRegister } from './pages/Auth.jsx';
import CustomerHome from './pages/customer/CustomerHome.jsx';
import Dashboard from './pages/panel/Dashboard.jsx';
import EventDetail from './pages/panel/EventDetail.jsx';
import GuestEvent from './pages/guest/GuestEvent.jsx';
import OrderPage from './pages/guest/OrderPage.jsx';
import CoupleGallery from './pages/couple/CoupleGallery.jsx';
import Admin from './pages/admin/Admin.jsx';
import Engineering from './pages/Engineering.jsx';
import Legal from './pages/Legal.jsx';
import CookieNotice from './components/CookieNotice.jsx';

function NotFound() {
  return (
    <div className="center-page">
      <h1 className="serif">Sayfa bulunamadı</h1>
      <a className="btn" href="/">
        Ana sayfa
      </a>
    </div>
  );
}

// #region WEB FRAMEWORK - React sayfa yönlendirmesi
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        {/* Stüdyo ve müşteri ayrı sayfalardan girer (FR-25); eski adresler stüdyo girişine yönlenir */}
        <Route path="/studyo/giris" element={<StudioLogin />} />
        <Route path="/studyo/kayit" element={<StudioRegister />} />
        <Route path="/musteri/giris" element={<CustomerLogin />} />
        <Route path="/musteri/kayit" element={<CustomerRegister />} />
        <Route path="/musteri" element={<CustomerHome />} />
        <Route path="/giris" element={<Navigate to="/studyo/giris" replace />} />
        <Route path="/kayit" element={<Navigate to="/studyo/kayit" replace />} />
        <Route path="/panel" element={<Dashboard />} />
        <Route path="/panel/etkinlik/:eventId" element={<EventDetail />} />
        <Route path="/e/:slug" element={<GuestEvent />} />
        <Route path="/e/:slug/siparis/:orderId" element={<OrderPage />} />
        <Route path="/g/:slug" element={<CoupleGallery />} />
        <Route path="/admin" element={<Admin />} />
        {/* Mühendislik görünümü yalnızca yöneticiye açık; müşteriler görmez */}
        <Route path="/admin/muhendislik" element={<Engineering />} />
        <Route path="/muhendislik" element={<Navigate to="/admin/muhendislik" replace />} />
        <Route path="/yasal" element={<Legal />} />
        <Route path="/yasal/:doc" element={<Legal />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <CookieNotice />
    </BrowserRouter>
  </React.StrictMode>,
);
// #endregion
