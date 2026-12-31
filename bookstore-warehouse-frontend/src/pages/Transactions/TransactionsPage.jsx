import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, Plus, Printer, Trash2, XCircle } from 'lucide-react';
import { booksApi, suppliersApi, transactionsApi } from '../../api/endpoints';
import { extractErrorMessage, MVC_BASE_URL } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';
import RejectTransactionModal from '../../components/RejectTransactionModal';
import Pagination from '../../components/Pagination';
import { StatusBadge, TypeBadge } from '../../components/LowStockBadge';
import { formatCurrency, formatDateTime, OUTBOUND_REASON_LABELS } from '../../utils/format';

/**
 * Dedicated transaction management page scoped to either INBOUND or OUTBOUND.
 */
export default function TransactionsPage({ mode = 'INBOUND' }) {
  const isInbound = mode === 'INBOUND';
  const { isManagerOrAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rowKeyCounter = useRef(1);
  const txReqIdRef = useRef(0);
  const detailReqIdRef = useRef(0);

  const [txPage, setTxPage] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [books, setBooks] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const initialStatus = searchParams.get('status') || '';
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(0);

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [outboundReason, setOutboundReason] = useState('RETAIL_COUNTER');
  const [note, setNote] = useState('');
  const [items, setItems] = useState([{ _key: 'row-0', bookId: '', quantity: 1, unitCost: 0 }]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Detail & Reject Modals
  const [detailTx, setDetailTx] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectError, setRejectError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const refreshBooks = () =>
    booksApi
      .list({ page: 0, size: 100, sortBy: 'title', sortDir: 'asc' })
      .then((booksRes) => setBooks(booksRes.content || []))
      .catch(() => {});

  const loadTransactions = async (targetPage = page, overrides = {}) => {
    const reqId = ++txReqIdRef.current;
    setLoading(true);
    setError('');
    try {
      const kw = overrides.keyword !== undefined ? overrides.keyword : appliedKeyword;
      const st = overrides.status !== undefined ? overrides.status : statusFilter;
      const data = await transactionsApi.list({
        type: mode,
        status: st || undefined,
        keyword: kw.trim() || undefined,
        page: targetPage,
        size: 10,
      });
      if (reqId !== txReqIdRef.current) return;
      setTxPage(data);
    } catch (err) {
      if (reqId !== txReqIdRef.current) return;
      setError(extractErrorMessage(err, `Không thể tải danh sách phiếu ${isInbound ? 'nhập' : 'xuất'} kho`));
    } finally {
      if (reqId === txReqIdRef.current) setLoading(false);
    }
  };

  // Reset pagination & transient messages when switching between /inbound and /outbound
  useEffect(() => {
    detailReqIdRef.current += 1;
    const paramStatus = searchParams.get('status') || '';
    setStatusFilter(paramStatus);
    setKeyword('');
    setAppliedKeyword('');
    setPage(0);
    setFeedback('');
    setError('');
    setDetailTx(null);
    setCreateOpen(false);
  }, [mode]);

  useEffect(() => {
    const paramStatus = searchParams.get('status') || '';
    if (paramStatus !== statusFilter) {
      setStatusFilter(paramStatus);
      setPage(0);
    }
  }, [searchParams]);

  useEffect(() => {
    Promise.all([
      booksApi.list({ page: 0, size: 100, sortBy: 'title', sortDir: 'asc' }),
      suppliersApi.list(),
    ])
      .then(([booksRes, supRes]) => {
        setBooks(booksRes.content || []);
        setSuppliers(supRes || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadTransactions(page);
    return () => {
      txReqIdRef.current += 1;
    };
  }, [mode, page, statusFilter, appliedKeyword]);

  const applyStatusFilter = (nextStatus) => {
    setStatusFilter(nextStatus);
    setPage(0);
    const next = {};
    if (nextStatus) next.status = nextStatus;
    setSearchParams(next, { replace: true });
  };

  const openCreateModal = () => {
    refreshBooks();
    setSupplierId(isInbound && suppliers[0] ? String(suppliers[0].id) : '');
    setOutboundReason('RETAIL_COUNTER');
    setNote('');
    const firstBook = books[0];
    rowKeyCounter.current += 1;
    setItems([
      {
        _key: `row-${rowKeyCounter.current}`,
        bookId: firstBook ? String(firstBook.id) : '',
        quantity: 1,
        unitCost: firstBook ? Number(firstBook.unitPrice) : 0,
      },
    ]);
    setFormError('');
    setCreateOpen(true);
  };

  const handleBookSelect = (idx, nextBookId) => {
    const found = books.find((b) => String(b.id) === String(nextBookId));
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              bookId: nextBookId,
              unitCost: found ? Number(found.unitPrice) : row.unitCost,
            }
          : row
      )
    );
  };

  const addItemRow = () => {
    rowKeyCounter.current += 1;
    setItems((prev) => [...prev, { _key: `row-${rowKeyCounter.current}`, bookId: '', quantity: 1, unitCost: 0 }]);
  };

  const removeItemRow = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const validItems = items.filter((i) => i.bookId);
    if (validItems.length === 0) {
      setFormError('Vui lòng chọn ít nhất một đầu sách.');
      return;
    }

    const bookIds = validItems.map((i) => i.bookId);
    if (new Set(bookIds).size !== bookIds.length) {
      setFormError('Không được chọn trùng cùng một đầu sách trên nhiều dòng. Hãy gộp số lượng.');
      return;
    }

    if (isInbound && !supplierId) {
      setFormError('Phiếu nhập kho bắt buộc phải chọn Nhà cung cấp.');
      return;
    }

    if (!isInbound) {
      for (const row of validItems) {
        const book = books.find((b) => String(b.id) === String(row.bookId));
        if (book && Number(row.quantity) > book.stockQuantity) {
          setFormError(
            `Sách "${book.title}" chỉ còn tồn ${book.stockQuantity} cuốn, không đủ cho số lượng xuất ${row.quantity}.`
          );
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        type: mode,
        supplierId: supplierId ? Number(supplierId) : null,
        outboundReason: !isInbound ? outboundReason : null,
        note: note.trim() || null,
        items: validItems.map((i) => ({
          bookId: Number(i.bookId),
          quantity: Number(i.quantity),
          unitCost: Number(i.unitCost || 0),
        })),
      };
      const created = await transactionsApi.create(payload);
      setFeedback(`Đã tạo phiếu ${isInbound ? 'nhập' : 'xuất'} kho ${created.code} ở trạng thái PENDING (chờ duyệt).`);
      window.dispatchEvent(new Event('bwms:pending-changed'));
      setCreateOpen(false);
      if (page === 0) {
        loadTransactions(0);
      } else {
        setPage(0);
      }
    } catch (err) {
      setFormError(extractErrorMessage(err, `Không thể tạo phiếu ${isInbound ? 'nhập' : 'xuất'} kho`));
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
      setError(extractErrorMessage(err, 'Không thể tải chi tiết phiếu'));
    }
  };

  const handleApprove = async (tx) => {
    const actionDesc = isInbound
      ? 'cộng tồn kho theo số lượng nhập'
      : 'khóa dòng tồn kho (PESSIMISTIC_WRITE) và trừ kho';
    if (!window.confirm(`Phê duyệt phiếu ${tx.code}? Hệ thống sẽ ${actionDesc} ngay lập tức.`)) {
      return;
    }
    setActionBusy(true);
    setError('');
    setDetailError('');
    try {
      const updated = await transactionsApi.approve(tx.id);
      setFeedback(`Đã phê duyệt phiếu ${updated.code} và ghi nhận vào sổ lịch sử tồn kho.`);
      if (detailTx?.id === tx.id) setDetailTx(updated);
      window.dispatchEvent(new Event('bwms:pending-changed'));
      window.dispatchEvent(new Event('bwms:inventory-changed'));
      if (statusFilter && txPage.content.length <= 1 && page > 0) {
        setPage(page - 1);
      } else {
        loadTransactions(page);
      }
      refreshBooks();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Phê duyệt phiếu thất bại');
      if (detailTx?.id === tx.id) {
        setDetailError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const openCancelModal = (tx) => {
    setRejectError('');
    setRejectTarget(tx);
  };

  const handleConfirmCancel = async (reason) => {
    if (!rejectTarget) return;
    setActionBusy(true);
    setRejectError('');
    setError('');
    setDetailError('');
    try {
      const updated = await transactionsApi.cancel(rejectTarget.id, reason);
      setFeedback(`Đã hủy / từ chối phiếu ${updated.code} kèm lý do: "${updated.rejectionReason || reason}".`);
      window.dispatchEvent(new Event('bwms:pending-changed'));
      if (detailTx?.id === rejectTarget.id) setDetailTx(updated);
      setRejectTarget(null);
      if (statusFilter && txPage.content.length <= 1 && page > 0) {
        setPage(page - 1);
      } else {
        loadTransactions(page);
      }
    } catch (err) {
      setRejectError(extractErrorMessage(err, 'Hủy phiếu thất bại'));
    } finally {
      setActionBusy(false);
    }
  };

  const colCount = 8;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{isInbound ? 'Quản lý Nhập kho (Stock-In)' : 'Quản lý Xuất kho (Stock-Out)'}</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            {isInbound
              ? 'Lập phiếu nhập hàng từ Nhà cung cấp (PENDING) → Quản lý kiểm đếm thực tế và duyệt cộng tồn kho (COMPLETED).'
              : 'Lập phiếu xuất hàng ra quầy bán lẻ, đơn sỉ, đơn online hoặc trả hàng lỗi về NCC — kiểm soát tồn khả dụng chống âm kho.'}
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={16} aria-hidden="true" />
          {isInbound ? 'Tạo phiếu Nhập kho' : 'Tạo phiếu Xuất kho'}
        </button>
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
        <search>
          <form
            className="filter-bar"
            onSubmit={(e) => {
              e.preventDefault();
              if (keyword === appliedKeyword && page === 0) {
                loadTransactions(0, { keyword });
              } else {
                setAppliedKeyword(keyword);
                setPage(0);
              }
            }}
          >
            <div className="field" style={{ flex: '2 1 260px', marginBottom: 0 }}>
              <label htmlFor="tx-kw">Mã phiếu / Ghi chú</label>
              <input
                id="tx-kw"
                name="keyword"
                type="search"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={isInbound ? 'VD: IN-2026...' : 'VD: OUT-2026...'}
              />
            </div>

            <div className="field" style={{ flex: '1 1 200px', marginBottom: 0 }}>
              <label htmlFor="tx-status-filter">Trạng thái phiếu</label>
              <select
                id="tx-status-filter"
                name="status"
                value={statusFilter}
                onChange={(e) => applyStatusFilter(e.target.value)}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="PENDING">Chờ duyệt (PENDING)</option>
                <option value="COMPLETED">Hoàn tất (COMPLETED)</option>
                <option value="CANCELLED">Đã hủy (CANCELLED)</option>
              </select>
            </div>

            <button type="submit" className="btn btn-primary">
              Lọc phiếu
            </button>
          </form>
        </search>
      </section>

      <section className="card" aria-labelledby="tx-table-title">
        <div className="card-header">
          <h2 id="tx-table-title">
            {isInbound ? 'Danh sách phiếu Nhập kho' : 'Danh sách phiếu Xuất kho'} ({txPage.totalElements})
          </h2>
          <div className="chip-row" style={{ marginBottom: 0 }} role="group" aria-label="Lọc nhanh trạng thái phiếu">
            {[
              { value: '', label: 'Tất cả' },
              { value: 'PENDING', label: 'Chờ duyệt' },
              { value: 'COMPLETED', label: 'Hoàn tất' },
              { value: 'CANCELLED', label: 'Đã hủy' },
            ].map((chip) => (
              <button
                key={chip.value || 'ALL'}
                type="button"
                className={`filter-chip ${statusFilter === chip.value ? 'active' : ''}`}
                onClick={() => applyStatusFilter(chip.value)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div tabIndex={0} role="region" aria-labelledby="tx-table-title" className="table-wrapper">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th scope="col">Mã phiếu</th>
                <th scope="col" className="text-center nowrap">Trạng thái</th>
                <th scope="col">{isInbound ? 'Nhà cung cấp' : 'Lý do / NCC'}</th>
                <th scope="col">Nhân sự</th>
                <th scope="col" className="text-right nowrap">Số lượng</th>
                <th scope="col" className="text-right nowrap">Tổng giá trị</th>
                <th scope="col" className="text-center nowrap">Ngày tạo</th>
                <th scope="col" className="nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={colCount} className="text-center muted">
                    Đang tải danh sách phiếu...
                  </td>
                </tr>
              ) : txPage.content.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="text-center muted">
                    Chưa có phiếu {isInbound ? 'nhập' : 'xuất'} kho nào phù hợp.
                  </td>
                </tr>
              ) : (
                txPage.content.map((tx) => (
                  <tr key={tx.id}>
                    <td className="mono nowrap">
                      <strong>{tx.code}</strong>
                    </td>
                    <td className="text-center nowrap">
                      <StatusBadge status={tx.status} />
                    </td>
                    {isInbound ? (
                      <td style={{ maxWidth: 210 }}>{tx.supplierName || <span className="muted">—</span>}</td>
                    ) : (
                      <td style={{ maxWidth: 190 }}>
                        <div style={{ fontWeight: 500 }}>
                          {tx.outboundReason
                            ? OUTBOUND_REASON_LABELS[tx.outboundReason] || tx.outboundReason
                            : '—'}
                        </div>
                        {tx.supplierName && (
                          <div className="muted" style={{ fontSize: '0.76rem' }}>
                            NCC: {tx.supplierName}
                          </div>
                        )}
                      </td>
                    )}
                    <td style={{ maxWidth: 165 }}>
                      <div>{tx.createdByName || <span className="muted">—</span>}</div>
                      {tx.approvedByName && (
                        <div className="muted" style={{ fontSize: '0.76rem' }}>
                          {tx.status === 'CANCELLED' ? 'Hủy: ' : 'Duyệt: '}
                          {tx.approvedByName}
                        </div>
                      )}
                    </td>
                    <td className="text-right nowrap">
                      <strong>{tx.totalQuantity}</strong> cuốn
                      <div className="muted" style={{ fontSize: '0.76rem' }}>
                        {tx.totalItems} mã
                      </div>
                    </td>
                    <td className="text-right nowrap">{formatCurrency(tx.totalAmount)}</td>
                    <td className="muted text-center nowrap" style={{ fontSize: '0.78rem' }}>
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="nowrap">
                      <div className="btn-group-nowrap">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          title="Xem chi tiết phiếu"
                          onClick={() => openDetail(tx.id)}
                        >
                          <Eye size={14} aria-hidden="true" />
                          Xem
                        </button>
                        {isManagerOrAdmin && tx.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              disabled={actionBusy}
                              onClick={() => handleApprove(tx)}
                            >
                              <CheckCircle2 size={14} aria-hidden="true" />
                              Duyệt
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={actionBusy}
                              onClick={() => openCancelModal(tx)}
                            >
                              <XCircle size={14} aria-hidden="true" />
                              Hủy
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={txPage.page}
          totalPages={txPage.totalPages}
          totalElements={txPage.totalElements}
          onPageChange={setPage}
        />
      </section>

      {/* Create Modal tailored to Inbound or Outbound */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={isInbound ? 'Lập phiếu Nhập kho mới (PENDING)' : 'Lập phiếu Xuất kho mới (PENDING)'}
        size="lg"
      >
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        <form onSubmit={handleCreateSubmit}>
          {isInbound ? (
            <div className="field">
              <label htmlFor="c-supplier">
                Nhà cung cấp <span aria-hidden="true">*</span>
              </label>
              <select
                id="c-supplier"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                required
                autoFocus
              >
                <option value="">-- Chọn nhà cung cấp --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="c-reason">
                  Lý do xuất kho <span aria-hidden="true">*</span>
                </label>
                <select
                  id="c-reason"
                  value={outboundReason}
                  onChange={(e) => {
                    setOutboundReason(e.target.value);
                    if (e.target.value !== 'RETURN_DEFECTIVE') setSupplierId('');
                  }}
                  autoFocus
                >
                  {Object.entries(OUTBOUND_REASON_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {outboundReason === 'RETURN_DEFECTIVE' && (
                <div className="field">
                  <label htmlFor="c-return-supplier">Nhà cung cấp nhận hàng trả lỗi</label>
                  <select
                    id="c-return-supplier"
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                  >
                    <option value="">-- Chọn nhà cung cấp --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="field">
            <label htmlFor="c-note">Ghi chú chứng từ</label>
            <textarea
              id="c-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isInbound
                  ? 'Ghi chú lô nhập, số hóa đơn NCC, tình trạng kiện sách...'
                  : 'Ghi chú mã đơn hàng, quầy nhận hàng hoặc lý do xuất chi tiết...'
              }
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
            <strong>{isInbound ? 'Danh sách đầu sách nhập kho' : 'Danh sách đầu sách xuất kho'}</strong>
            <button type="button" className="btn btn-outline btn-sm" onClick={addItemRow}>
              <Plus size={14} aria-hidden="true" />
              Thêm dòng sách
            </button>
          </div>

          {items.map((row, idx) => {
            const selectedBook = books.find((b) => String(b.id) === String(row.bookId));
            const overStock = !isInbound && selectedBook && Number(row.quantity) > selectedBook.stockQuantity;
            return (
              <div key={row._key} className="tx-item-card">
                <div className="tx-item-row">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor={`row-book-${idx}`}>Đầu sách</label>
                    <select
                      id={`row-book-${idx}`}
                      value={row.bookId}
                      onChange={(e) => handleBookSelect(idx, e.target.value)}
                      required
                    >
                      <option value="">-- Chọn sách --</option>
                      {books.map((b) => (
                        <option key={b.id} value={b.id}>
                          [{b.sku}] {b.title} (Tồn: {b.stockQuantity} • Kệ {b.shelfLocation})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor={`row-qty-${idx}`}>{isInbound ? 'SL nhập' : 'SL xuất'}</label>
                    <input
                      id={`row-qty-${idx}`}
                      type="number"
                      min="1"
                      max={!isInbound && selectedBook ? selectedBook.stockQuantity : undefined}
                      aria-invalid={overStock ? 'true' : undefined}
                      value={row.quantity}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                        )
                      }
                      required
                    />
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor={`row-cost-${idx}`}>{isInbound ? 'Đơn giá nhập (₫)' : 'Đơn giá vốn (₫)'}</label>
                    <input
                      id={`row-cost-${idx}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.unitCost}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, unitCost: e.target.value } : r))
                        )
                      }
                      required
                    />
                  </div>

                  <button
                    type="button"
                    className="btn btn-danger tx-item-remove"
                    disabled={items.length <= 1}
                    aria-label="Xóa dòng"
                    onClick={() => removeItemRow(idx)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                {selectedBook && (
                  <div className={`tx-item-meta ${overStock ? 'field-error' : 'field-hint'}`}>
                    {isInbound
                      ? `Tồn hiện tại: ${selectedBook.stockQuantity} cuốn • Kệ ${selectedBook.shelfLocation}`
                      : overStock
                      ? `Vượt tồn khả dụng (chỉ còn ${selectedBook.stockQuantity} cuốn)!`
                      : `Tồn khả dụng: ${selectedBook.stockQuantity} cuốn • Kệ ${selectedBook.shelfLocation}`}
                  </div>
                )}
              </div>
            );
          })}

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setCreateOpen(false)}>
              Đóng
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? 'Đang tạo phiếu...'
                : isInbound
                ? 'Tạo phiếu Nhập kho (PENDING)'
                : 'Tạo phiếu Xuất kho (PENDING)'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Transaction Detail Modal */}
      <ModalDialog
        open={Boolean(detailTx)}
        onClose={() => {
          detailReqIdRef.current += 1;
          setDetailTx(null);
          setDetailError('');
        }}
        title={detailTx ? `Chi tiết phiếu ${detailTx.code}` : 'Chi tiết phiếu'}
        size="lg"
      >
        {detailTx && (
          <div>
            {detailError && (
              <div className="alert alert-error" role="alert">
                {detailError}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1rem' }}>
              <TypeBadge type={detailTx.type} />
              <StatusBadge status={detailTx.status} />
              {detailTx.supplierName && <span className="badge badge-neutral">NCC: {detailTx.supplierName}</span>}
              {detailTx.outboundReason && (
                <span className="badge badge-neutral">
                  {OUTBOUND_REASON_LABELS[detailTx.outboundReason] || detailTx.outboundReason}
                </span>
              )}
            </div>

            <p className="muted" style={{ marginTop: 0 }}>
              Người lập: <strong>{detailTx.createdByName}</strong> ({formatDateTime(detailTx.createdAt)})
              {detailTx.approvedByName && (
                <>
                  {' • '}Người duyệt/xử lý: <strong>{detailTx.approvedByName}</strong> (
                  {formatDateTime(detailTx.completedAt)})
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

            <div tabIndex={0} role="region" aria-label="Chi tiết đầu sách trong phiếu" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Tên sách</th>
                    <th scope="col" className="text-center nowrap">Kệ</th>
                    <th scope="col" className="text-right">Số lượng</th>
                    <th scope="col" className="text-right">Đơn giá</th>
                    <th scope="col" className="text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {detailTx.items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 600 }}>{item.bookTitle}</td>
                      <td className="mono text-center nowrap">{item.shelfLocation}</td>
                      <td className="text-right nowrap">
                        <strong>{item.quantity}</strong>
                      </td>
                      <td className="text-right nowrap">{formatCurrency(item.unitCost)}</td>
                      <td className="text-right nowrap">{formatCurrency(item.lineTotal)}</td>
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
                    onClick={() => openCancelModal(detailTx)}
                  >
                    Hủy phiếu
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={actionBusy}
                    onClick={() => handleApprove(detailTx)}
                  >
                    Phê duyệt &amp; Cập nhật kho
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
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
}
