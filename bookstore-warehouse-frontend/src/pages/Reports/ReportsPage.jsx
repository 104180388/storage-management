import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { reportsApi } from '../../api/endpoints';
import { extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { LowStockBadge, StockLevelMeter, TypeBadge } from '../../components/LowStockBadge';
import Pagination from '../../components/Pagination';
import { formatCompactVnd, formatCurrency, formatDateTime } from '../../utils/format';

export default function ReportsPage() {
  const { isManagerOrAdmin } = useAuth();
  const [tab, setTab] = useState('low-stock');

  const [lowStock, setLowStock] = useState([]);
  const [slowDays, setSlowDays] = useState(30);
  const [slowMoving, setSlowMoving] = useState([]);
  const [valuation, setValuation] = useState(null);
  const [logsPage, setLogsPage] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [logPageNum, setLogPageNum] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    setLoading(true);

    if (tab === 'low-stock') {
      reportsApi
        .lowStock()
        .then((res) => { if (active) setLowStock(res); })
        .catch((e) => { if (active) setError(extractErrorMessage(e)); })
        .finally(() => { if (active) setLoading(false); });
    } else if (tab === 'slow-moving' && isManagerOrAdmin) {
      reportsApi
        .slowMoving(slowDays)
        .then((res) => { if (active) setSlowMoving(res); })
        .catch((e) => { if (active) setError(extractErrorMessage(e)); })
        .finally(() => { if (active) setLoading(false); });
    } else if (tab === 'valuation' && isManagerOrAdmin) {
      reportsApi
        .valuation()
        .then((res) => { if (active) setValuation(res); })
        .catch((e) => { if (active) setError(extractErrorMessage(e)); })
        .finally(() => { if (active) setLoading(false); });
    } else if (tab === 'logs' && isManagerOrAdmin) {
      reportsApi
        .logs({ page: logPageNum, size: 20 })
        .then((res) => { if (active) setLogsPage(res); })
        .catch((e) => { if (active) setError(extractErrorMessage(e)); })
        .finally(() => { if (active) setLoading(false); });
    } else {
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [tab, slowDays, logPageNum, isManagerOrAdmin]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Báo cáo &amp; Truy vết Tồn kho</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Cảnh báo sách sắp hết, hàng tồn đọng lâu ngày (slow-moving), giá trị tồn theo giá vốn và sổ cái biến động.
          </p>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Loại báo cáo kho">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'low-stock'}
          className={`tab-btn ${tab === 'low-stock' ? 'active' : ''}`}
          onClick={() => setTab('low-stock')}
        >
          Sách sắp hết hàng
        </button>

        {isManagerOrAdmin && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'slow-moving'}
              className={`tab-btn ${tab === 'slow-moving' ? 'active' : ''}`}
              onClick={() => setTab('slow-moving')}
            >
              Sách tồn đọng (Slow-moving)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'valuation'}
              className={`tab-btn ${tab === 'valuation' ? 'active' : ''}`}
              onClick={() => setTab('valuation')}
            >
              Giá trị tồn kho (Giá vốn)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'logs'}
              className={`tab-btn ${tab === 'logs' ? 'active' : ''}`}
              onClick={() => setTab('logs')}
            >
              Nhật ký biến động toàn kho
            </button>
          </>
        )}
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {tab === 'low-stock' && (
        <section className="card">
          <div className="card-header">
            <h2>Danh sách sách chạm / dưới ngưỡng tồn tối thiểu ({lowStock.length})</h2>
          </div>
          <div tabIndex={0} role="region" aria-label="Báo cáo sách sắp hết hàng" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Tên sách</th>
                  <th scope="col">Tác giả</th>
                  <th scope="col">Thể loại</th>
                  <th scope="col" className="text-center nowrap">Vị trí kệ</th>
                  <th scope="col" className="text-right nowrap">Tồn hiện tại</th>
                  <th scope="col" className="text-center nowrap">Ngưỡng tối thiểu</th>
                  <th scope="col" className="text-center nowrap">Cảnh báo</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="text-center muted">
                      Đang tải báo cáo...
                    </td>
                  </tr>
                ) : lowStock.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center muted">
                      Không có đầu sách nào dưới ngưỡng tồn tối thiểu.
                    </td>
                  </tr>
                ) : (
                  lowStock.map((book) => (
                    <tr key={book.id}>
                      <td>
                        <strong>{book.title}</strong>
                      </td>
                      <td className="nowrap">{book.author}</td>
                      <td className="nowrap">{book.categoryName}</td>
                      <td className="mono text-center nowrap">{book.shelfLocation}</td>
                      <td className="text-right nowrap">
                        <div className="stock-cell">
                          <StockLevelMeter stockQuantity={book.stockQuantity} minStockLevel={book.minStockLevel} />
                          <strong>{book.stockQuantity}</strong>
                        </div>
                      </td>
                      <td className="text-center nowrap">{book.minStockLevel}</td>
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
      )}

      {tab === 'slow-moving' && isManagerOrAdmin && (
        <section className="card">
          <div className="card-header">
            <h2>Sách tồn đọng không có lượt xuất trong {slowDays} ngày qua ({slowMoving.length})</h2>
            <select
              id="slow-moving-days"
              name="slowDays"
              aria-label="Số ngày không phát sinh xuất kho"
              value={slowDays}
              onChange={(e) => setSlowDays(Number(e.target.value))}
              style={{ width: 'auto' }}
            >
              <option value={14}>14 ngày</option>
              <option value={30}>30 ngày</option>
              <option value={60}>60 ngày</option>
              <option value={90}>90 ngày</option>
            </select>
          </div>
          <div tabIndex={0} role="region" aria-label="Báo cáo sách tồn đọng" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Tên sách</th>
                  <th scope="col">Tác giả</th>
                  <th scope="col">Thể loại</th>
                  <th scope="col" className="text-center nowrap">Vị trí kệ</th>
                  <th scope="col" className="text-right nowrap">Số lượng tồn</th>
                  <th scope="col" className="text-right nowrap">Giá trị đọng vốn</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="text-center muted">
                      Đang phân tích dữ liệu...
                    </td>
                  </tr>
                ) : slowMoving.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center muted">
                      Không có đầu sách tồn đọng trong khoảng thời gian đã chọn.
                    </td>
                  </tr>
                ) : (
                  slowMoving.map((book) => (
                    <tr key={book.id}>
                      <td>
                        <strong>{book.title}</strong>
                      </td>
                      <td className="nowrap">{book.author}</td>
                      <td className="nowrap">{book.categoryName}</td>
                      <td className="mono text-center nowrap">{book.shelfLocation}</td>
                      <td className="text-right nowrap">
                        <div className="stock-cell">
                          <StockLevelMeter stockQuantity={book.stockQuantity} minStockLevel={book.minStockLevel} />
                          <strong>{book.stockQuantity}</strong>
                        </div>
                      </td>
                      <td className="text-right nowrap">
                        {formatCurrency(Number(book.unitPrice) * Number(book.stockQuantity))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'valuation' && isManagerOrAdmin && !valuation && loading && (
        <div className="center-state" role="status">
          Đang tính toán giá trị tồn kho...
        </div>
      )}

      {tab === 'valuation' && isManagerOrAdmin && valuation && (
        <>
          <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <div className="kpi-card">
              <div className="kpi-label">Tổng đầu sách</div>
              <div className="kpi-value">{valuation.totalTitles}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Tổng số lượng bản sách</div>
              <div className="kpi-value">{valuation.totalUnits.toLocaleString('vi-VN')}</div>
            </div>
            <div className="kpi-card accent">
              <div className="kpi-label">Tổng giá trị tồn kho theo giá vốn</div>
              <div className="kpi-value">{formatCurrency(valuation.totalInventoryValue)}</div>
            </div>
          </div>

          <section className="card">
            <h2 style={{ marginTop: 0 }}>Giá trị tồn kho theo Thể loại</h2>
            <div style={{ width: '100%', height: 280, marginBottom: '1.25rem' }}>
              <ResponsiveContainer>
                <BarChart data={valuation.categories} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="categoryName" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    width={64}
                    tickFormatter={formatCompactVnd}
                    tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => formatCurrency(val)}
                    cursor={{ fill: 'var(--surface-hover)' }}
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      borderRadius: '10px',
                      color: 'var(--text)',
                    }}
                    itemStyle={{ color: 'var(--text)' }}
                    labelStyle={{ color: 'var(--text)', fontWeight: 700 }}
                  />
                  <Bar dataKey="totalValue" name="Giá trị tồn (VNĐ)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div tabIndex={0} role="region" aria-label="Bảng phân bổ giá trị tồn theo thể loại" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Thể loại</th>
                    <th scope="col" className="text-center nowrap">Số đầu sách</th>
                    <th scope="col" className="text-right nowrap">Tổng tồn (cuốn)</th>
                    <th scope="col" className="text-right nowrap">Tổng giá trị (giá vốn)</th>
                  </tr>
                </thead>
                <tbody>
                  {valuation.categories.map((cat) => (
                    <tr key={cat.categoryId}>
                      <td>
                        <strong>{cat.categoryName}</strong>
                      </td>
                      <td className="text-center nowrap">{cat.bookCount}</td>
                      <td className="text-right">{cat.totalUnits.toLocaleString('vi-VN')}</td>
                      <td className="text-right">
                        <strong>{formatCurrency(cat.totalValue)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === 'logs' && isManagerOrAdmin && (
        <section className="card">
          <div className="card-header">
            <h2>Sổ cái lịch sử biến động tồn kho ({logsPage.totalElements} dòng)</h2>
          </div>
          <div tabIndex={0} role="region" aria-label="Nhật ký biến động toàn kho" className="table-wrapper">
            <table className="data-table data-table-compact">
              <thead>
                <tr>
                  <th scope="col">Thời gian</th>
                  <th scope="col">Tên sách</th>
                  <th scope="col">Mã phiếu</th>
                  <th scope="col" className="text-center nowrap">Loại</th>
                  <th scope="col" className="text-center nowrap">Biến động</th>
                  <th scope="col" className="text-right nowrap">Tồn trước</th>
                  <th scope="col" className="text-right nowrap">Tồn sau</th>
                  <th scope="col">Người duyệt</th>
                  <th scope="col">Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center muted">
                      Đang tải sổ cái...
                    </td>
                  </tr>
                ) : logsPage.content.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center muted">
                      Chưa có bản ghi lịch sử nào.
                    </td>
                  </tr>
                ) : (
                  logsPage.content.map((log) => (
                    <tr key={log.id}>
                      <td className="muted nowrap" style={{ fontSize: '0.8rem' }}>
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td style={{ fontWeight: 600 }}>{log.bookTitle}</td>
                      <td className="mono nowrap" style={{ fontWeight: 600 }}>
                        {log.transactionCode}
                      </td>
                      <td className="text-center nowrap">
                        <TypeBadge type={log.transactionType} />
                      </td>
                      <td className="text-center nowrap">
                        <span
                          className={`badge ${
                            log.changeAmount > 0
                              ? 'badge-success'
                              : log.changeAmount < 0
                              ? 'badge-danger'
                              : 'badge-neutral'
                          }`}
                        >
                          {log.changeAmount > 0 ? `+${log.changeAmount}` : log.changeAmount}
                        </span>
                      </td>
                      <td className="text-right mono nowrap muted">{log.quantityBefore}</td>
                      <td className="text-right mono nowrap">
                        <strong>{log.quantityAfter}</strong>
                      </td>
                      <td className="nowrap">{log.performedByName}</td>
                      <td className="muted">{log.note || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={logsPage.page}
            totalPages={logsPage.totalPages}
            totalElements={logsPage.totalElements}
            onPageChange={setLogPageNum}
          />
        </section>
      )}
    </div>
  );
}
