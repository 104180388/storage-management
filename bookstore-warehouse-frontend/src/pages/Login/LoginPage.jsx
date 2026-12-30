import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, History, LogIn, ScanBarcode, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, MVC_BASE_URL } from '../../api/client';

const DEMO_ACCOUNTS = [
  { label: 'Admin', username: 'admin', password: 'admin123' },
  { label: 'Quản lý kho', username: 'manager', password: 'manager123' },
  { label: 'Nhân viên', username: 'staff', password: 'staff123' },
];

export default function LoginPage() {
  const { login, isAuthenticated, initializing } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fromPath =
    (location.state?.from?.pathname || '/') + (location.state?.from?.search || '');

  if (!initializing && isAuthenticated) {
    return <Navigate to={fromPath} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Đăng nhập thất bại'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-hero" aria-label="Giới thiệu hệ thống Bookstore WMS">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div className="brand-mark">BW</div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#ffffff' }}>Bookstore WMS</div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Warehouse Management System</div>
            </div>
          </div>

          <div style={{ marginTop: '3rem' }}>
            <span className="login-hero-badge">Kho Nhà sách • Vận hành thời gian thực</span>
            <h2>Kiểm soát tồn kho chính xác đến từng đầu sách.</h2>
            <p>
              Tối ưu quy trình Nhập – Xuất – Kiểm kê và định vị kệ sách với độ chính xác giao dịch tuyệt đối,
              sẵn sàng cho cả bàn quản trị và quầy tra cứu mã vạch.
            </p>
          </div>

          <div className="login-feature-list">
            <div className="login-feature-item">
              <ScanBarcode size={20} color="#818cf8" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Tra cứu ISBN-13 &amp; Định vị kệ tức thì</strong>
                <span>Cập nhật vị trí kệ nhanh chóng ngay tại quầy hoặc danh mục trung tâm.</span>
              </div>
            </div>
            <div className="login-feature-item">
              <ShieldCheck size={20} color="#34d399" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Bảo toàn tồn kho chuẩn giao dịch (ACID)</strong>
                <span>Khóa dòng PESSIMISTIC_WRITE chống âm kho ngay cả khi duyệt phiếu đồng thời.</span>
              </div>
            </div>
            <div className="login-feature-item">
              <History size={20} color="#38bdf8" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Thẻ kho &amp; Kiểm kê minh bạch 100%</strong>
                <span>Ghi nhận không thể xóa mọi biến động nhập, xuất và điều chỉnh chênh lệch.</span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
          Spring Boot 3.5 • MySQL 8.0 • React 18 • Hybrid SPA + MVC
        </div>
      </section>

      <section className="login-panel" aria-labelledby="spa-login-title">
        <div className="login-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.35rem' }}>
            <div className="brand-mark">BW</div>
            <div>
              <h1 id="spa-login-title" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>
                Đăng nhập hệ thống
              </h1>
              <p className="muted" style={{ margin: '0.1rem 0 0', fontSize: '0.84rem' }}>
                Bookstore WMS — Cổng quản trị kho hàng
              </p>
            </div>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="login-username">
                Tên đăng nhập <span aria-hidden="true">*</span>
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên tài khoản..."
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
                autoFocus
              />
            </div>

            <div className="field">
              <label htmlFor="login-password">
                Mật khẩu <span aria-hidden="true">*</span>
              </label>
              <div className="password-row">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              <LogIn size={16} aria-hidden="true" />
              {submitting ? 'Đang đăng nhập...' : 'Đăng nhập hệ thống'}
            </button>
          </form>

          <div className="demo-accounts">
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              Điền nhanh tài khoản trải nghiệm:
            </div>
            <div className="demo-pills">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setUsername(acc.username);
                    setPassword(acc.password);
                    setError('');
                  }}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-center muted" style={{ marginTop: '1.15rem', marginBottom: 0, fontSize: '0.84rem' }}>
            <a href={`${MVC_BASE_URL}/admin/login`} target="_blank" rel="noopener noreferrer">
              Truy cập trang tra cứu nhanh tại quầy (Spring MVC) →
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
