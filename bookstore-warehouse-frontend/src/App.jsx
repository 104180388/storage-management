import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import Layout from './components/Layout';
import LoginPage from './pages/Login/LoginPage';
import DashboardPage from './pages/Dashboard/DashboardPage';
import BooksPage from './pages/Books/BooksPage';
import InboundPage from './pages/Transactions/InboundPage';
import OutboundPage from './pages/Transactions/OutboundPage';
import AuditPage from './pages/Audit/AuditPage';
import ApprovalsPage from './pages/Approvals/ApprovalsPage';
import ReportsPage from './pages/Reports/ReportsPage';
import CatalogsPage from './pages/Admin/CatalogsPage';
import UsersPage from './pages/Admin/UsersPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="books" element={<BooksPage />} />
            <Route path="inbound" element={<InboundPage />} />
            <Route path="outbound" element={<OutboundPage />} />
            <Route path="transactions" element={<Navigate to="/inbound" replace />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="approvals" element={<ApprovalsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="catalogs" element={<CatalogsPage />} />
            <Route
              path="users"
              element={
                <ProtectedRoute allowedRoles={['ROLE_ADMIN']}>
                  <UsersPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
