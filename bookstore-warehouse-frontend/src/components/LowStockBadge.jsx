export function LowStockBadge({ stockQuantity, minStockLevel }) {
  if (stockQuantity <= 0) {
    return <span className="badge badge-danger">Hết hàng</span>;
  }
  if (stockQuantity <= minStockLevel) {
    return <span className="badge badge-warning">Sắp hết ({stockQuantity}/{minStockLevel})</span>;
  }
  return <span className="badge badge-success">Ổn định</span>;
}

export function StatusBadge({ status }) {
  const map = {
    PENDING: { label: 'Chờ duyệt', cls: 'badge-warning' },
    COMPLETED: { label: 'Hoàn tất', cls: 'badge-success' },
    CANCELLED: { label: 'Đã hủy', cls: 'badge-danger' },
  };
  const info = map[status] || { label: status, cls: 'badge-neutral' };
  return <span className={`badge ${info.cls}`}>{info.label}</span>;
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
