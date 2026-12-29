import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, initializing, role } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="center-state" role="status" aria-live="polite">
        Đang xác thực phiên làm việc...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return (
      <div className="card" style={{ maxWidth: 520, margin: '3rem auto' }}>
        <h2>Không có quyền truy cập (403)</h2>
        <p className="muted">
          Tài khoản của bạn không được phân quyền vào chức năng này. Vui lòng liên hệ Quản trị viên.
        </p>
      </div>
    );
  }

  return children;
}
