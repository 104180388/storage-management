import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  ClipboardCheck,
  Clock,
  Coins,
  ExternalLink,
  PackageCheck,
  RefreshCw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { reportsApi } from '../../api/endpoints';
import { extractErrorMessage, MVC_BASE_URL } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { LowStockBadge, StatusBadge, StockLevelMeter, TypeBadge } from '../../components/LowStockBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function DashboardPage() {
  const { isManagerOrAdmin } = useAuth();
  const [data, setData] = useState(null);
  const [days, setDays] = useState(14);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async (rangeDays = days, isActive = () => true) => {
    setLoading(true);
    setError('');
    try {
      const res = await reportsApi.dashboard(rangeDays);
      if (isActive()) setData(res);
    } catch (err) {
      if (isActive()) setError(extractErrorMessage(err, 'Không thể tải dữ liệu Dashboard'));
    } finally {
      if (isActive()) setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    loadDashboard(days, () => active);
    return () => {
      active = false;
    };
  }, [days]);

  const flowTotals = useMemo(() => {
    if (!data?.dailyFlow) return { inbound: 0, outbound: 0 };
    return data.dailyFlow.reduce(
      (acc, d) => ({
        inbound: acc.inbound + Number(d.inboundQty || 0),
        outbound: acc.outbound + Number(d.outboundQty || 0),
      }),
      { inbound: 0, outbound: 0 }
    );
  }, [data]);

  const healthyTitles = data ? Math.max(0, data.totalTitles - data.lowStockCount) : 0;
  const healthPercent = data && data.totalTitles > 0 ? Math.round((healthyTitles / data.totalTitles) * 100) : 100;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Tổng quan Kho Nhà sách</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Theo dõi tồn kho thời gian thực, biến động nhập/xuất và cảnh báo đầu sách cần nhập bổ sung.
          </p>
        </div>
        <div className="btn-group">
          <select
            id="dashboard-days-range"
            name="days"
            aria-label="Khoảng thời gian biểu đồ"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            style={{ width: 'auto' }}
          >
            <option value={7}>7 ngày gần nhất</option>
            <option value={14}>14 ngày gần nhất</option>
            <option value={30}>30 ngày gần nhất</option>
          </select>
          <button type="button" className="btn btn-outline" onClick={() => loadDashboard(days)} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" />
            Làm mới
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="center-state" role="status">
          Đang tải số liệu tổng quan...
        </div>
      ) : data ? (
        <>
          <section
            className={`kpi-grid ${!(isManagerOrAdmin && data.totalInventoryValue != null) ? 'kpi-grid-4' : ''}`}
            aria-label="Chỉ số kho hàng"
          >
            <Link to="/books" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Tổng đầu sách</span>
                <span className="kpi-icon indigo" aria-hidden="true">
                  <BookOpen size={18} />
                </span>
              </div>
              <div className="kpi-value">{data.totalTitles.toLocaleString('vi-VN')}</div>
              <div className="kpi-sub">Đầu sách đang quản lý</div>
            </Link>

            <Link to="/books" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Tổng bản sách tồn</span>
                <span className="kpi-icon emerald" aria-hidden="true">
                  <PackageCheck size={18} />
                </span>
              </div>
              <div className="kpi-value">{data.totalUnitsInStock.toLocaleString('vi-VN')}</div>
              <div className="kpi-sub">Cuốn sẵn sàng trên kệ</div>
            </Link>

            <Link to="/books?lowStockOnly=true" className={`kpi-card ${data.lowStockCount > 0 ? 'warn' : ''}`}>
              <div className="kpi-top">
                <span className="kpi-label">Sắp hết hàng</span>
                <span className="kpi-icon rose" aria-hidden="true">
                  <AlertTriangle size={18} />
                </span>
              </div>
              <div className="kpi-value">{data.lowStockCount}</div>
              <div className="kpi-sub">Chạm / dưới ngưỡng tối thiểu</div>
            </Link>

            <Link to="/inbound?status=PENDING" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Phiếu chờ duyệt</span>
                <span className="kpi-icon amber" aria-hidden="true">
                  <Clock size={18} />
                </span>
              </div>
              <div className="kpi-value">{data.pendingTransactionsCount}</div>
              <div className="kpi-sub">Tổng phiếu PENDING (xem phiếu nhập chờ)</div>
            </Link>

            {isManagerOrAdmin && data.totalInventoryValue != null && (
              <Link to="/reports" className="kpi-card accent">
                <div className="kpi-top">
                  <span className="kpi-label">Giá trị tồn (giá vốn)</span>
                  <span className="kpi-icon sky" aria-hidden="true">
                    <Coins size={18} />
                  </span>
                </div>
                <div className="kpi-value">{formatCurrency(data.totalInventoryValue)}</div>
                <div className="kpi-sub">Tính theo giá vốn hiện hành</div>
              </Link>
            )}
          </section>

          <div className="dashboard-split">
            <section className="card" aria-labelledby="flow-chart-heading">
              <div className="card-header">
                <h2 id="flow-chart-heading">Lưu lượng Nhập / Xuất kho ({days} ngày)</h2>
                <div className="btn-group">
                  <Link to="/inbound" className="btn btn-outline btn-sm">
                    Nhập kho →
                  </Link>
                  <Link to="/outbound" className="btn btn-outline btn-sm">
                    Xuất kho →
                  </Link>
                </div>
              </div>

              <div className="chart-summary-pills">
                <span className="chart-pill num">
                  <span className="chart-pill-dot" style={{ background: '#4f46e5' }} aria-hidden="true" />
                  Tổng nhập: <strong>{flowTotals.inbound.toLocaleString('vi-VN')}</strong> cuốn
                </span>
                <span className="chart-pill num">
                  <span className="chart-pill-dot" style={{ background: '#f97316' }} aria-hidden="true" />
                  Tổng xuất: <strong>{flowTotals.outbound.toLocaleString('vi-VN')}</strong> cuốn
                </span>
              </div>

              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer>
                  <BarChart data={data.dailyFlow} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: 'var(--surface-hover)' }}
                      contentStyle={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        borderRadius: '10px',
                        color: 'var(--text)',
                        boxShadow: 'var(--shadow-md)',
                      }}
                      itemStyle={{ color: 'var(--text)' }}
                      labelStyle={{ color: 'var(--text)', fontWeight: 700 }}
                    />
                    <Legend
                      formatter={(value) => (
                        <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{value}</span>
                      )}
                    />
                    <Bar dataKey="inboundQty" name="Số lượng nhập" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="outboundQty" name="Số lượng xuất" fill="#f97316" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card" aria-labelledby="health-panel-heading">
              <div className="card-header">
                <h2 id="health-panel-heading">Sức khỏe kho &amp; Thao tác nhanh</h2>
              </div>

              <div className="health-ring-row">
                <span className="muted">Tỉ lệ đầu sách đạt mức an toàn</span>
                <span className="health-percent num">{healthPercent}%</span>
              </div>
              <div className="health-bar" role="progressbar" aria-valuenow={healthPercent} aria-valuemin={0} aria-valuemax={100}>
                <div className="health-bar-fill" style={{ width: `${healthPercent}%` }} />
              </div>

              <div style={{ display: 'grid', gap: '0.45rem', fontSize: '0.86rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Đầu sách ổn định</span>
                  <strong className="num">{healthyTitles} / {data.totalTitles}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Cần nhập bổ sung</span>
                  <strong className="num" style={{ color: data.lowStockCount > 0 ? 'var(--danger)' : 'var(--success)' }}>
                    {data.lowStockCount} đầu sách
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="muted">Phiếu chờ quản lý duyệt</span>
                  <strong className="num" style={{ color: data.pendingTransactionsCount > 0 ? 'var(--warning)' : 'var(--text)' }}>
                    {data.pendingTransactionsCount} phiếu
                  </strong>
                </div>
              </div>

              <div className="quick-actions-grid" aria-label="Lối tắt nghiệp vụ">
                <Link to="/inbound" className="quick-action-tile">
                  <ArrowDownToLine size={16} aria-hidden="true" />
                  <span>Lập phiếu nhập</span>
                </Link>
                <Link to="/outbound" className="quick-action-tile">
                  <ArrowUpFromLine size={16} aria-hidden="true" />
                  <span>Lập phiếu xuất</span>
                </Link>
                <Link to="/audit" className="quick-action-tile">
                  <ClipboardCheck size={16} aria-hidden="true" />
                  <span>Kiểm kê kho</span>
                </Link>
                <a
                  href={`${MVC_BASE_URL}/admin/quick-check`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="quick-action-tile"
                >
                  <ExternalLink size={16} aria-hidden="true" />
                  <span>Quầy ISBN</span>
                </a>
              </div>
            </section>
          </div>

          <div className="grid-2">
            <section className="card" aria-labelledby="dash-low-stock">
              <div className="card-header">
                <h2 id="dash-low-stock">Đầu sách chạm / dưới ngưỡng tồn tối thiểu</h2>
                <Link to="/books?lowStockOnly=true" className="btn btn-outline btn-sm">
                  Xem toàn bộ
                </Link>
              </div>
              <div tabIndex={0} role="region" aria-labelledby="dash-low-stock" className="table-wrapper">
                <table className="data-table data-table-compact">
                  <thead>
                    <tr>
                      <th scope="col">Tên sách</th>
                      <th scope="col" className="text-center nowrap">Kệ</th>
                      <th scope="col" className="text-right nowrap">Tồn kho</th>
                      <th scope="col" className="text-center nowrap">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lowStockBooks.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center muted">
                          Tất cả đầu sách đều đạt ngưỡng an toàn.
                        </td>
                      </tr>
                    ) : (
                      data.lowStockBooks.map((book) => (
                        <tr key={book.id}>
                          <td style={{ fontWeight: 600 }}>{book.title}</td>
                          <td className="text-center nowrap">
                            <span className="badge badge-neutral mono">{book.shelfLocation}</span>
                          </td>
                          <td className="text-right nowrap">
                            <div className="stock-cell">
                              <StockLevelMeter
                                stockQuantity={book.stockQuantity}
                                minStockLevel={book.minStockLevel}
                              />
                              <strong>{book.stockQuantity}</strong>
                            </div>
                          </td>
                          <td className="text-center nowrap">
                            <LowStockBadge stockQuantity={book.stockQuantity} minStockLevel={book.minStockLevel} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card" aria-labelledby="dash-recent-tx">
              <div className="card-header">
                <h2 id="dash-recent-tx">Phiếu kho gần đây</h2>
                <div className="btn-group">
                  <Link to="/inbound" className="btn btn-outline btn-sm">
                    + Nhập kho
                  </Link>
                  <Link to="/outbound" className="btn btn-outline btn-sm">
                    + Xuất kho
                  </Link>
                </div>
              </div>
              <div tabIndex={0} role="region" aria-labelledby="dash-recent-tx" className="table-wrapper">
                <table className="data-table data-table-compact">
                  <thead>
                    <tr>
                      <th scope="col">Mã phiếu</th>
                      <th scope="col" className="text-center nowrap">Loại</th>
                      <th scope="col" className="text-center nowrap">Trạng thái</th>
                      <th scope="col" className="text-right nowrap">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center muted">
                          Chưa có giao dịch nào.
                        </td>
                      </tr>
                    ) : (
                      data.recentTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="mono nowrap">
                            <strong>{tx.code}</strong>
                          </td>
                          <td className="text-center nowrap">
                            <TypeBadge type={tx.type} />
                          </td>
                          <td className="text-center nowrap">
                            <StatusBadge status={tx.status} />
                          </td>
                          <td className="muted nowrap text-right" style={{ fontSize: '0.8rem' }}>
                            {formatDateTime(tx.createdAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
