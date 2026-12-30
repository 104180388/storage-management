import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, Plus, Printer, Trash2, XCircle } from 'lucide-react';
import { booksApi, suppliersApi, transactionsApi } from '../../api/endpoints';
import { extractErrorMessage, MVC_BASE_URL } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';
import Pagination from '../../components/Pagination';
import { StatusBadge, TypeBadge } from '../../components/LowStockBadge';
import { formatCurrency, formatDateTime, OUTBOUND_REASON_LABELS } from '../../utils/format';

/**
 * Dedicated transaction management page scoped to either INBOUND or OUTBOUND.
 */
export default function TransactionsPage({ mode = 'INBOUND' }) {
  const isInbound = mode === 'INBOUND';
  const { isManagerOrAdmin } = useAuth();

  const [txPage, setTxPage] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [books, setBooks] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(0);

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [outboundReason, setOutboundReason] = useState('RETAIL_COUNTER');
  const [note, setNote] = useState('');
  const [items, setItems] = useState([{ bookId: '', quantity: 1, unitCost: 0 }]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Detail Modal
  const [detailTx, setDetailTx] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const loadTransactions = async (targetPage = page) => {
    setLoading(true);
    setError('');
    try {
      const data = await transactionsApi.list({
        type: mode,
        status: statusFilter || undefined,
        keyword: keyword.trim() || undefined,
        page: targetPage,
        size: 10,
      });
      setTxPage(data);
    } catch (err) {
      setError(extractErrorMessage(err, `Không thể tải danh sách phiếu ${isInbound ? 'nhập' : 'xuất'} kho`));
    } finally {
      setLoading(false);
    }
  };

  // Reset pagination & transient messages when switching between /inbound and /outbound
  useEffect(() => {
    setStatusFilter('');
    setKeyword('');
    setPage(0);
    setFeedback('');
    setError('');
    setDetailTx(null);
    setCreateOpen(false);
  }, [mode]);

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
  }, [mode, page, statusFilter]);

  const openCreateModal = () => {
    setSupplierId(isInbound && suppliers[0] ? String(suppliers[0].id) : '');
    setOutboundReason('RETAIL_COUNTER');
    setNote('');
    const firstBook = books[0];
    setItems([
      {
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
    setItems((prev) => [...prev, { bookId: '', quantity: 1, unitCost: 0 }]);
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
      setCreateOpen(false);
      setPage(0);
      loadTransactions(0);
    } catch (err) {
      setFormError(extractErrorMessage(err, `Không thể tạo phiếu ${isInbound ? 'nhập' : 'xuất'} kho`));
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (id) => {
    setError('');
    setDetailError('');
    try {
      const detail = await transactionsApi.detail(id);
      setDetailTx(detail);
    } catch (err) {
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
      loadTransactions(page);
      booksApi.list({ page: 0, size: 100, sortBy: 'title', sortDir: 'asc' }).then((r) => setBooks(r.content || []));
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

  const handleCancel = async (tx) => {
    if (!window.confirm(`Xác nhận hủy phiếu ${tx.code}?`)) return;
    setActionBusy(true);
    setError('');
    setDetailError('');
    try {
      const updated = await transactionsApi.cancel(tx.id);
      setFeedback(`Đã hủy phiếu ${updated.code}.`);
      if (detailTx?.id === tx.id) setDetailTx(updated);
      loadTransactions(page);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Hủy phiếu thất bại');
      if (detailTx?.id === tx.id) {
        setDetailError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const colCount = isInbound ? 10 : 11;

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
              setPage(0);
              loadTransactions(0);
            }}
          >
            <div className="field" style={{ flex: '2 1 260px', marginBottom: 0 }}>
              <label htmlFor="tx-kw">Mã phiếu / Ghi chú</label>
              <input
                id="tx-kw"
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
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(0);
                }}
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
                onClick={() => {
                  setStatusFilter(chip.value);
                  setPage(0);
                }}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div tabIndex={0} role="region" aria-labelledby="tx-table-title" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Mã phiếu</th>
                <th scope="col">Trạng thái</th>
                {isInbound ? (
                  <th scope="col">Nhà cung cấp</th>
                ) : (
                  <>
                    <th scope="col">Lý do xuất</th>
                    <th scope="col">NCC nhận trả</th>
                  </>
                )}
                <th scope="col">Người lập</th>
                <th scope="col">Người duyệt</th>
                <th scope="col" className="text-right">Số mã</th>
                <th scope="col" className="text-right">Số lượng</th>
                <th scope="col" className="text-right">Tổng giá trị</th>
                <th scope="col">Ngày tạo</th>
                <th scope="col" className="text-right">Thao tác</th>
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
                    <td className="nowrap">
                      <StatusBadge status={tx.status} />
                    </td>
                    {isInbound ? (
                      <td>{tx.supplierName || <span className="muted">—</span>}</td>
                    ) : (
                      <>
                        <td className="nowrap">
                          {tx.outboundReason
                            ? OUTBOUND_REASON_LABELS[tx.outboundReason] || tx.outboundReason
                            : '—'}
                        </td>
                        <td>{tx.supplierName || <span className="muted">—</span>}</td>
                      </>
                    )}
                    <td className="nowrap">{tx.createdByName || <span className="muted">—</span>}</td>
                    <td className="nowrap">{tx.approvedByName || <span className="muted">—</span>}</td>
                    <td className="text-right nowrap">{tx.totalItems}</td>
                    <td className="text-right nowrap">
                      <strong>{tx.totalQuantity}</strong> cuốn
                    </td>
                    <td className="text-right nowrap">{formatCurrency(tx.totalAmount)}</td>
                    <td className="muted nowrap" style={{ fontSize: '0.82rem' }}>
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="text-right nowrap">
                      <div className="btn-group-nowrap">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          title="Xem chi tiết phiếu"
                          onClick={() => openDetail(tx.id)}
                        >
                          <Eye size={14} aria-hidden="true" />
                          Chi tiết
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
                              onClick={() => handleCancel(tx)}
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
              <div key={idx} className="tx-item-card">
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
                      step="1"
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
            {detailTx.note && <p style={{ marginTop: 0 }}>Ghi chú: {detailTx.note}</p>}

            <div tabIndex={0} role="region" aria-label="Chi tiết đầu sách trong phiếu" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Tên sách</th>
                    <th scope="col">Kệ</th>
                    <th scope="col" className="text-right">Số lượng</th>
                    <th scope="col" className="text-right">Đơn giá</th>
                    <th scope="col" className="text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {detailTx.items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 600 }}>{item.bookTitle}</td>
                      <td className="mono nowrap">{item.shelfLocation}</td>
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
                    onClick={() => handleCancel(detailTx)}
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
    </div>
  );
}
