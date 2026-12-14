import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { CustomerMenuPage } from './pages/CustomerMenuPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { KitchenDisplayPage } from './pages/KitchenDisplayPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/menu" element={<CustomerMenuPage />} />
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/kitchen" element={<KitchenDisplayPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
