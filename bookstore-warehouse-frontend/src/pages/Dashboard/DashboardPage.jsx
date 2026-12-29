import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BookOpen, Clock, Coins, PackageCheck, RefreshCw } from 'lucide-react';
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
import { extractErrorMessage } from '../../api/client';
import { LowStockBadge, StatusBadge, TypeBadge } from '../../components/LowStockBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [days, setDays] = useState(14);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async (rangeDays = days) => {
    setLoading(true);
    setError('');
    try {
      const res = await reportsApi.dashboard(rangeDays);
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể tải dữ liệu Dashboard'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard(days);
  }, [days]);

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
          <section className="kpi-grid" aria-label="Chỉ số kho hàng">
            <div className="kpi-card">
              <div className="kpi-label">
                <span>Tổng đầu sách đang quản lý</span>
                <BookOpen size={18} color="#2563eb" aria-hidden="true" />
              </div>
              <div className="kpi-value">{data.totalTitles.toLocaleString('vi-VN')}</div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">
                <span>Tổng số bản sách tồn kho</span>
                <PackageCheck size={18} color="#15803d" aria-hidden="true" />
              </div>
              <div className="kpi-value">{data.totalUnitsInStock.toLocaleString('vi-VN')}</div>
            </div>

            <div className="kpi-card warn">
              <div className="kpi-label">
                <span>Cảnh báo sắp hết hàng</span>
                <AlertTriangle size={18} color="#dc2626" aria-hidden="true" />
              </div>
              <div className="kpi-value">{data.lowStockCount}</div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">
                <span>Phiếu đang chờ duyệt</span>
                <Clock size={18} color="#b45309" aria-hidden="true" />
              </div>
              <div className="kpi-value">{data.pendingTransactionsCount}</div>
            </div>

            <div className="kpi-card accent">
              <div className="kpi-label">
                <span>Tổng giá trị tồn (giá vốn)</span>
                <Coins size={18} color="#1d4ed8" aria-hidden="true" />
              </div>
              <div className="kpi-value" style={{ fontSize: '1.35rem' }}>
                {formatCurrency(data.totalInventoryValue)}
              </div>
            </div>
          </section>

          <section className="card" aria-labelledby="flow-chart-heading">
            <div className="card-header">
              <h2 id="flow-chart-heading">Biểu đồ lưu lượng Nhập / Xuất kho ({days} ngày)</h2>
              <div className="btn-group">
                <Link to="/inbound" className="btn btn-outline btn-sm">
                  Nhập kho →
                </Link>
                <Link to="/outbound" className="btn btn-outline btn-sm">
                  Xuất kho →
                </Link>
              </div>
            </div>
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer>
                <BarChart data={data.dailyFlow} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="inboundQty" name="Số lượng nhập" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="outboundQty" name="Số lượng xuất" fill="#f97316" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="grid-2">
            <section className="card" aria-labelledby="dash-low-stock">
              <div className="card-header">
                <h2 id="dash-low-stock">Đầu sách chạm / dưới ngưỡng tồn tối thiểu</h2>
                <Link to="/books?lowStockOnly=true" className="btn btn-outline btn-sm">
                  Xem toàn bộ
                </Link>
              </div>
              <div tabIndex={0} role="region" aria-labelledby="dash-low-stock" className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Tên sách</th>
                      <th scope="col">Kệ</th>
                      <th scope="col" className="text-right">Tồn kho</th>
                      <th scope="col">Trạng thái</th>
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
                          <td className="nowrap">
                            <span className="badge badge-neutral mono">{book.shelfLocation}</span>
                          </td>
                          <td className="text-right nowrap">
                            <strong>{book.stockQuantity}</strong>
                          </td>
                          <td className="nowrap">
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
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Mã phiếu</th>
                      <th scope="col">Loại</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Người lập</th>
                      <th scope="col">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center muted">
                          Chưa có giao dịch nào.
                        </td>
                      </tr>
                    ) : (
                      data.recentTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="mono nowrap">
                            <strong>{tx.code}</strong>
                          </td>
                          <td className="nowrap">
                            <TypeBadge type={tx.type} />
                          </td>
                          <td className="nowrap">
                            <StatusBadge status={tx.status} />
                          </td>
                          <td className="nowrap">{tx.createdByName}</td>
                          <td className="muted nowrap" style={{ fontSize: '0.82rem' }}>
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
