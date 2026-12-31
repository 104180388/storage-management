import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit2, History, MapPin, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { booksApi, categoriesApi } from '../../api/endpoints';
import { extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';
import Pagination from '../../components/Pagination';
import { LowStockBadge, StockLevelMeter, TypeBadge } from '../../components/LowStockBadge';
import {
  formatCurrency,
  formatDateTime,
  generateRandomIsbn13,
  generateRandomSku,
  validateIsbn13Detailed,
} from '../../utils/format';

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
  const [searchParams, setSearchParams] = useSearchParams();

  const [booksPage, setBooksPage] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const [keyword, setKeyword] = useState(searchParams.get('keyword') || '');
  const [appliedKeyword, setAppliedKeyword] = useState(searchParams.get('keyword') || '');
  const [categoryId, setCategoryId] = useState('');
  const [shelfZone, setShelfZone] = useState('');
  const [appliedShelfZone, setAppliedShelfZone] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('lowStockOnly') === 'true');
  const [page, setPage] = useState(0);

  // Create/Edit Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [formData, setFormData] = useState(EMPTY_BOOK);
  const [formError, setFormError] = useState('');
  const [isbnFeedback, setIsbnFeedback] = useState(null);
  const [saving, setSaving] = useState(false);

  // Quick Shelf Location Modal
  const [locModalBook, setLocModalBook] = useState(null);
  const [newLocation, setNewLocation] = useState('');
  const [locError, setLocError] = useState('');
  const [locSaving, setLocSaving] = useState(false);

  // Stock Card Modal (Thẻ kho)
  const [stockCardBook, setStockCardBook] = useState(null);
  const [stockCardLogs, setStockCardLogs] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [logsLoading, setLogsLoading] = useState(false);

  const prevUrlKeywordRef = useRef(searchParams.get('keyword') || '');
  const booksReqIdRef = useRef(0);
  const logsReqIdRef = useRef(0);

  const loadBooks = async (
    targetPage = page,
    overrides = {}
  ) => {
    const reqId = ++booksReqIdRef.current;
    setLoading(true);
    setError('');
    try {
      const kw = overrides.keyword !== undefined ? overrides.keyword : appliedKeyword;
      const zone = overrides.shelfZone !== undefined ? overrides.shelfZone : appliedShelfZone;
      const low = overrides.lowStockOnly !== undefined ? overrides.lowStockOnly : lowStockOnly;
      const cat = overrides.categoryId !== undefined ? overrides.categoryId : categoryId;
      const data = await booksApi.list({
        keyword: kw.trim() || undefined,
        categoryId: cat || undefined,
        shelfZone: zone.trim() || undefined,
        lowStockOnly: low,
        page: targetPage,
        size: 10,
      });
      if (reqId !== booksReqIdRef.current) return;
      setBooksPage(data);
    } catch (err) {
      if (reqId !== booksReqIdRef.current) return;
      setError(extractErrorMessage(err, 'Không thể tải danh sách sách'));
    } finally {
      if (reqId === booksReqIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    categoriesApi.list().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    const paramKw = searchParams.get('keyword') || '';
    const paramLow = searchParams.get('lowStockOnly') === 'true';
    if (paramKw !== prevUrlKeywordRef.current) {
      prevUrlKeywordRef.current = paramKw;
      setKeyword(paramKw);
      setAppliedKeyword(paramKw);
      setPage(0);
    }
    setLowStockOnly((prev) => {
      if (prev !== paramLow) {
        setPage(0);
      }
      return paramLow;
    });
  }, [searchParams]);

  useEffect(() => {
    loadBooks(page);
  }, [page, lowStockOnly, categoryId, appliedKeyword, appliedShelfZone]);

  const syncUrlParams = (nextKw, nextLow) => {
    const next = {};
    if (nextKw && nextKw.trim()) next.keyword = nextKw.trim();
    if (nextLow) next.lowStockOnly = 'true';
    setSearchParams(next, { replace: true });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = keyword.trim();
    const trimmedZone = shelfZone.trim();
    setKeyword(trimmed);
    setAppliedKeyword(trimmed);
    setAppliedShelfZone(trimmedZone);
    setPage(0);
    prevUrlKeywordRef.current = trimmed;
    syncUrlParams(trimmed, lowStockOnly);
    if (trimmed === appliedKeyword && trimmedZone === appliedShelfZone && page === 0) {
      loadBooks(0, { keyword: trimmed, shelfZone: trimmedZone });
    }
  };

  const openCreateModal = () => {
    setEditingBook(null);
    setFormData({
      ...EMPTY_BOOK,
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
    });
    setFormError('');
    setIsbnFeedback(null);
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
    setIsbnFeedback(null);
    setFormModalOpen(true);
  };

  const handleGenerateIsbn = () => {
    const generated = generateRandomIsbn13();
    setFormData((prev) => ({ ...prev, isbn13: generated }));
    setIsbnFeedback(null);
    setFormError('');
  };

  const handleGenerateSku = () => {
    const cat = categories.find((c) => String(c.id) === String(formData.categoryId));
    setFormData((prev) => ({ ...prev, sku: generateRandomSku(cat?.code) }));
  };

  const handleSaveBook = async (e) => {
    e.preventDefault();
    setFormError('');
    const isbnCheck = validateIsbn13Detailed(formData.isbn13);
    if (!isbnCheck.valid) {
      setIsbnFeedback(isbnCheck);
      setFormError(isbnCheck.message);
      return;
    }
    setIsbnFeedback(null);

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
      window.dispatchEvent(new Event('bwms:inventory-changed'));
      setFormModalOpen(false);
      loadBooks(page);
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Không thể lưu thông tin đầu sách'));
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async (book) => {
    if (!window.confirm(`Xác nhận xóa đầu sách "${book.title}" (ISBN: ${book.isbn13})?`)) {
      return;
    }
    setError('');
    try {
      await booksApi.softDelete(book.id);
      window.dispatchEvent(new Event('bwms:inventory-changed'));
      setFeedback(`Đã xóa đầu sách "${book.title}".`);
      if (booksPage.content.length <= 1 && page > 0) {
        setPage(page - 1);
      } else {
        loadBooks(page);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể xóa đầu sách'));
    }
  };

  const handleSaveLocation = async (e) => {
    e.preventDefault();
    if (!locModalBook) return;
    setLocError('');
    setLocSaving(true);
    try {
      await booksApi.updateLocation(locModalBook.id, newLocation);
      setFeedback(`Đã cập nhật vị trí kệ cho "${locModalBook.title}" → ${newLocation.toUpperCase()}.`);
      setLocModalBook(null);
      loadBooks(page);
    } catch (err) {
      setLocError(extractErrorMessage(err, 'Không thể cập nhật vị trí kệ'));
    } finally {
      setLocSaving(false);
    }
  };

  const openStockCard = async (book, logPage = 0) => {
    const reqId = ++logsReqIdRef.current;
    setStockCardBook(book);
    setLogsLoading(true);
    try {
      const logs = await booksApi.logs(book.id, { page: logPage, size: 15 });
      if (reqId !== logsReqIdRef.current) return;
      setStockCardLogs(logs);
    } catch (err) {
      if (reqId !== logsReqIdRef.current) return;
      setError(extractErrorMessage(err, 'Không thể tải thẻ kho'));
      setStockCardBook(null);
    } finally {
      if (reqId === logsReqIdRef.current) {
        setLogsLoading(false);
      }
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

            <label className="checkbox-row" htmlFor="book-low-stock-only">
              <input
                id="book-low-stock-only"
                name="lowStockOnly"
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => {
                  const nextLow = e.target.checked;
                  setLowStockOnly(nextLow);
                  setPage(0);
                  syncUrlParams(appliedKeyword, nextLow);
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
        <div className="card-header">
          <h2 id="books-table-heading">Danh sách đầu sách ({booksPage.totalElements})</h2>
          <div className="chip-row" style={{ marginBottom: 0 }} role="group" aria-label="Lọc nhanh tồn kho">
            <button
              type="button"
              className={`filter-chip ${!lowStockOnly ? 'active' : ''}`}
              onClick={() => {
                setLowStockOnly(false);
                setPage(0);
                syncUrlParams(appliedKeyword, false);
              }}
            >
              Tất cả đầu sách
            </button>
            <button
              type="button"
              className={`filter-chip ${lowStockOnly ? 'active' : ''}`}
              onClick={() => {
                setLowStockOnly(true);
                setPage(0);
                syncUrlParams(appliedKeyword, true);
              }}
            >
              Sắp hết hàng
            </button>
          </div>
        </div>

        <div tabIndex={0} role="region" aria-labelledby="books-table-heading" className="table-wrapper">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th scope="col" style={{ minWidth: 185 }}>Tên sách</th>
                <th scope="col">Tác giả</th>
                <th scope="col">Thể loại</th>
                <th scope="col" className="text-center nowrap">Kệ</th>
                <th scope="col" className="text-right nowrap">Tồn</th>
                <th scope="col" className="text-center nowrap" title="Ngưỡng tồn kho tối thiểu">Ngưỡng</th>
                <th scope="col" className="text-center nowrap">Trạng thái</th>
                <th scope="col" className="text-right nowrap">Giá vốn</th>
                {isManagerOrAdmin && <th scope="col" className="text-center nowrap">Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isManagerOrAdmin ? 9 : 8} className="text-center muted">
                    Đang tải danh sách sách...
                  </td>
                </tr>
              ) : booksPage.content.length === 0 ? (
                <tr>
                  <td colSpan={isManagerOrAdmin ? 9 : 8} className="text-center muted">
                    Không tìm thấy đầu sách phù hợp.
                  </td>
                </tr>
              ) : (
                booksPage.content.map((book) => (
                  <tr key={book.id}>
                    <td style={{ fontWeight: 600 }}>{book.title}</td>
                    <td>{book.author}</td>
                    <td>{book.categoryName}</td>
                    <td className="text-center nowrap">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm mono"
                        title="Cập nhật nhanh vị trí kệ"
                        onClick={() => {
                          setLocError('');
                          setLocModalBook(book);
                          setNewLocation(book.shelfLocation);
                        }}
                      >
                        <MapPin size={13} aria-hidden="true" />
                        {book.shelfLocation}
                      </button>
                    </td>
                    <td className="text-right nowrap">
                      <div className="stock-cell">
                        <StockLevelMeter stockQuantity={book.stockQuantity} minStockLevel={book.minStockLevel} />
                        <strong>{book.stockQuantity}</strong>
                      </div>
                    </td>
                    <td className="text-center nowrap muted">{book.minStockLevel}</td>
                    <td className="text-center nowrap">
                      <LowStockBadge stockQuantity={book.stockQuantity} minStockLevel={book.minStockLevel} />
                    </td>
                    <td className="text-right nowrap">{formatCurrency(book.unitPrice)}</td>
                    {isManagerOrAdmin && (
                      <td className="text-center nowrap">
                        <div className="btn-group-nowrap">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            title="Xem thẻ kho (Stock Card)"
                            onClick={() => openStockCard(book, 0)}
                          >
                            <History size={14} aria-hidden="true" />
                            Thẻ kho
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            title="Sửa thông tin sách"
                            onClick={() => openEditModal(book)}
                          >
                            <Edit2 size={14} aria-hidden="true" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              title="Xóa sách"
                              onClick={() => handleSoftDelete(book)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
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
              <div className="password-row">
                <input
                  id="f-isbn"
                  name="isbn13"
                  type="text"
                  inputMode="numeric"
                  value={formData.isbn13}
                  aria-invalid={isbnFeedback && !isbnFeedback.valid ? 'true' : undefined}
                  aria-describedby={isbnFeedback && !isbnFeedback.valid ? 'f-isbn-help' : undefined}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setFormData({ ...formData, isbn13: nextVal });
                    if (isbnFeedback) {
                      const recheck = validateIsbn13Detailed(nextVal);
                      setIsbnFeedback(recheck.valid ? null : recheck);
                      if (recheck.valid) setFormError('');
                    }
                  }}
                  onBlur={() => {
                    if (formData.isbn13.trim()) {
                      const check = validateIsbn13Detailed(formData.isbn13);
                      setIsbnFeedback(check.valid ? null : check);
                    }
                  }}
                  placeholder="VD: 9786041000018"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  autoFocus
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  title="Tự động tạo mã ISBN-13 hợp lệ"
                  onClick={handleGenerateIsbn}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  Tạo mã
                </button>
              </div>
              {isbnFeedback && !isbnFeedback.valid && (
                <div id="f-isbn-help" className="field-error" role="alert">
                  {isbnFeedback.message}
                  {isbnFeedback.suggested && (
                    <div style={{ marginTop: '0.35rem' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, isbn13: isbnFeedback.suggested }));
                          setIsbnFeedback(null);
                          setFormError('');
                        }}
                      >
                        Dùng mã đúng ({isbnFeedback.suggested})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor="f-sku">
                Mã SKU nội bộ <span aria-hidden="true">*</span>
              </label>
              <div className="password-row">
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
                <button
                  type="button"
                  className="btn btn-outline"
                  title="Tự động tạo mã SKU theo thể loại đang chọn"
                  onClick={handleGenerateSku}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  Tạo mã
                </button>
              </div>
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
                step="0.01"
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
        onClose={() => {
          setLocModalBook(null);
          setLocError('');
        }}
        title="Cập nhật nhanh vị trí kệ"
        size="sm"
      >
        {locModalBook && (
          <form onSubmit={handleSaveLocation}>
            {locError && (
              <div className="alert alert-error" role="alert">
                {locError}
              </div>
            )}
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
              <button type="submit" className="btn btn-primary" disabled={locSaving}>
                {locSaving ? 'Đang lưu...' : 'Lưu vị trí'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Stock Card (Thẻ kho) Dialog */}
      <ModalDialog
        open={Boolean(stockCardBook)}
        onClose={() => {
          logsReqIdRef.current += 1;
          setStockCardBook(null);
        }}
        title={stockCardBook ? `Thẻ kho (Stock Card) — ${stockCardBook.title}` : 'Thẻ kho'}
        size="lg"
      >
        {stockCardBook && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
              <span className="badge badge-neutral mono">ISBN: {stockCardBook.isbn13}</span>
              <span className="badge badge-neutral mono">SKU: {stockCardBook.sku}</span>
              <span className="badge badge-info mono">Kệ: {stockCardBook.shelfLocation}</span>
              <span
                className={`badge ${
                  stockCardBook.stockQuantity <= 0
                    ? 'badge-danger'
                    : stockCardBook.stockQuantity <= stockCardBook.minStockLevel
                    ? 'badge-warning'
                    : 'badge-success'
                }`}
              >
                Tồn hiện tại: {stockCardBook.stockQuantity} cuốn
              </span>
            </div>

            <div tabIndex={0} role="region" aria-label="Lịch sử biến động thẻ kho" className="table-wrapper">
              <table className="data-table data-table-compact">
                <thead>
                  <tr>
                    <th scope="col">Thời gian</th>
                    <th scope="col">Mã phiếu</th>
                    <th scope="col" className="text-center nowrap">Loại</th>
                    <th scope="col" className="text-center nowrap">Biến động</th>
                    <th scope="col" className="text-right nowrap">Tồn trước</th>
                    <th scope="col" className="text-right nowrap">Tồn sau</th>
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
                        <td className="muted nowrap" style={{ fontSize: '0.8rem' }}>
                          {formatDateTime(log.createdAt)}
                        </td>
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
                        <td style={{ maxWidth: 150 }}>{log.performedByName}</td>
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
