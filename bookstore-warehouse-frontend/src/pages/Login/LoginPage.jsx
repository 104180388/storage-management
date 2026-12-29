import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, MVC_BASE_URL } from '../../api/client';

const DEMO_ACCOUNTS = [
  { label: 'Admin', username: 'admin', password: 'admin123' },
  { label: 'Quản lý kho', username: 'manager', password: 'manager123' },
  { label: 'Nhân viên kho', username: 'staff', password: 'staff123' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fromPath = location.state?.from?.pathname || '/';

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
      <section className="login-card" aria-labelledby="spa-login-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
          <div className="brand-mark">BW</div>
          <div>
            <h1 id="spa-login-title" style={{ margin: 0, fontSize: '1.35rem' }}>
              Bookstore WMS
            </h1>
            <p className="muted" style={{ margin: 0 }}>
              Hệ thống Quản lý Kho hàng Nhà sách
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
          <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>Điền nhanh tài khoản trải nghiệm:</div>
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
                {acc.label} ({acc.username})
              </button>
            ))}
          </div>
        </div>

        <p className="text-center muted" style={{ marginTop: '1rem', marginBottom: 0 }}>
          <a href={`${MVC_BASE_URL}/admin/login`} target="_blank" rel="noopener noreferrer">
            Truy cập trang tra cứu nhanh tại quầy (Spring MVC) →
          </a>
        </p>
      </section>
    </main>
  );
}
