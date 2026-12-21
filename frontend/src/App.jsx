import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AppShell from './components/AppShell.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import IncidentCreatePage from './pages/IncidentCreatePage.jsx';
import IncidentDetailPage from './pages/IncidentDetailPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import ServicesPage from './pages/ServicesPage.jsx';
import TrashPage from './pages/TrashPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="incidents" element={<IncidentsPage />} />
          <Route path="incidents/new" element={<IncidentCreatePage />} />
          <Route path="incidents/:id" element={<IncidentDetailPage />} />
          <Route element={<ProtectedRoute roles={['ADMIN']} />}>
            <Route path="admin/users" element={<UsersPage />} />
            <Route path="admin/services" element={<ServicesPage />} />
            <Route path="admin/trash" element={<TrashPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="/404" element={<NotFoundPage />} />
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  );
}