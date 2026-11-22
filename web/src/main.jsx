import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import 'react-photo-album/rows.css';
import 'yet-another-react-lightbox/styles.css';
import './styles.css';

import Landing from './pages/Landing.jsx';
import { Login, Register } from './pages/Auth.jsx';
import Dashboard from './pages/panel/Dashboard.jsx';
import EventDetail from './pages/panel/EventDetail.jsx';
import GuestEvent from './pages/guest/GuestEvent.jsx';
import OrderPage from './pages/guest/OrderPage.jsx';
import CoupleGallery from './pages/couple/CoupleGallery.jsx';
import Admin from './pages/admin/Admin.jsx';
import Engineering from './pages/Engineering.jsx';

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

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/giris" element={<Login />} />
        <Route path="/kayit" element={<Register />} />
        <Route path="/panel" element={<Dashboard />} />
        <Route path="/panel/etkinlik/:eventId" element={<EventDetail />} />
        <Route path="/e/:slug" element={<GuestEvent />} />
        <Route path="/e/:slug/siparis/:orderId" element={<OrderPage />} />
        <Route path="/g/:slug" element={<CoupleGallery />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/muhendislik" element={<Engineering />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);
