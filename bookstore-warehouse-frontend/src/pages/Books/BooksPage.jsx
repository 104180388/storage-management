import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit2, History, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { booksApi, categoriesApi } from '../../api/endpoints';
import { extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';
import Pagination from '../../components/Pagination';
import { LowStockBadge, TypeBadge } from '../../components/LowStockBadge';
import { formatCurrency, formatDateTime, isValidIsbn13 } from '../../utils/format';

const EMPTY_BOOK = {
  isbn13: '',
  sku: '',
  title: '',
  author: '',
  categoryId: '',
  shelfLocation: '',
  stockQuantity: 0,
  minStockLevel: 10,
  unitPrice: 50000,
};

export default function BooksPage() {
  const { isAdmin, isManagerOrAdmin } = useAuth();
  const [searchParams] = useSearchParams();

  const [booksPage, setBooksPage] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const [keyword, setKeyword] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [shelfZone, setShelfZone] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('lowStockOnly') === 'true');
  const [page, setPage] = useState(0);

  // Create/Edit Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [formData, setFormData] = useState(EMPTY_BOOK);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick Shelf Location Modal
  const [locModalBook, setLocModalBook] = useState(null);
  const [newLocation, setNewLocation] = useState('');

  // Stock Card Modal (Thẻ kho)
  const [stockCardBook, setStockCardBook] = useState(null);
  const [stockCardLogs, setStockCardLogs] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [logsLoading, setLogsLoading] = useState(false);

  const loadBooks = async (targetPage = page) => {
    setLoading(true);
    setError('');
    try {
      const data = await booksApi.list({
        keyword: keyword.trim() || undefined,
        categoryId: categoryId || undefined,
        shelfZone: shelfZone.trim() || undefined,
        lowStockOnly,
        page: targetPage,
        size: 10,
      });
      setBooksPage(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể tải danh sách sách'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    categoriesApi.list().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    loadBooks(page);
  }, [page, lowStockOnly, categoryId]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(0);
    loadBooks(0);
  };

  const openCreateModal = () => {
    setEditingBook(null);
    setFormData({
      ...EMPTY_BOOK,
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
    });
    setFormError('');
    setFormModalOpen(true);
  };

  const openEditModal = (book) => {
    setEditingBook(book);
    setFormData({
      isbn13: book.isbn13,
      sku: book.sku,
      title: book.title,
      author: book.author,
      categoryId: String(book.categoryId),
      shelfLocation: book.shelfLocation,
      stockQuantity: book.stockQuantity,
      minStockLevel: book.minStockLevel,
      unitPrice: book.unitPrice,
    });
    setFormError('');
    setFormModalOpen(true);
  };

  const handleSaveBook = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!isValidIsbn13(formData.isbn13)) {
      setFormError('Mã ISBN-13 không hợp lệ (phải gồm 13 chữ số bắt đầu bằng 978/979 và đúng chữ số kiểm tra).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...formData,
        isbn13: formData.isbn13.replace(/[\s-]+/g, ''),
        categoryId: Number(formData.categoryId),
        stockQuantity: Number(formData.stockQuantity),
        minStockLevel: Number(formData.minStockLevel),
        unitPrice: Number(formData.unitPrice),
      };
      if (editingBook) {
        await booksApi.update(editingBook.id, payload);
        setFeedback(`Đã cập nhật đầu sách "${payload.title}".`);
      } else {
        await booksApi.create(payload);
        setFeedback(`Đã thêm đầu sách mới "${payload.title}".`);
      }
      setFormModalOpen(false);
      loadBooks(page);
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Không thể lưu thông tin đầu sách'));
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async (book) => {
    if (!window.confirm(`Xác nhận xóa mềm đầu sách "${book.title}" (ISBN: ${book.isbn13})?`)) {
      return;
    }
    try {
      await booksApi.softDelete(book.id);
      setFeedback(`Đã xóa mềm đầu sách "${book.title}".`);
      loadBooks(page);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể xóa đầu sách'));
    }
  };

  const handleSaveLocation = async (e) => {
    e.preventDefault();
    if (!locModalBook) return;
    try {
      await booksApi.updateLocation(locModalBook.id, newLocation);
      setFeedback(`Đã cập nhật vị trí kệ cho "${locModalBook.title}" → ${newLocation.toUpperCase()}.`);
      setLocModalBook(null);
      loadBooks(page);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể cập nhật vị trí kệ'));
    }
  };

  const openStockCard = async (book, logPage = 0) => {
    setStockCardBook(book);
    setLogsLoading(true);
    try {
      const logs = await booksApi.logs(book.id, { page: logPage, size: 15 });
      setStockCardLogs(logs);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể tải thẻ kho'));
      setStockCardBook(null);
    } finally {
      setLogsLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Quản lý Danh mục Sách &amp; Vị trí Kho</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Tra cứu theo ISBN-13, SKU, tên sách, tác giả, thể loại, khu vực kệ và theo dõi thẻ kho chi tiết.
          </p>
        </div>
        {isManagerOrAdmin && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} aria-hidden="true" />
            Thêm đầu sách mới
          </button>
        )}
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
          <form className="filter-bar" onSubmit={handleSearchSubmit}>
            <div className="field" style={{ flex: '2 1 240px', marginBottom: 0 }}>
              <label htmlFor="book-search">Tìm kiếm (Tên sách, Tác giả, ISBN-13, SKU)</label>
              <input
                id="book-search"
                type="search"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Nhập từ khóa hoặc mã ISBN-13..."
                autoCorrect="off"
                spellCheck={false}
              />
            </div>

            <div className="field" style={{ flex: '1 1 180px', marginBottom: 0 }}>
              <label htmlFor="book-category-filter">Thể loại</label>
              <select
                id="book-category-filter"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">Tất cả thể loại</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ flex: '0 1 140px', marginBottom: 0 }}>
              <label htmlFor="book-zone-filter">Khu vực kệ</label>
              <input
                id="book-zone-filter"
                type="text"
                value={shelfZone}
                onChange={(e) => setShelfZone(e.target.value)}
                placeholder="VD: A1, B"
                autoCorrect="off"
                autoCapitalize="characters"
              />
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => {
                  setLowStockOnly(e.target.checked);
                  setPage(0);
                }}
              />
              <span>Chỉ sách sắp hết hàng</span>
            </label>

            <button type="submit" className="btn btn-primary">
              <Search size={16} aria-hidden="true" />
              Tìm kiếm
            </button>
          </form>
        </search>
      </section>

      <section className="card" aria-labelledby="books-table-heading">
        <h2 id="books-table-heading" style={{ marginTop: 0, marginBottom: '0.85rem', fontSize: '1.05rem' }}>
          Danh sách đầu sách ({booksPage.totalElements})
        </h2>

        <div tabIndex={0} role="region" aria-labelledby="books-table-heading" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Tên sách</th>
                <th scope="col">Tác giả</th>
                <th scope="col">Thể loại</th>
                <th scope="col">Vị trí kệ</th>
                <th scope="col" className="text-right">Tồn kho</th>
                <th scope="col" className="text-right">Ngưỡng tối thiểu</th>
                <th scope="col">Trạng thái</th>
                <th scope="col" className="text-right">Giá vốn</th>
                <th scope="col" className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center muted">
                    Đang tải danh sách sách...
                  </td>
                </tr>
              ) : booksPage.content.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center muted">
                    Không tìm thấy đầu sách phù hợp.
                  </td>
                </tr>
              ) : (
                booksPage.content.map((book) => (
                  <tr key={book.id}>
                    <td style={{ fontWeight: 600 }}>{book.title}</td>
                    <td className="nowrap">{book.author}</td>
                    <td className="nowrap">{book.categoryName}</td>
                    <td className="nowrap">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm mono"
                        title="Cập nhật nhanh vị trí kệ"
                        onClick={() => {
                          setLocModalBook(book);
                          setNewLocation(book.shelfLocation);
                        }}
                      >
                        <MapPin size={13} aria-hidden="true" />
                        {book.shelfLocation}
                      </button>
                    </td>
                    <td className="text-right nowrap">
                      <strong>{book.stockQuantity}</strong>
                    </td>
                    <td className="text-right nowrap muted">{book.minStockLevel}</td>
                    <td className="nowrap">
                      <LowStockBadge stockQuantity={book.stockQuantity} minStockLevel={book.minStockLevel} />
                    </td>
                    <td className="text-right nowrap">{formatCurrency(book.unitPrice)}</td>
                    <td className="text-right nowrap">
                      <div className="btn-group-nowrap">
                        {isManagerOrAdmin && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            title="Xem thẻ kho (Stock Card)"
                            onClick={() => openStockCard(book, 0)}
                          >
                            <History size={14} aria-hidden="true" />
                            Thẻ kho
                          </button>
                        )}
                        {isManagerOrAdmin && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            title="Sửa thông tin sách"
                            onClick={() => openEditModal(book)}
                          >
                            <Edit2 size={14} aria-hidden="true" />
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            title="Xóa mềm sách"
                            onClick={() => handleSoftDelete(book)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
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
          page={booksPage.page}
          totalPages={booksPage.totalPages}
          totalElements={booksPage.totalElements}
          onPageChange={setPage}
        />
      </section>

      {/* Create / Edit Book Dialog */}
      <ModalDialog
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingBook ? `Cập nhật sách: ${editingBook.title}` : 'Thêm đầu sách mới'}
        size="lg"
      >
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        <form onSubmit={handleSaveBook}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="f-isbn">
                Mã ISBN-13 <span aria-hidden="true">*</span>
              </label>
              <input
                id="f-isbn"
                type="text"
                inputMode="numeric"
                value={formData.isbn13}
                onChange={(e) => setFormData({ ...formData, isbn13: e.target.value })}
                placeholder="VD: 9786041000018"
                autoCorrect="off"
                spellCheck={false}
                required
                autoFocus
              />
              <span className="field-hint">13 chữ số bắt đầu bằng 978/979, chuẩn check-digit EAN-13.</span>
            </div>

            <div className="field">
              <label htmlFor="f-sku">
                Mã SKU nội bộ <span aria-hidden="true">*</span>
              </label>
              <input
                id="f-sku"
                type="text"
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                placeholder="VD: BK-VH-010"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                required
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="f-title">
              Tên đầu sách <span aria-hidden="true">*</span>
            </label>
            <input
              id="f-title"
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              required
            />
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="f-author">
                Tác giả <span aria-hidden="true">*</span>
              </label>
              <input
                id="f-author"
                type="text"
                value={formData.author}
                onChange={(e) => setFormData({ ...formData, author: e.target.value })}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="f-cat">
                Thể loại <span aria-hidden="true">*</span>
              </label>
              <select
                id="f-cat"
                value={formData.categoryId}
                onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                required
              >
                <option value="">-- Chọn thể loại --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="f-loc">
                Vị trí kệ (Shelf Location) <span aria-hidden="true">*</span>
              </label>
              <input
                id="f-loc"
                type="text"
                value={formData.shelfLocation}
                onChange={(e) => setFormData({ ...formData, shelfLocation: e.target.value })}
                placeholder="VD: A1-02"
                autoCorrect="off"
                autoCapitalize="characters"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="f-min">
                Ngưỡng cảnh báo tối thiểu <span aria-hidden="true">*</span>
              </label>
              <input
                id="f-min"
                type="number"
                min="0"
                value={formData.minStockLevel}
                onChange={(e) => setFormData({ ...formData, minStockLevel: e.target.value })}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="f-price">
                Giá vốn đơn vị (VNĐ) <span aria-hidden="true">*</span>
              </label>
              <input
                id="f-price"
                type="number"
                min="0"
                step="1000"
                value={formData.unitPrice}
                onChange={(e) => setFormData({ ...formData, unitPrice: e.target.value })}
                required
              />
            </div>

            {!editingBook && (
              <div className="field">
                <label htmlFor="f-init-stock">Tồn kho ban đầu</label>
                <input
                  id="f-init-stock"
                  type="number"
                  min="0"
                  value={formData.stockQuantity}
                  onChange={(e) => setFormData({ ...formData, stockQuantity: e.target.value })}
                />
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setFormModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : editingBook ? 'Lưu thay đổi' : 'Thêm đầu sách'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Quick Shelf Location Update Dialog */}
      <ModalDialog
        open={Boolean(locModalBook)}
        onClose={() => setLocModalBook(null)}
        title="Cập nhật nhanh vị trí kệ"
        size="sm"
      >
        {locModalBook && (
          <form onSubmit={handleSaveLocation}>
            <p style={{ marginTop: 0 }}>
              <strong>{locModalBook.title}</strong>
              <br />
              <span className="mono muted">{locModalBook.isbn13}</span>
            </p>
            <div className="field">
              <label htmlFor="quick-loc-input">Mã vị trí kệ mới (VD: A1-02)</label>
              <input
                id="quick-loc-input"
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                autoCorrect="off"
                autoCapitalize="characters"
                required
                autoFocus
              />
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline" onClick={() => setLocModalBook(null)}>
                Đóng
              </button>
              <button type="submit" className="btn btn-primary">
                Lưu vị trí
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Stock Card (Thẻ kho) Dialog */}
      <ModalDialog
        open={Boolean(stockCardBook)}
        onClose={() => setStockCardBook(null)}
        title={stockCardBook ? `Thẻ kho (Stock Card) — ${stockCardBook.title}` : 'Thẻ kho'}
        size="lg"
      >
        {stockCardBook && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
              <span className="badge badge-neutral mono">ISBN: {stockCardBook.isbn13}</span>
              <span className="badge badge-neutral mono">SKU: {stockCardBook.sku}</span>
              <span className="badge badge-info mono">Kệ: {stockCardBook.shelfLocation}</span>
              <span className="badge badge-success">Tồn hiện tại: {stockCardBook.stockQuantity} cuốn</span>
            </div>

            <div tabIndex={0} role="region" aria-label="Lịch sử biến động thẻ kho" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Thời gian</th>
                    <th scope="col">Mã phiếu</th>
                    <th scope="col">Loại</th>
                    <th scope="col" className="text-right">Biến động</th>
                    <th scope="col" className="text-right">Tồn trước</th>
                    <th scope="col" className="text-right">Tồn sau</th>
                    <th scope="col">Người thực hiện</th>
                    <th scope="col">Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {logsLoading ? (
                    <tr>
                      <td colSpan={8} className="text-center muted">
                        Đang tải thẻ kho...
                      </td>
                    </tr>
                  ) : stockCardLogs.content.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center muted">
                        Chưa ghi nhận biến động nào cho đầu sách này.
                      </td>
                    </tr>
                  ) : (
                    stockCardLogs.content.map((log) => (
                      <tr key={log.id}>
                        <td className="muted nowrap" style={{ fontSize: '0.82rem' }}>
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="mono nowrap" style={{ fontWeight: 600 }}>
                          {log.transactionCode}
                        </td>
                        <td className="nowrap">
                          <TypeBadge type={log.transactionType} />
                        </td>
                        <td className="text-right nowrap">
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
                        <td className="text-right mono nowrap">{log.quantityBefore}</td>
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
              page={stockCardLogs.page}
              totalPages={stockCardLogs.totalPages}
              totalElements={stockCardLogs.totalElements}
              onPageChange={(nextPage) => openStockCard(stockCardBook, nextPage)}
            />
          </>
        )}
      </ModalDialog>
    </div>
  );
}
