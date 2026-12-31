import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Bell,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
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
import { transactionsApi } from '../api/endpoints';
import { RoleBadge, TypeBadge } from './LowStockBadge';
import { formatDateTime } from '../utils/format';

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

function getDecisionKey(tx) {
  return `${tx.id}:${tx.status}`;
}

function getSeenStorageKey(userId) {
  return `bwms_staff_notif_seen_${userId}`;
}

function loadSeenDecisionKeys(userId) {
  if (!userId) return new Set();
  try {
    const raw = localStorage.getItem(getSeenStorageKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((k) => typeof k === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenDecisionKeys(userId, keysSet) {
  if (!userId) return;
  try {
    const trimmed = Array.from(keysSet).slice(-100);
    localStorage.setItem(getSeenStorageKey(userId), JSON.stringify(trimmed));
  } catch {
    // Ignore storage restrictions
  }
}

function getDecisionTarget(tx) {
  return `/approvals?tab=${tx.status}&open=${tx.id}`;
}

function getPendingTarget(type) {
  if (type === 'INBOUND') return '/inbound?status=PENDING';
  if (type === 'OUTBOUND') return '/outbound?status=PENDING';
  if (type === 'ADJUSTMENT') return '/audit#pending-audit-title';
  return '/inbound?status=PENDING';
}

const EMPTY_PENDING_SUMMARY = {
  total: 0,
  inbound: 0,
  outbound: 0,
  audit: 0,
  items: [],
};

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
  const [pendingSummary, setPendingSummary] = useState(EMPTY_PENDING_SUMMARY);
  const [staffDecisions, setStaffDecisions] = useState([]);
  const [seenDecisionKeys, setSeenDecisionKeys] = useState(() => loadSeenDecisionKeys(user?.id));
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [pendingLoading, setPendingLoading] = useState(false);

  const notifPopoverId = useId();
  const notifPopoverRef = useRef(null);
  const pendingReqIdRef = useRef(0);

  const navigate = useNavigate();
  const location = useLocation();

  const effectiveScheme = storedScheme ?? systemScheme;

  const hideNotifPopover = useCallback(() => {
    try {
      notifPopoverRef.current?.hidePopover?.();
    } catch {
      // Popover may already be closed or unsupported
    }
  }, []);

  useEffect(() => {
    setSeenDecisionKeys(loadSeenDecisionKeys(user?.id));
    setStaffFilter('ALL');
  }, [user?.id]);

  const fetchNotifications = useCallback(async () => {
    const reqId = ++pendingReqIdRef.current;
    if (!user?.id) {
      setPendingSummary(EMPTY_PENDING_SUMMARY);
      setStaffDecisions([]);
      setPendingLoading(false);
      return;
    }
    setPendingLoading(true);
    try {
      if (isManagerOrAdmin) {
        const res = await transactionsApi.list({ status: 'PENDING', page: 0, size: 50 });
        if (reqId !== pendingReqIdRef.current) return;

        const list = res?.content || [];
        const total = Number(res?.totalElements || 0);
        let inbound = 0;
        let outbound = 0;
        let audit = 0;

        if (total <= list.length) {
          for (const tx of list) {
            if (tx.type === 'INBOUND') inbound += 1;
            else if (tx.type === 'OUTBOUND') outbound += 1;
            else if (tx.type === 'ADJUSTMENT') audit += 1;
          }
        } else {
          const [inRes, outRes, audRes] = await Promise.all([
            transactionsApi.list({ status: 'PENDING', type: 'INBOUND', page: 0, size: 1 }),
            transactionsApi.list({ status: 'PENDING', type: 'OUTBOUND', page: 0, size: 1 }),
            transactionsApi.list({ status: 'PENDING', type: 'ADJUSTMENT', page: 0, size: 1 }),
          ]);
          if (reqId !== pendingReqIdRef.current) return;
          inbound = Number(inRes?.totalElements || 0);
          outbound = Number(outRes?.totalElements || 0);
          audit = Number(audRes?.totalElements || 0);
        }

        setPendingSummary({
          total,
          inbound,
          outbound,
          audit,
          items: list.slice(0, 6),
        });
      } else {
        const list = await transactionsApi.myDecisions(20);
        if (reqId !== pendingReqIdRef.current) return;
        setStaffDecisions(Array.isArray(list) ? list : []);
      }
    } catch {
      // Keep previous notifications on transient failure
    } finally {
      if (reqId === pendingReqIdRef.current) {
        setPendingLoading(false);
      }
    }
  }, [isManagerOrAdmin, user?.id]);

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
    hideNotifPopover();
    fetchNotifications();
    if (!user?.id) return undefined;

    const onNotifChanged = () => {
      fetchNotifications();
    };
    const onWindowFocus = () => {
      fetchNotifications();
    };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    }, 30000);

    window.addEventListener('bwms:pending-changed', onNotifChanged);
    window.addEventListener('bwms:inventory-changed', onNotifChanged);
    window.addEventListener('focus', onWindowFocus);
    return () => {
      pendingReqIdRef.current += 1;
      window.clearInterval(intervalId);
      window.removeEventListener('bwms:pending-changed', onNotifChanged);
      window.removeEventListener('bwms:inventory-changed', onNotifChanged);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [location.pathname, user?.id, fetchNotifications, hideNotifPopover]);

  useEffect(() => {
    const el = notifPopoverRef.current;
    if (!el) return undefined;
    const onToggle = (e) => {
      if (e.newState === 'open') {
        fetchNotifications();
      }
    };
    el.addEventListener('toggle', onToggle);
    return () => {
      el.removeEventListener('toggle', onToggle);
    };
  }, [fetchNotifications]);

  const markDecisionSeen = useCallback(
    (tx) => {
      if (!user?.id || !tx) return;
      const key = getDecisionKey(tx);
      setSeenDecisionKeys((prev) => {
        if (prev.has(key)) return prev;
        const next = new Set(prev);
        next.add(key);
        saveSeenDecisionKeys(user.id, next);
        return next;
      });
    },
    [user?.id]
  );

  const markAllDecisionsSeen = useCallback(() => {
    if (!user?.id) return;
    setSeenDecisionKeys((prev) => {
      const next = new Set(prev);
      for (const tx of staffDecisions) {
        next.add(getDecisionKey(tx));
      }
      saveSeenDecisionKeys(user.id, next);
      return next;
    });
  }, [user?.id, staffDecisions]);

  const handlePendingNavigate = (target) => {
    hideNotifPopover();
    navigate(target);
  };

  const handleDecisionClick = (tx) => {
    markDecisionSeen(tx);
    hideNotifPopover();
    navigate(getDecisionTarget(tx));
  };

  const approvedCount = useMemo(
    () => staffDecisions.filter((tx) => tx.status === 'COMPLETED').length,
    [staffDecisions]
  );
  const rejectedCount = useMemo(
    () => staffDecisions.filter((tx) => tx.status === 'CANCELLED').length,
    [staffDecisions]
  );
  const unreadCount = useMemo(
    () => staffDecisions.filter((tx) => !seenDecisionKeys.has(getDecisionKey(tx))).length,
    [staffDecisions, seenDecisionKeys]
  );
  const filteredStaffDecisions = useMemo(() => {
    if (staffFilter === 'ALL') return staffDecisions;
    return staffDecisions.filter((tx) => tx.status === staffFilter);
  }, [staffDecisions, staffFilter]);

  const badgeCount = isManagerOrAdmin ? pendingSummary.total : unreadCount;
  const bellLabel = isManagerOrAdmin
    ? pendingSummary.total > 0
      ? `${pendingSummary.total} phiếu đang chờ phê duyệt`
      : 'Không có phiếu nào chờ phê duyệt'
    : unreadCount > 0
      ? `${unreadCount} thông báo phê duyệt / từ chối mới`
      : 'Thông báo kết quả yêu cầu của tôi';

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
          {
            to: '/approvals',
            label: isManagerOrAdmin ? 'Phê duyệt & Lịch sử' : 'Yêu cầu của tôi',
            icon: FileCheck2,
          },
        ],
      },
      {
        label: 'Phân tích & Hệ thống',
        items: systemItems,
      },
    ];
  }, [isAdmin, isManagerOrAdmin]);

  const routeMeta =
    location.pathname === '/approvals'
      ? {
          group: 'Vận hành kho',
          title: isManagerOrAdmin ? 'Phê duyệt & Lịch sử xử lý' : 'Yêu cầu phê duyệt của tôi',
        }
      : ROUTE_TITLES[location.pathname] || { group: 'Bookstore WMS', title: 'Quản lý kho' };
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

            <button
              type="button"
              className="icon-btn notif-btn"
              popoverTarget={notifPopoverId}
              title={bellLabel}
              aria-label={bellLabel}
            >
              <Bell size={18} aria-hidden="true" />
              {badgeCount > 0 && (
                <span className="notif-pill">
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              )}
            </button>

            <div
              ref={notifPopoverRef}
              id={notifPopoverId}
              popover="auto"
              className="notif-popover"
              aria-labelledby={`${notifPopoverId}-title`}
            >
              {isManagerOrAdmin ? (
                <>
                  <div className="notif-popover-header">
                    <h2 id={`${notifPopoverId}-title`} className="notif-popover-title">
                      Phiếu cần phê duyệt
                    </h2>
                    <span className={`badge ${pendingSummary.total > 0 ? 'badge-warning' : 'badge-success'}`}>
                      {pendingSummary.total} chờ duyệt
                    </span>
                  </div>

                  <div className="notif-summary-grid">
                    <button
                      type="button"
                      className="notif-summary-item"
                      onClick={() => handlePendingNavigate('/inbound?status=PENDING')}
                    >
                      <span className="notif-summary-label">Nhập kho</span>
                      <strong className="notif-summary-count num">{pendingSummary.inbound}</strong>
                    </button>
                    <button
                      type="button"
                      className="notif-summary-item"
                      onClick={() => handlePendingNavigate('/outbound?status=PENDING')}
                    >
                      <span className="notif-summary-label">Xuất kho</span>
                      <strong className="notif-summary-count num">{pendingSummary.outbound}</strong>
                    </button>
                    <button
                      type="button"
                      className="notif-summary-item"
                      onClick={() => handlePendingNavigate('/audit#pending-audit-title')}
                    >
                      <span className="notif-summary-label">Kiểm kê</span>
                      <strong className="notif-summary-count num">{pendingSummary.audit}</strong>
                    </button>
                  </div>

                  <div className="notif-list">
                    {pendingLoading && pendingSummary.items.length === 0 ? (
                      <div className="notif-empty">Đang tải danh sách phiếu chờ duyệt...</div>
                    ) : pendingSummary.items.length === 0 ? (
                      <div className="notif-empty">Không có phiếu nào đang chờ phê duyệt.</div>
                    ) : (
                      pendingSummary.items.map((tx) => (
                        <button
                          key={tx.id}
                          type="button"
                          className="notif-item"
                          onClick={() => handlePendingNavigate(getPendingTarget(tx.type))}
                        >
                          <div className="notif-item-top">
                            <strong className="mono">{tx.code}</strong>
                            <TypeBadge type={tx.type} />
                          </div>
                          <div className="notif-item-meta">
                            <span>{tx.createdByName || '—'}</span>
                            <span className="nowrap">{formatDateTime(tx.createdAt)}</span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="notif-popover-footer">
                    <button
                      type="button"
                      className="notif-footer-link"
                      onClick={() => handlePendingNavigate('/approvals?tab=pending')}
                    >
                      Mở Phê duyệt &amp; Lịch sử →
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="notif-popover-header">
                    <h2 id={`${notifPopoverId}-title`} className="notif-popover-title">
                      Kết quả yêu cầu của tôi
                    </h2>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        className="notif-mark-read-btn"
                        onClick={markAllDecisionsSeen}
                      >
                        Đánh dấu đã đọc
                      </button>
                    ) : (
                      <span className="badge badge-neutral">Đã xem hết</span>
                    )}
                  </div>

                  <div className="notif-summary-grid notif-summary-grid-2">
                    <button
                      type="button"
                      className={`notif-summary-item ${staffFilter === 'COMPLETED' ? 'active' : ''}`}
                      onClick={() => setStaffFilter((prev) => (prev === 'COMPLETED' ? 'ALL' : 'COMPLETED'))}
                    >
                      <span className="notif-summary-label">Đã phê duyệt</span>
                      <strong className="notif-summary-count success num">{approvedCount}</strong>
                    </button>
                    <button
                      type="button"
                      className={`notif-summary-item ${staffFilter === 'CANCELLED' ? 'active' : ''}`}
                      onClick={() => setStaffFilter((prev) => (prev === 'CANCELLED' ? 'ALL' : 'CANCELLED'))}
                    >
                      <span className="notif-summary-label">Bị từ chối</span>
                      <strong className="notif-summary-count danger num">{rejectedCount}</strong>
                    </button>
                  </div>

                  <div className="notif-list">
                    {pendingLoading && staffDecisions.length === 0 ? (
                      <div className="notif-empty">Đang tải thông báo...</div>
                    ) : filteredStaffDecisions.length === 0 ? (
                      <div className="notif-empty">
                        {staffFilter === 'ALL'
                          ? 'Chưa có yêu cầu nào được phê duyệt hoặc từ chối.'
                          : 'Không có phiếu phù hợp bộ lọc.'}
                      </div>
                    ) : (
                      filteredStaffDecisions.slice(0, 10).map((tx) => {
                        const isUnread = !seenDecisionKeys.has(getDecisionKey(tx));
                        const isApproved = tx.status === 'COMPLETED';
                        return (
                          <button
                            key={tx.id}
                            type="button"
                            className={`notif-item ${isUnread ? 'notif-item-unread' : ''}`}
                            onClick={() => handleDecisionClick(tx)}
                          >
                            <div className="notif-item-top">
                              <span className="notif-item-code-wrap">
                                {isUnread && <span className="notif-unread-dot" aria-label="Chưa đọc" />}
                                <strong className="mono">{tx.code}</strong>
                              </span>
                              <span className="notif-item-badges">
                                <TypeBadge type={tx.type} />
                                <span className={`badge ${isApproved ? 'badge-success' : 'badge-danger'}`}>
                                  {isApproved ? 'Đã duyệt' : 'Từ chối'}
                                </span>
                              </span>
                            </div>
                            <div className="notif-item-meta">
                              <span>
                                {isApproved ? 'Duyệt bởi' : 'Từ chối bởi'}: {tx.approvedByName || '—'}
                              </span>
                              <span className="nowrap">{formatDateTime(tx.completedAt || tx.createdAt)}</span>
                            </div>
                            {!isApproved && tx.rejectionReason && (
                              <div className="notif-item-reason">Lý do: {tx.rejectionReason}</div>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="notif-popover-footer">
                    <button
                      type="button"
                      className="notif-footer-link"
                      onClick={() => handlePendingNavigate('/approvals')}
                    >
                      Xem tất cả yêu cầu của tôi →
                    </button>
                  </div>
                </>
              )}
            </div>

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
