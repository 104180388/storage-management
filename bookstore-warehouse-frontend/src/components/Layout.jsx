import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Bell,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MVC_BASE_URL } from '../api/client';
import { reportsApi } from '../api/endpoints';
import { RoleBadge } from './LowStockBadge';

const ROUTE_TITLES = {
  '/': { group: 'Tổng quan', title: 'Bảng điều khiển Kho' },
  '/books': { group: 'Vận hành kho', title: 'Danh mục Sách & Vị trí kệ' },
  '/inbound': { group: 'Vận hành kho', title: 'Nhập kho (Stock-In)' },
  '/outbound': { group: 'Vận hành kho', title: 'Xuất kho (Stock-Out)' },
  '/audit': { group: 'Vận hành kho', title: 'Kiểm kê & Điều chỉnh' },
  '/reports': { group: 'Phân tích', title: 'Báo cáo & Thẻ kho' },
  '/catalogs': { group: 'Hệ thống', title: 'Thể loại & Nhà cung cấp' },
  '/users': { group: 'Hệ thống', title: 'Tài khoản & Phân quyền' },
};

function getSystemScheme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredScheme() {
  try {
    const value = localStorage.getItem('color-scheme');
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function applySchemeMeta(stored) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = stored ?? 'light dark';
  }
}

