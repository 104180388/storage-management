import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MVC_BASE_URL } from '../api/client';
import { RoleBadge } from './LowStockBadge';

export default function Layout() {
  const { user, isAdmin, isManagerOrAdmin, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navItems = [
    { to: '/', label: 'Tổng quan (Dashboard)', icon: LayoutDashboard, end: true },
    { to: '/books', label: 'Danh mục Sách & Kệ', icon: BookOpen },
    { to: '/inbound', label: 'Nhập kho (Stock-In)', icon: ArrowDownToLine },
    { to: '/outbound', label: 'Xuất kho (Stock-Out)', icon: ArrowUpFromLine },
    { to: '/audit', label: 'Kiểm kê & Điều chỉnh', icon: ClipboardCheck },
    { to: '/reports', label: 'Báo cáo & Thẻ kho', icon: BarChart3 },
    { to: '/catalogs', label: 'Thể loại & Nhà cung cấp', icon: FolderKanban },
  ];

  if (isAdmin) {
    navItems.push({ to: '/users', label: 'Tài khoản & Phân quyền', icon: Users });
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Menu điều hướng chính">
        <div className="sidebar-brand">
          <div className="brand-mark">BW</div>
          <div>
            <div className="brand-title">Bookstore WMS</div>
            <div className="brand-sub">Quản lý Kho Nhà sách</div>
          </div>
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setSidebarOpen(false)}
            aria-label="Đóng menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}

          <div className="nav-divider" />

          <a
            href={`${MVC_BASE_URL}/admin/quick-check`}
            target="_blank"
            rel="noopener noreferrer"
            className="nav-item nav-external"
          >
            <ExternalLink size={18} aria-hidden="true" />
            <span>Quầy tra cứu ISBN (MVC)</span>
          </a>
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="user-name">{user?.fullName}</div>
            <div className="user-meta">
              <span className="mono">@{user?.username}</span>
              <RoleBadge role={user?.role} />
            </div>
            {!isManagerOrAdmin && (
              <div className="role-hint">Quyền nhân viên: tạo phiếu PENDING &amp; cập nhật vị trí kệ</div>
            )}
          </div>
          <button type="button" className="btn btn-outline btn-block" onClick={handleLogout}>
            <LogOut size={16} aria-hidden="true" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
      )}

      <div className="main-area">
        <header className="mobile-topbar">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSidebarOpen(true)}
            aria-label="Mở menu điều hướng"
          >
            <Menu size={20} />
          </button>
          <strong>Bookstore WMS</strong>
          <RoleBadge role={user?.role} />
        </header>

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
