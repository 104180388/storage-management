export function LowStockBadge({ stockQuantity, minStockLevel }) {
  if (stockQuantity <= 0) {
    return (
      <span className="badge badge-danger">
        <span className="status-dot" aria-hidden="true" />
        Hết hàng
      </span>
    );
  }
  if (stockQuantity <= minStockLevel) {
    return (
      <span className="badge badge-warning">
        <span className="status-dot" aria-hidden="true" />
        Sắp hết ({stockQuantity}/{minStockLevel})
      </span>
    );
  }
  return (
    <span className="badge badge-success">
      <span className="status-dot" aria-hidden="true" />
      Ổn định
    </span>
  );
}

export function StockLevelMeter({ stockQuantity, minStockLevel }) {
  const safeMin = Math.max(1, Number(minStockLevel || 1));
  const ratio = Math.min(100, Math.round((Number(stockQuantity || 0) / (safeMin * 2)) * 100));
  const tone =
    stockQuantity <= 0 ? 'danger' : stockQuantity <= minStockLevel ? 'warning' : 'success';

  return (
    <div className="stock-meter" aria-hidden="true">
      <div className={`stock-meter-fill ${tone}`} style={{ width: `${Math.max(stockQuantity > 0 ? 8 : 0, ratio)}%` }} />
    </div>
  );
}

export function StatusBadge({ status }) {
  const map = {
    PENDING: { label: 'Chờ duyệt', cls: 'badge-warning' },
    COMPLETED: { label: 'Hoàn tất', cls: 'badge-success' },
    CANCELLED: { label: 'Đã hủy', cls: 'badge-danger' },
  };
  const info = map[status] || { label: status, cls: 'badge-neutral' };
  return (
    <span className={`badge ${info.cls}`}>
      <span className="status-dot" aria-hidden="true" />
      {info.label}
    </span>
  );
}

export function TypeBadge({ type }) {
  const map = {
    INBOUND: { label: 'Nhập kho', cls: 'badge-info' },
    OUTBOUND: { label: 'Xuất kho', cls: 'badge-purple' },
    ADJUSTMENT: { label: 'Kiểm kê', cls: 'badge-neutral' },
  };
  const info = map[type] || { label: type, cls: 'badge-neutral' };
  return <span className={`badge ${info.cls}`}>{info.label}</span>;
}

export function RoleBadge({ role }) {
  const map = {
    ROLE_ADMIN: { label: 'Quản trị viên', cls: 'badge-danger' },
    ROLE_MANAGER: { label: 'Quản lý kho', cls: 'badge-info' },
    ROLE_STAFF: { label: 'Nhân viên kho', cls: 'badge-neutral' },
  };
  const info = map[role] || { label: role, cls: 'badge-neutral' };
  return <span className={`badge ${info.cls}`}>{info.label}</span>;
}