function getInitials(fullName, username) {
  const source = (fullName || username || 'BW').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function Layout() {
  const { user, isAdmin, isManagerOrAdmin, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('wms_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [storedScheme, setStoredScheme] = useState(getStoredScheme);
  const [systemScheme, setSystemScheme] = useState(getSystemScheme);
  const [globalQuery, setGlobalQuery] = useState('');
  const [lowStockCount, setLowStockCount] = useState(0);

  const navigate = useNavigate();
  const location = useLocation();

  const effectiveScheme = storedScheme ?? systemScheme;

  useEffect(() => {
    applySchemeMeta(storedScheme);
  }, [storedScheme]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMediaChange = (e) => setSystemScheme(e.matches ? 'dark' : 'light');
    const onStorage = (e) => {
      if (e.key === 'color-scheme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setStoredScheme(next);
        applySchemeMeta(next);
      }
    };
    mq.addEventListener('change', onMediaChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', onMediaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const fetchLowStockCount = () => {
      reportsApi
        .lowStock()
        .then((list) => {
          if (active && Array.isArray(list)) {
            setLowStockCount(list.length);
          }
        })
        .catch(() => {});
    };
    fetchLowStockCount();
    window.addEventListener('bwms:inventory-changed', fetchLowStockCount);
    return () => {
      active = false;
      window.removeEventListener('bwms:inventory-changed', fetchLowStockCount);
    };
  }, [location.pathname]);

  const toggleColorScheme = () => {
    const target = effectiveScheme === 'dark' ? 'light' : 'dark';
    const currentSys = getSystemScheme();
    if (target === currentSys) {
      try {
        localStorage.removeItem('color-scheme');
      } catch {
        // Ignore storage restrictions
      }
      setStoredScheme(null);
      applySchemeMeta(null);
    } else {
      try {
        localStorage.setItem('color-scheme', target);
      } catch {
        // Ignore storage restrictions
      }
      setStoredScheme(target);
      applySchemeMeta(target);
    }
  };

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('wms_sidebar_collapsed', String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const handleGlobalSearch = (e) => {
    e.preventDefault();
    const q = globalQuery.trim();
    navigate(q ? `/books?keyword=${encodeURIComponent(q)}` : '/books');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navGroups = useMemo(() => {
    const systemItems = [
      { to: '/reports', label: 'Báo cáo & Thẻ kho', icon: BarChart3 },
      { to: '/catalogs', label: 'Thể loại & Nhà cung cấp', icon: FolderKanban },
    ];
    if (isAdmin) {
      systemItems.push({ to: '/users', label: 'Tài khoản & Phân quyền', icon: Users });
    }
    return [
      {
        label: 'Tổng quan',
        items: [{ to: '/', label: 'Tổng quan (Dashboard)', icon: LayoutDashboard, end: true }],
      },
      {
        label: 'Vận hành kho',
        items: [
          { to: '/books', label: 'Danh mục Sách & Kệ', icon: BookOpen },
          { to: '/inbound', label: 'Nhập kho (Stock-In)', icon: ArrowDownToLine },
          { to: '/outbound', label: 'Xuất kho (Stock-Out)', icon: ArrowUpFromLine },
          { to: '/audit', label: 'Kiểm kê & Điều chỉnh', icon: ClipboardCheck },
        ],
      },
      {
        label: 'Phân tích & Hệ thống',
        items: systemItems,
      },
    ];
  }, [isAdmin]);

  const routeMeta = ROUTE_TITLES[location.pathname] || { group: 'Bookstore WMS', title: 'Quản lý kho' };
  const initials = getInitials(user?.fullName, user?.username);

  return (
    <div className="app-shell">
      <aside
        className={`sidebar ${sidebarOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}
        aria-label="Menu điều hướng chính"
      >
        <div className="sidebar-brand">
          <div className="brand-mark">BW</div>
          {!collapsed && (
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">Bookstore WMS</div>
              <div className="brand-sub">Quản lý Kho Nhà sách</div>
            </div>
          )}
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setSidebarOpen(false)}
            aria-label="Đóng menu"
            style={{ marginLeft: 'auto' }}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="nav-section-label">{group.label}</div>
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  title={collapsed ? label : undefined}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                >
                  <Icon size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                  {!collapsed && <span>{label}</span>}
                </NavLink>
              ))}
            </div>
          ))}

          <div className="nav-divider" />
          <div className="nav-section-label">Công cụ quầy</div>
          <a
            href={`${MVC_BASE_URL}/admin/quick-check`}
            target="_blank"
            rel="noopener noreferrer"
            title={collapsed ? 'Quầy tra cứu ISBN (MVC)' : undefined}
            className="nav-item nav-external"
          >
            <ExternalLink size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
            {!collapsed && <span>Quầy tra cứu ISBN (MVC)</span>}
          </a>
        </nav>

        <div className="sidebar-footer">
          {collapsed ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.55rem' }}>
              <div className="avatar-circle" title={`${user?.fullName} (@${user?.username})`}>
                {initials}
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={handleLogout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <div className="user-card">
                <div className="user-card-row">
                  <div className="avatar-circle" aria-hidden="true">
                    {initials}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="user-name">{user?.fullName}</div>
                    <div className="mono" style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                      @{user?.username}
                    </div>
                  </div>
                </div>
                <div className="user-meta">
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
            </>
          )}
        </div>
      </aside>

      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
      )}

      <div className="main-area">
        <header className="topbar-header">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setSidebarOpen(true)}
              aria-label="Mở menu điều hướng"
            >
              <Menu size={19} />
            </button>
            <button
              type="button"
              className="icon-btn desktop-only"
              onClick={toggleCollapsed}
              title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              aria-pressed={collapsed}
            >
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <nav className="breadcrumb" aria-label="Vị trí hiện tại">
              <span>{routeMeta.group}</span>
              <ChevronRight size={14} aria-hidden="true" />
              <strong>{routeMeta.title}</strong>
            </nav>
          </div>

          <div className="topbar-right">
            <form className="global-search" role="search" onSubmit={handleGlobalSearch}>
              <Search size={15} className="global-search-icon" aria-hidden="true" />
              <label htmlFor="topbar-global-search" className="sr-only">
                Tìm nhanh sách theo tên, ISBN-13 hoặc SKU
              </label>
              <input
                id="topbar-global-search"
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Tìm nhanh sách, ISBN, SKU..."
                autoCorrect="off"
                spellCheck={false}
              />
            </form>

            <Link
              to="/books?lowStockOnly=true"
              className="icon-btn notif-btn"
              title={
                lowStockCount > 0
                  ? `${lowStockCount} đầu sách đang chạm hoặc dưới ngưỡng tồn tối thiểu`
                  : 'Không có cảnh báo sắp hết hàng'
              }
              aria-label={
                lowStockCount > 0
                  ? `${lowStockCount} đầu sách sắp hết hàng`
                  : 'Cảnh báo tồn kho thấp'
              }
            >
              <Bell size={18} aria-hidden="true" />
              {lowStockCount > 0 && <span className="notif-pill">{lowStockCount}</span>}
            </Link>

            <button
              type="button"
              className="icon-btn"
              onClick={toggleColorScheme}
              title={effectiveScheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              aria-label={effectiveScheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            >
              {effectiveScheme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
          </div>
        </header>

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
