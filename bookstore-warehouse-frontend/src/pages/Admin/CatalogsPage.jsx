import { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { categoriesApi, suppliersApi } from '../../api/endpoints';
import { extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';

export default function CatalogsPage() {
  const { isAdmin, isManagerOrAdmin } = useAuth();
  const [tab, setTab] = useState('categories');

  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Category modal
  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState({ name: '', code: '', description: '' });

  // Supplier modal
  const [supModal, setSupModal] = useState(false);
  const [editingSup, setEditingSup] = useState(null);
  const [supForm, setSupForm] = useState({ name: '', phone: '', email: '', address: '', taxCode: '' });
  const [modalError, setModalError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [cats, sups] = await Promise.all([categoriesApi.list(), suppliersApi.list()]);
      setCategories(cats);
      setSuppliers(sups);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể tải danh mục cơ sở'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveCategory = async (e) => {
    e.preventDefault();
    setModalError('');
    setSaving(true);
    try {
      if (editingCat) {
        await categoriesApi.update(editingCat.id, catForm);
        setFeedback(`Đã cập nhật thể loại "${catForm.name}".`);
      } else {
        await categoriesApi.create(catForm);
        setFeedback(`Đã thêm thể loại "${catForm.name}".`);
      }
      setCatModal(false);
      loadAll();
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Không thể lưu thể loại'));
    } finally {
      setSaving(false);
    }
  };

  const deleteCategory = async (cat) => {
    if (!window.confirm(`Xóa thể loại "${cat.name}"?`)) return;
    setError('');
    try {
      await categoriesApi.remove(cat.id);
      setFeedback(`Đã xóa thể loại "${cat.name}".`);
      loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể xóa thể loại'));
    }
  };

  const saveSupplier = async (e) => {
    e.preventDefault();
    setModalError('');
    setSaving(true);
    try {
      if (editingSup) {
        await suppliersApi.update(editingSup.id, supForm);
        setFeedback(`Đã cập nhật nhà cung cấp "${supForm.name}".`);
      } else {
        await suppliersApi.create(supForm);
        setFeedback(`Đã thêm nhà cung cấp "${supForm.name}".`);
      }
      setSupModal(false);
      loadAll();
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Không thể lưu nhà cung cấp'));
    } finally {
      setSaving(false);
    }
  };

  const deleteSupplier = async (sup) => {
    if (!window.confirm(`Xóa nhà cung cấp "${sup.name}"?`)) return;
    setError('');
    try {
      await suppliersApi.remove(sup.id);
      setFeedback(`Đã xóa nhà cung cấp "${sup.name}".`);
      loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể xóa nhà cung cấp'));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Quản lý Thể loại &amp; Nhà cung cấp</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Danh mục nền tảng phục vụ phân loại đầu sách và nghiệp vụ nhập/trả hàng kho.
          </p>
        </div>
        {isManagerOrAdmin && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setModalError('');
              if (tab === 'categories') {
                setEditingCat(null);
                setCatForm({ name: '', code: '', description: '' });
                setCatModal(true);
              } else {
                setEditingSup(null);
                setSupForm({ name: '', phone: '', email: '', address: '', taxCode: '' });
                setSupModal(true);
              }
            }}
          >
            <Plus size={16} aria-hidden="true" />
            {tab === 'categories' ? 'Thêm thể loại' : 'Thêm nhà cung cấp'}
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

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'categories'}
          className={`tab-btn ${tab === 'categories' ? 'active' : ''}`}
          onClick={() => setTab('categories')}
        >
          Thể loại sách ({categories.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'suppliers'}
          className={`tab-btn ${tab === 'suppliers' ? 'active' : ''}`}
          onClick={() => setTab('suppliers')}
        >
          Nhà cung cấp ({suppliers.length})
        </button>
      </div>

      {tab === 'categories' ? (
        <section className="card">
          <div tabIndex={0} role="region" aria-label="Danh sách thể loại sách" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col" className="text-center nowrap">Mã</th>
                  <th scope="col">Tên thể loại</th>
                  <th scope="col">Mô tả</th>
                  {isManagerOrAdmin && <th scope="col" className="text-center nowrap">Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={isManagerOrAdmin ? 4 : 3} className="text-center muted">
                      Đang tải thể loại...
                    </td>
                  </tr>
                ) : categories.length === 0 ? (
                  <tr>
                    <td colSpan={isManagerOrAdmin ? 4 : 3} className="text-center muted">
                      Chưa có thể loại sách nào.
                    </td>
                  </tr>
                ) : (
                  categories.map((cat) => (
                    <tr key={cat.id}>
                      <td className="mono text-center nowrap">
                        <span className="badge badge-neutral">{cat.code}</span>
                      </td>
                      <td>
                        <strong>{cat.name}</strong>
                      </td>
                      <td className="muted">{cat.description || '—'}</td>
                      {isManagerOrAdmin && (
                        <td className="text-center nowrap">
                          <div className="btn-group-nowrap">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              aria-label={`Sửa thể loại ${cat.name}`}
                              onClick={() => {
                                setModalError('');
                                setEditingCat(cat);
                                setCatForm({ name: cat.name, code: cat.code, description: cat.description || '' });
                                setCatModal(true);
                              }}
                            >
                              <Edit2 size={14} />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                aria-label={`Xóa thể loại ${cat.name}`}
                                onClick={() => deleteCategory(cat)}
                              >
                                <Trash2 size={14} />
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
        </section>
      ) : (
        <section className="card">
          <div tabIndex={0} role="region" aria-label="Danh sách nhà cung cấp" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Tên nhà cung cấp</th>
                  <th scope="col">Mã số thuế</th>
                  <th scope="col">Số điện thoại</th>
                  <th scope="col">Email</th>
                  <th scope="col">Địa chỉ</th>
                  {isManagerOrAdmin && <th scope="col" className="text-center nowrap">Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={isManagerOrAdmin ? 6 : 5} className="text-center muted">
                      Đang tải nhà cung cấp...
                    </td>
                  </tr>
                ) : suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={isManagerOrAdmin ? 6 : 5} className="text-center muted">
                      Chưa có nhà cung cấp nào.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((sup) => (
                    <tr key={sup.id}>
                      <td>
                        <strong>{sup.name}</strong>
                      </td>
                      <td className="mono nowrap">{sup.taxCode || '—'}</td>
                      <td className="nowrap">{sup.phone || '—'}</td>
                      <td className="nowrap muted">{sup.email || '—'}</td>
                      <td className="muted">{sup.address || '—'}</td>
                      {isManagerOrAdmin && (
                        <td className="text-center nowrap">
                          <div className="btn-group-nowrap">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              aria-label={`Sửa nhà cung cấp ${sup.name}`}
                              onClick={() => {
                                setModalError('');
                                setEditingSup(sup);
                                setSupForm({
                                  name: sup.name,
                                  phone: sup.phone || '',
                                  email: sup.email || '',
                                  address: sup.address || '',
                                  taxCode: sup.taxCode || '',
                                });
                                setSupModal(true);
                              }}
                            >
                              <Edit2 size={14} />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                aria-label={`Xóa nhà cung cấp ${sup.name}`}
                                onClick={() => deleteSupplier(sup)}
                              >
                                <Trash2 size={14} />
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
        </section>
      )}

      <ModalDialog
        open={catModal}
        onClose={() => {
          setCatModal(false);
          setModalError('');
        }}
        title={editingCat ? 'Cập nhật thể loại' : 'Thêm thể loại sách mới'}
        size="sm"
      >
        {modalError && (
          <div className="alert alert-error" role="alert">
            {modalError}
          </div>
        )}
        <form onSubmit={saveCategory}>
          <div className="field">
            <label htmlFor="cat-code">Mã thể loại *</label>
            <input
              id="cat-code"
              type="text"
              value={catForm.code}
              onChange={(e) => setCatForm({ ...catForm, code: e.target.value })}
              placeholder="VD: CAT-LS"
              required
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="cat-name">Tên thể loại *</label>
            <input
              id="cat-name"
              type="text"
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="cat-desc">Mô tả</label>
            <textarea
              id="cat-desc"
              value={catForm.description}
              onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setCatModal(false)}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={supModal}
        onClose={() => {
          setSupModal(false);
          setModalError('');
        }}
        title={editingSup ? 'Cập nhật nhà cung cấp' : 'Thêm nhà cung cấp mới'}
      >
        {modalError && (
          <div className="alert alert-error" role="alert">
            {modalError}
          </div>
        )}
        <form onSubmit={saveSupplier}>
          <div className="field">
            <label htmlFor="sup-name">Tên nhà cung cấp *</label>
            <input
              id="sup-name"
              type="text"
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
              required
              autoFocus
            />
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="sup-phone">Số điện thoại</label>
              <input
                id="sup-phone"
                type="tel"
                autoComplete="tel"
                value={supForm.phone}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="sup-email">Email</label>
              <input
                id="sup-email"
                type="email"
                autoComplete="email"
                value={supForm.email}
                onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="sup-tax">Mã số thuế</label>
            <input
              id="sup-tax"
              type="text"
              value={supForm.taxCode}
              onChange={(e) => setSupForm({ ...supForm, taxCode: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="sup-addr">Địa chỉ</label>
            <textarea
              id="sup-addr"
              autoComplete="street-address"
              value={supForm.address}
              onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setSupModal(false)}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
