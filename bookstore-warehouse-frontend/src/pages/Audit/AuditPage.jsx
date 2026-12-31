import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, Eye, Filter, Printer, XCircle } from 'lucide-react';
import { booksApi, transactionsApi } from '../../api/endpoints';
import { extractErrorMessage, MVC_BASE_URL } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';
import RejectTransactionModal from '../../components/RejectTransactionModal';
import Pagination from '../../components/Pagination';
import { StatusBadge, TypeBadge } from '../../components/LowStockBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

const VARIANCE_REASONS = ['Hư hỏng / rách bìa', 'Thất thoát', 'Nhầm lẫn kiểm đếm', 'Cập nhật chênh lệch tồn'];

function parseActualQuantity(raw) {
  const text = String(raw ?? '').trim();
  if (text === '') {
    return { valid: false, empty: true, value: null };
  }
  const num = Number(text);
  if (!Number.isInteger(num) || num < 0) {
    return { valid: false, empty: false, value: null };
  }
  return { valid: true, empty: false, value: num };
}

export default function AuditPage() {
  const { isManagerOrAdmin } = useAuth();
  const location = useLocation();

  const [shelfZone, setShelfZone] = useState('');
  const [appliedShelfZone, setAppliedShelfZone] = useState('');
  const [totalZoneBooks, setTotalZoneBooks] = useState(0);
  const [auditRows, setAuditRows] = useState([]);
  const [auditNote, setAuditNote] = useState('');
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [pendingAudits, setPendingAudits] = useState([]);
  const [historyPage, setHistoryPage] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [historyPageNum, setHistoryPageNum] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [detailTx, setDetailTx] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectError, setRejectError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const zoneReqIdRef = useRef(0);
  const historyReqIdRef = useRef(0);
  const detailReqIdRef = useRef(0);

  const loadBooksForZone = async (zone = shelfZone) => {
    const reqId = ++zoneReqIdRef.current;
    const trimmedZone = String(zone ?? '').trim();
    setLoadingBooks(true);
    setError('');
    try {
      const res = await booksApi.list({
        shelfZone: trimmedZone || undefined,
        page: 0,
        size: 100,
        sortBy: 'shelfLocation',
        sortDir: 'asc',
      });
      if (reqId !== zoneReqIdRef.current) return;
      setAppliedShelfZone(trimmedZone);
      setTotalZoneBooks(Number(res.totalElements || 0));
      setAuditRows(
        (res.content || []).map((book) => ({
          book,
          selected: false,
          actualQuantity: String(book.stockQuantity),
          varianceReason: '',
        }))
      );
    } catch (err) {
      if (reqId !== zoneReqIdRef.current) return;
      setError(extractErrorMessage(err, 'Không thể tải danh sách sách để kiểm kê'));
    } finally {
      if (reqId === zoneReqIdRef.current) {
        setLoadingBooks(false);
      }
    }
  };

  const loadPendingAudits = async () => {
    try {
      const res = await transactionsApi.list({ type: 'ADJUSTMENT', status: 'PENDING', page: 0, size: 50 });
      setPendingAudits(res.content || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể tải danh sách phiếu kiểm kê chờ duyệt'));
    }
  };

  const loadAuditHistory = async (targetPage = historyPageNum) => {
    const reqId = ++historyReqIdRef.current;
    setLoadingHistory(true);
    try {
      const res = await transactionsApi.list({ type: 'ADJUSTMENT', page: targetPage, size: 10 });
      if (reqId !== historyReqIdRef.current) return;
      setHistoryPage(res);
    } catch (err) {
      if (reqId !== historyReqIdRef.current) return;
      setError(extractErrorMessage(err, 'Không thể tải lịch sử phiên kiểm kê'));
    } finally {
      if (reqId === historyReqIdRef.current) {
        setLoadingHistory(false);
      }
    }
  };

  useEffect(() => {
    loadBooksForZone('');
    loadPendingAudits();
  }, []);

  useEffect(() => {
    loadAuditHistory(historyPageNum);
  }, [historyPageNum]);

  useEffect(() => {
    if (location.hash === '#pending-audit-title' && pendingAudits.length > 0) {
      document.getElementById('pending-audit-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (location.hash === '#audit-history-title' && !loadingHistory) {
      document.getElementById('audit-history-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash, pendingAudits.length, loadingHistory]);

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
      const parsed = parseActualQuantity(row.actualQuantity);
      if (!parsed.valid) {
        setError(
          parsed.empty
            ? `Vui lòng nhập số lượng đếm thực tế cho sách "${row.book.title}" (không được bỏ trống).`
            : `Số lượng đếm thực tế phải là số nguyên >= 0 cho sách "${row.book.title}".`
        );
        return;
      }
      const variance = parsed.value - row.book.stockQuantity;
      if (variance !== 0 && !row.varianceReason.trim()) {
        setError(`Vui lòng nhập/chọn lý do chênh lệch cho sách "${row.book.title}" (lệch ${variance > 0 ? `+${variance}` : variance}).`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const created = await transactionsApi.create({
        type: 'ADJUSTMENT',
        auditScope: appliedShelfZone ? `Khu vực kệ ${appliedShelfZone.toUpperCase()}` : 'Toàn kho',
        note: auditNote.trim() || 'Phiên kiểm kê định kỳ kho nhà sách',
        items: chosen.map((row) => ({
          bookId: row.book.id,
          actualQuantity: parseActualQuantity(row.actualQuantity).value,
          unitCost: Number(row.book.unitPrice),
          varianceReason: row.varianceReason.trim() || 'Khớp kiểm kê',
        })),
      });
      setFeedback(`Đã lập phiếu kiểm kê ${created.code} ở trạng thái PENDING (chờ Quản lý duyệt điều chỉnh).`);
      window.dispatchEvent(new Event('bwms:pending-changed'));
      setAuditNote('');
      setHistoryPageNum(0);
      loadPendingAudits();
      loadAuditHistory(0);
      loadBooksForZone(appliedShelfZone);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể tạo phiếu kiểm kê'));
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (id) => {
    const reqId = ++detailReqIdRef.current;
    setError('');
    setDetailError('');
    try {
      const detail = await transactionsApi.detail(id);
      if (reqId !== detailReqIdRef.current) return;
      setDetailTx(detail);
    } catch (err) {
      if (reqId !== detailReqIdRef.current) return;
      setError(extractErrorMessage(err, 'Không thể tải chi tiết biên bản kiểm kê'));
    }
  };

  const handleApproveAudit = async (tx) => {
    if (!window.confirm(`Duyệt điều chỉnh tồn kho theo biên bản kiểm kê ${tx.code}?`)) return;
    setActionBusy(true);
    setError('');
    setDetailError('');
    try {
      const updated = await transactionsApi.approve(tx.id);
      setFeedback(`Đã duyệt biên bản kiểm kê ${updated.code} và cập nhật tồn kho thực tế.`);
      if (detailTx?.id === tx.id) setDetailTx(updated);
      window.dispatchEvent(new Event('bwms:pending-changed'));
      window.dispatchEvent(new Event('bwms:inventory-changed'));
      loadPendingAudits();
      loadAuditHistory(historyPageNum);
      loadBooksForZone(appliedShelfZone);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể duyệt biên bản kiểm kê');
      if (detailTx?.id === tx.id) {
        setDetailError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const openCancelAuditModal = (tx) => {
    setRejectError('');
    setRejectTarget(tx);
  };

  const handleConfirmCancelAudit = async (reason) => {
    if (!rejectTarget) return;
    setActionBusy(true);
    setRejectError('');
    setError('');
    setDetailError('');
    try {
      const updated = await transactionsApi.cancel(rejectTarget.id, reason);
      setFeedback(`Đã hủy / từ chối phiếu kiểm kê ${updated.code} kèm lý do: "${updated.rejectionReason || reason}".`);
      window.dispatchEvent(new Event('bwms:pending-changed'));
      if (detailTx?.id === rejectTarget.id) setDetailTx(updated);
      setRejectTarget(null);
      loadPendingAudits();
      loadAuditHistory(historyPageNum);
    } catch (err) {
      setRejectError(extractErrorMessage(err, 'Không thể hủy phiếu kiểm kê'));
    } finally {
      setActionBusy(false);
    }
  };

  const selectedCount = auditRows.filter((r) => r.selected).length;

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
              id="audit-shelf-zone"
              name="shelfZone"
              type="text"
              aria-label="Lọc khu vực kệ để kiểm kê"
              value={shelfZone}
              onChange={(e) => setShelfZone(e.target.value)}
              placeholder="Khu kệ (VD: A1, B; trống = Toàn kho)"
              style={{ width: 320 }}
            />
            <button type="submit" className="btn btn-outline">
              <Filter size={15} aria-hidden="true" />
              Nạp danh sách kệ
            </button>
          </form>
        </div>

        <form onSubmit={handleSubmitAudit}>
          {totalZoneBooks > auditRows.length && (
            <div className="alert alert-info" role="status">
              Đang hiển thị <strong>{auditRows.length}</strong> / <strong>{totalZoneBooks}</strong> đầu sách
              {appliedShelfZone ? ` trong khu vực kệ ${appliedShelfZone.toUpperCase()}` : ''} — hãy lọc theo khu vực kệ cụ thể để kiểm kê đầy đủ.
            </div>
          )}
          <div tabIndex={0} role="region" aria-label="Bảng nhập số liệu kiểm kê thực tế" className="table-wrapper">
            <table className="data-table data-table-compact">
              <thead>
                <tr>
                  <th scope="col" className="text-center nowrap">Chọn</th>
                  <th scope="col" className="text-center nowrap">Kệ</th>
                  <th scope="col">Tên sách</th>
                  <th scope="col" className="text-right nowrap">Tồn hệ thống</th>
                  <th scope="col" className="text-center" style={{ width: 130 }}>Đếm thực tế</th>
                  <th scope="col" className="text-center nowrap">Độ lệch</th>
                  <th scope="col" style={{ width: 240 }}>Lý do chênh lệch</th>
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
                    const parsed = parseActualQuantity(row.actualQuantity);
                    const variance = parsed.valid ? parsed.value - row.book.stockQuantity : null;
                    const invalidSelected = row.selected && !parsed.valid;
                    return (
                      <tr key={row.book.id}>
                        <td className="text-center">
                          <input
                            id={`audit-select-${row.book.id}`}
                            name={`auditSelect_${row.book.id}`}
                            type="checkbox"
                            aria-label={`Chọn kiểm kê ${row.book.title}`}
                            checked={row.selected}
                            onChange={(e) => updateRow(row.book.id, { selected: e.target.checked })}
                            style={{ width: 18, height: 18 }}
                          />
                        </td>
                        <td className="mono text-center nowrap">
                          <span className="badge badge-neutral">{row.book.shelfLocation}</span>
                        </td>
                        <td style={{ fontWeight: 600 }}>{row.book.title}</td>
                        <td className="text-right nowrap">
                          <strong>{row.book.stockQuantity}</strong>
                        </td>
                        <td>
                          <input
                            id={`audit-actual-${row.book.id}`}
                            name={`actualQty_${row.book.id}`}
                            type="number"
                            min="0"
                            step="1"
                            className="text-center"
                            aria-label={`Số lượng thực tế của ${row.book.title}`}
                            aria-invalid={invalidSelected ? 'true' : undefined}
                            value={row.actualQuantity}
                            onChange={(e) =>
                              updateRow(row.book.id, {
                                actualQuantity: e.target.value,
                                selected: true,
                              })
                            }
                          />
                        </td>
                        <td className="text-center nowrap">
                          {variance === null ? (
                            <span className="badge badge-danger">Chưa nhập</span>
                          ) : (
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
                          )}
                        </td>
                        <td>
                          <input
                            id={`audit-reason-${row.book.id}`}
                            name={`varianceReason_${row.book.id}`}
                            type="text"
                            list="variance-reason-list"
                            aria-label={`Lý do chênh lệch của ${row.book.title}`}
                            value={row.varianceReason}
                            placeholder={variance !== null && variance !== 0 ? 'Bắt buộc nhập lý do...' : 'Tùy chọn'}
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
                name="auditNote"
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
              <div key={tx.id} className="pending-audit-item">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong className="mono">{tx.code}</strong>
                    <StatusBadge status={tx.status} />
                    <span className="muted">• {tx.auditScope || 'Toàn kho'}</span>
                    <span className="muted">• {tx.totalItems} đầu sách</span>
                  </div>
                  <div className="muted" style={{ fontSize: '0.84rem', marginTop: '0.2rem' }}>
                    Người lập: <strong>{tx.createdByName || '—'}</strong> • {formatDateTime(tx.createdAt)}
                    {tx.note ? ` • ${tx.note}` : ''}
                  </div>
                </div>
                <div className="btn-group">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => openDetail(tx.id)}
                  >
                    <Eye size={14} aria-hidden="true" />
                    Chi tiết
                  </button>
                  <a
                    href={`${MVC_BASE_URL}/admin/transactions/${tx.id}/print`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline btn-sm"
                  >
                    <Printer size={14} aria-hidden="true" />
                    In
                  </a>
                  {isManagerOrAdmin && (
                    <>
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        disabled={actionBusy}
                        onClick={() => handleApproveAudit(tx)}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        Duyệt điều chỉnh
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={actionBusy}
                        onClick={() => openCancelAuditModal(tx)}
                      >
                        <XCircle size={14} aria-hidden="true" />
                        Hủy
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="audit-history-title">
        <h2 id="audit-history-title" style={{ marginTop: 0, marginBottom: '0.85rem', fontSize: '1.05rem' }}>
          2. Lịch sử phiên kiểm kê ({historyPage.totalElements})
        </h2>
        <div tabIndex={0} role="region" aria-labelledby="audit-history-title" className="table-wrapper">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th scope="col">Mã biên bản</th>
                <th scope="col">Phạm vi</th>
                <th scope="col" className="text-center nowrap">Trạng thái</th>
                <th scope="col">Người lập</th>
                <th scope="col">Người duyệt</th>
                <th scope="col" className="text-center nowrap">Số mã</th>
                <th scope="col">Ghi chú</th>
                <th scope="col" className="text-right nowrap">Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {loadingHistory ? (
                <tr>
                  <td colSpan={8} className="text-center muted">
                    Đang tải lịch sử kiểm kê...
                  </td>
                </tr>
              ) : historyPage.content.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center muted">
                    Chưa có lịch sử phiên kiểm kê nào.
                  </td>
                </tr>
              ) : (
                historyPage.content.map((tx) => (
                  <tr key={tx.id}>
                    <td className="mono nowrap">
                      <button
                        type="button"
                        className="btn-link-code mono"
                        title="Xem chi tiết & in biên bản"
                        onClick={() => openDetail(tx.id)}
                      >
                        {tx.code}
                      </button>
                    </td>
                    <td className="nowrap">{tx.auditScope || 'Toàn kho'}</td>
                    <td className="text-center nowrap">
                      <StatusBadge status={tx.status} />
                    </td>
                    <td className="nowrap">{tx.createdByName || '—'}</td>
                    <td className="nowrap">{tx.approvedByName || '—'}</td>
                    <td className="text-center nowrap">{tx.totalItems}</td>
                    <td className="muted">{tx.note || '—'}</td>
                    <td className="muted text-right nowrap" style={{ fontSize: '0.8rem' }}>
                      {formatDateTime(tx.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={historyPage.page}
          totalPages={historyPage.totalPages}
          totalElements={historyPage.totalElements}
          onPageChange={setHistoryPageNum}
        />
      </section>

      {/* Audit Detail Modal */}
      <ModalDialog
        open={Boolean(detailTx)}
        onClose={() => {
          detailReqIdRef.current += 1;
          setDetailTx(null);
          setDetailError('');
        }}
        title={detailTx ? `Chi tiết biên bản kiểm kê ${detailTx.code}` : 'Chi tiết kiểm kê'}
        size="lg"
      >
        {detailTx && (
          <div>
            {detailError && (
              <div className="alert alert-error" role="alert">
                {detailError}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
              <TypeBadge type={detailTx.type} />
              <StatusBadge status={detailTx.status} />
              <span className="badge badge-neutral">Phạm vi: {detailTx.auditScope || 'Toàn kho'}</span>
            </div>

            <p className="muted" style={{ marginTop: 0 }}>
              Người lập: <strong>{detailTx.createdByName}</strong> ({formatDateTime(detailTx.createdAt)})
              {detailTx.approvedByName && (
                <>
                  {' • '}
                  {detailTx.status === 'CANCELLED' ? 'Người hủy' : 'Người duyệt'}:{' '}
                  <strong>{detailTx.approvedByName}</strong> ({formatDateTime(detailTx.completedAt)})
                </>
              )}
            </p>
            {detailTx.status === 'CANCELLED' && detailTx.rejectionReason && (
              <div className="rejection-box" role="status">
                <div className="rejection-box-title">
                  <XCircle size={15} aria-hidden="true" />
                  Lý do từ chối / hủy phiếu
                </div>
                <div className="rejection-box-body">{detailTx.rejectionReason}</div>
              </div>
            )}
            {detailTx.note && <p style={{ marginTop: 0 }}>Ghi chú: {detailTx.note}</p>}

            <div tabIndex={0} role="region" aria-label="Chi tiết đầu sách kiểm kê" className="table-wrapper">
              <table className="data-table data-table-compact">
                <thead>
                  <tr>
                    <th scope="col">Tên sách</th>
                    <th scope="col" className="text-center nowrap">Kệ</th>
                    <th scope="col" className="text-right">Hệ thống</th>
                    <th scope="col" className="text-right">Thực tế</th>
                    <th scope="col" className="text-center nowrap">Độ lệch</th>
                    <th scope="col" className="text-right">Giá trị lệch</th>
                    <th scope="col">Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  {detailTx.items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 600 }}>{item.bookTitle}</td>
                      <td className="mono text-center nowrap">{item.shelfLocation}</td>
                      <td className="text-right nowrap">{item.systemQuantity ?? '—'}</td>
                      <td className="text-right nowrap">
                        <strong>{item.actualQuantity ?? '—'}</strong>
                      </td>
                      <td className="text-center nowrap">
                        <span
                          className={`badge ${
                            item.quantity === 0
                              ? 'badge-neutral'
                              : item.quantity > 0
                              ? 'badge-success'
                              : 'badge-danger'
                          }`}
                        >
                          {item.quantity > 0 ? `+${item.quantity}` : item.quantity}
                        </span>
                      </td>
                      <td className="text-right nowrap">{formatCurrency(item.lineTotal)}</td>
                      <td className="muted">{item.varianceReason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="modal-footer">
              <a
                href={`${MVC_BASE_URL}/admin/transactions/${detailTx.id}/print`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline"
              >
                <Printer size={16} aria-hidden="true" />
                Mở bản in (MVC)
              </a>
              {isManagerOrAdmin && detailTx.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={actionBusy}
                    onClick={() => openCancelAuditModal(detailTx)}
                  >
                    Hủy phiếu
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={actionBusy}
                    onClick={() => handleApproveAudit(detailTx)}
                  >
                    Phê duyệt &amp; Điều chỉnh tồn
                  </button>
                </>
              )}
              <button type="button" className="btn btn-primary" onClick={() => setDetailTx(null)}>
                Đóng
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <RejectTransactionModal
        open={Boolean(rejectTarget)}
        transaction={rejectTarget}
        busy={actionBusy}
        error={rejectError}
        onClose={() => {
          setRejectTarget(null);
          setRejectError('');
        }}
        onConfirm={handleConfirmCancelAudit}
      />
    </div>
  );
}
