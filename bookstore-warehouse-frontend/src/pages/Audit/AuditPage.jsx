import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Filter, XCircle } from 'lucide-react';
import { booksApi, transactionsApi } from '../../api/endpoints';
import { extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/LowStockBadge';
import { formatDateTime } from '../../utils/format';

const VARIANCE_REASONS = ['Hư hỏng / rách bìa', 'Thất thoát', 'Nhầm lẫn kiểm đếm', 'Cập nhật chênh lệch tồn'];

export default function AuditPage() {
  const { isManagerOrAdmin } = useAuth();

  const [shelfZone, setShelfZone] = useState('');
  const [auditRows, setAuditRows] = useState([]);
  const [auditNote, setAuditNote] = useState('');
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [auditHistory, setAuditHistory] = useState([]);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadBooksForZone = async (zone = shelfZone) => {
    setLoadingBooks(true);
    setError('');
    try {
      const res = await booksApi.list({
        shelfZone: zone.trim() || undefined,
        page: 0,
        size: 100,
        sortBy: 'shelfLocation',
        sortDir: 'asc',
      });
      setAuditRows(
        (res.content || []).map((book) => ({
          book,
          selected: false,
          actualQuantity: String(book.stockQuantity),
          varianceReason: '',
        }))
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể tải danh sách sách để kiểm kê'));
    } finally {
      setLoadingBooks(false);
    }
  };

  const loadAuditHistory = async () => {
    try {
      const res = await transactionsApi.list({ type: 'ADJUSTMENT', page: 0, size: 20 });
      setAuditHistory(res.content || []);
    } catch {
      // Handled silently if none
    }
  };

  useEffect(() => {
    loadBooksForZone('');
    loadAuditHistory();
  }, []);

  const updateRow = (bookId, patch) => {
    setAuditRows((prev) =>
      prev.map((row) => (row.book.id === bookId ? { ...row, ...patch } : row))
    );
  };

  const handleSubmitAudit = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');

    const chosen = auditRows.filter((row) => row.selected);
    if (chosen.length === 0) {
      setError('Vui lòng tick chọn ít nhất một đầu sách đã kiểm đếm.');
      return;
    }

    for (const row of chosen) {
      const actual = Number(row.actualQuantity);
      if (Number.isNaN(actual) || actual < 0) {
        setError(`Số lượng đếm thực tế không hợp lệ cho sách "${row.book.title}".`);
        return;
      }
      const variance = actual - row.book.stockQuantity;
      if (variance !== 0 && !row.varianceReason.trim()) {
        setError(`Vui lòng nhập/chọn lý do chênh lệch cho sách "${row.book.title}" (lệch ${variance}).`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const created = await transactionsApi.create({
        type: 'ADJUSTMENT',
        auditScope: shelfZone.trim() ? `Khu vực kệ ${shelfZone.trim().toUpperCase()}` : 'Toàn kho',
        note: auditNote.trim() || 'Phiên kiểm kê định kỳ kho nhà sách',
        items: chosen.map((row) => ({
          bookId: row.book.id,
          actualQuantity: Number(row.actualQuantity),
          unitCost: Number(row.book.unitPrice),
          varianceReason: row.varianceReason.trim() || 'Khớp kiểm kê',
        })),
      });
      setFeedback(`Đã lập phiếu kiểm kê ${created.code} ở trạng thái PENDING (chờ Quản lý duyệt điều chỉnh).`);
      setAuditNote('');
      loadAuditHistory();
      loadBooksForZone(shelfZone);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể tạo phiếu kiểm kê'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveAudit = async (tx) => {
    if (!window.confirm(`Duyệt điều chỉnh tồn kho theo biên bản kiểm kê ${tx.code}?`)) return;
    setError('');
    try {
      await transactionsApi.approve(tx.id);
      setFeedback(`Đã duyệt biên bản kiểm kê ${tx.code} và cập nhật tồn kho thực tế.`);
      loadAuditHistory();
      loadBooksForZone(shelfZone);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể duyệt biên bản kiểm kê'));
    }
  };

  const handleCancelAudit = async (tx) => {
    if (!window.confirm(`Hủy yêu cầu kiểm kê ${tx.code}?`)) return;
    setError('');
    try {
      await transactionsApi.cancel(tx.id);
      setFeedback(`Đã hủy phiếu kiểm kê ${tx.code}.`);
      loadAuditHistory();
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể hủy phiếu kiểm kê'));
    }
  };

  const selectedCount = auditRows.filter((r) => r.selected).length;
  const pendingAudits = auditHistory.filter((tx) => tx.status === 'PENDING');
  const completedOrCancelledAudits = auditHistory.filter((tx) => tx.status !== 'PENDING');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Kiểm kê &amp; Điều chỉnh Kho (Stock Audit)</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Chọn khu vực kệ hoặc toàn kho, nhập số lượng đếm thực tế — hệ thống tự động tính độ lệch (variance = actual - system).
          </p>
        </div>
      </div>

      {feedback && (
        <div className="alert alert-success" role="status" aria-live="polite">
          {feedback}
        </div>
      )}
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <section className="card">
        <div className="card-header">
          <h2>1. Lập phiên kiểm kê mới</h2>
          <form
            className="btn-group"
            onSubmit={(e) => {
              e.preventDefault();
              loadBooksForZone(shelfZone);
            }}
          >
            <input
              type="text"
              aria-label="Lọc khu vực kệ để kiểm kê"
              value={shelfZone}
              onChange={(e) => setShelfZone(e.target.value)}
              placeholder="Khu vực kệ (VD: A1, B, hoặc để trống = Toàn kho)"
              style={{ width: 290 }}
            />
            <button type="submit" className="btn btn-outline">
              <Filter size={15} aria-hidden="true" />
              Nạp danh sách kệ
            </button>
          </form>
        </div>

        <form onSubmit={handleSubmitAudit}>
          <div tabIndex={0} role="region" aria-label="Bảng nhập số liệu kiểm kê thực tế" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Chọn</th>
                  <th scope="col">Kệ</th>
                  <th scope="col">Tên sách</th>
                  <th scope="col" className="text-right">Tồn hệ thống</th>
                  <th scope="col" style={{ width: 130 }}>Đếm thực tế</th>
                  <th scope="col" className="text-right">Độ lệch</th>
                  <th scope="col" style={{ width: 230 }}>Lý do chênh lệch</th>
                </tr>
              </thead>
              <tbody>
                {loadingBooks ? (
                  <tr>
                    <td colSpan={7} className="text-center muted">
                      Đang nạp đầu sách...
                    </td>
                  </tr>
                ) : auditRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center muted">
                      Không có đầu sách nào trong khu vực này.
                    </td>
                  </tr>
                ) : (
                  auditRows.map((row) => {
                    const actual = Number(row.actualQuantity);
                    const variance = Number.isNaN(actual) ? 0 : actual - row.book.stockQuantity;
                    return (
                      <tr key={row.book.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Chọn kiểm kê ${row.book.title}`}
                            checked={row.selected}
                            onChange={(e) => updateRow(row.book.id, { selected: e.target.checked })}
                            style={{ width: 18, height: 18 }}
                          />
                        </td>
                        <td className="mono nowrap">
                          <span className="badge badge-neutral">{row.book.shelfLocation}</span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{row.book.title}</td>
                        <td className="text-right nowrap">
                          <strong>{row.book.stockQuantity}</strong>
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            aria-label={`Số lượng thực tế của ${row.book.title}`}
                            value={row.actualQuantity}
                            onChange={(e) =>
                              updateRow(row.book.id, {
                                actualQuantity: e.target.value,
                                selected: true,
                              })
                            }
                          />
                        </td>
                        <td className="text-right nowrap">
                          <span
                            className={`badge ${
                              variance === 0
                                ? 'badge-neutral'
                                : variance > 0
                                ? 'badge-success'
                                : 'badge-danger'
                            }`}
                          >
                            {variance > 0 ? `+${variance}` : variance}
                          </span>
                        </td>
                        <td>
                          <input
                            type="text"
                            list="variance-reason-list"
                            value={row.varianceReason}
                            placeholder={variance !== 0 ? 'Bắt buộc nhập lý do...' : 'Tùy chọn'}
                            onChange={(e) =>
                              updateRow(row.book.id, {
                                varianceReason: e.target.value,
                                selected: true,
                              })
                            }
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <datalist id="variance-reason-list">
            {VARIANCE_REASONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>

          <div className="filter-bar" style={{ marginTop: '1rem' }}>
            <div className="field" style={{ flex: '1 1 320px', marginBottom: 0 }}>
              <label htmlFor="audit-note">Ghi chú phiên kiểm kê</label>
              <input
                id="audit-note"
                type="text"
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                placeholder="VD: Kiểm kê cuối tháng khu vực kệ A1..."
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={submitting || selectedCount === 0}>
              <ClipboardCheck size={16} aria-hidden="true" />
              {submitting ? 'Đang gửi...' : `Tạo yêu cầu kiểm kê (${selectedCount} đầu sách)`}
            </button>
          </div>
        </form>
      </section>

      {pendingAudits.length > 0 && (
        <section className="card" aria-labelledby="pending-audit-title">
          <h2 id="pending-audit-title" style={{ marginTop: 0, marginBottom: '0.85rem', fontSize: '1.05rem' }}>
            Phiếu kiểm kê đang chờ duyệt ({pendingAudits.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {pendingAudits.map((tx) => (
              <div
                key={tx.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  padding: '0.75rem 0.9rem',
                  border: '1px solid #fde68a',
                  background: '#fffbeb',
                  borderRadius: '9px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong className="mono">{tx.code}</strong>
                    <StatusBadge status={tx.status} />
                    <span className="muted">• {tx.auditScope || 'Toàn kho'}</span>
                  </div>
                  <div className="muted" style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>
                    Người lập: <strong>{tx.createdByName || '—'}</strong> • {formatDateTime(tx.createdAt)}
                    {tx.note ? ` • ${tx.note}` : ''}
                  </div>
                </div>
                {isManagerOrAdmin && (
                  <div className="btn-group-nowrap">
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      onClick={() => handleApproveAudit(tx)}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      Duyệt điều chỉnh
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleCancelAudit(tx)}
                    >
                      <XCircle size={14} aria-hidden="true" />
                      Hủy
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="audit-history-title">
        <h2 id="audit-history-title" style={{ marginTop: 0, marginBottom: '0.85rem', fontSize: '1.05rem' }}>
          2. Lịch sử phiên kiểm kê
        </h2>
        <div tabIndex={0} role="region" aria-labelledby="audit-history-title" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Mã biên bản</th>
                <th scope="col">Phạm vi</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Người lập</th>
                <th scope="col">Người duyệt</th>
                <th scope="col">Ghi chú</th>
                <th scope="col">Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {completedOrCancelledAudits.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center muted">
                    Chưa có lịch sử phiên kiểm kê nào.
                  </td>
                </tr>
              ) : (
                completedOrCancelledAudits.map((tx) => (
                  <tr key={tx.id}>
                    <td className="mono nowrap">
                      <strong>{tx.code}</strong>
                    </td>
                    <td className="nowrap">{tx.auditScope || 'Toàn kho'}</td>
                    <td className="nowrap">
                      <StatusBadge status={tx.status} />
                    </td>
                    <td className="nowrap">{tx.createdByName || '—'}</td>
                    <td className="nowrap">{tx.approvedByName || <span className="muted">—</span>}</td>
                    <td className="muted">{tx.note || '—'}</td>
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
  );
}
