import { useEffect, useRef, useState } from 'react';
import { Edit2, Plus, ShieldCheck, ShieldOff } from 'lucide-react';
import { usersApi } from '../../api/endpoints';
import { extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';
import Pagination from '../../components/Pagination';
import { RoleBadge } from '../../components/LowStockBadge';
import { formatDateTime } from '../../utils/format';

export default function UsersPage() {
  const { user: currentUser, updateCurrentUser } = useAuth();
  const [usersPage, setUsersPage] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    username: '',
    password: '',
    fullName: '',
    role: 'ROLE_STAFF',
    active: true,
    newPassword: '',
  });

  const usersReqIdRef = useRef(0);

  const loadUsers = async (targetPage = page) => {
    const reqId = ++usersReqIdRef.current;
    setLoading(true);
    setError('');
    try {
      const data = await usersApi.list({ page: targetPage, size: 15 });
      if (reqId !== usersReqIdRef.current) return;
      setUsersPage(data);
    } catch (err) {
      if (reqId !== usersReqIdRef.current) return;
      setError(extractErrorMessage(err, 'Không thể tải danh sách tài khoản'));
    } finally {
      if (reqId === usersReqIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadUsers(page);
  }, [page]);

  const openCreate = () => {
    setEditing(null);
    setModalError('');
    setForm({ username: '', password: '', fullName: '', role: 'ROLE_STAFF', active: true, newPassword: '' });
    setModalOpen(true);
  };

  const openEdit = (user) => {
    setEditing(user);
    setModalError('');
    setForm({
      username: user.username,
      password: '',
      fullName: user.fullName,
      role: user.role,
      active: user.active,
      newPassword: '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError('');
    setSaving(true);
    try {
      if (editing) {
        const saved = await usersApi.update(editing.id, {
          fullName: form.fullName,
          role: form.role,
          active: form.active,
          newPassword: form.newPassword.trim() ? form.newPassword : null,
        });
        if (editing.id === currentUser?.id) {
          updateCurrentUser(saved);
        }
        setFeedback(`Đã cập nhật tài khoản @${editing.username}.`);
      } else {
        await usersApi.create({
          username: form.username,
          password: form.password,
          fullName: form.fullName,
          role: form.role,
          active: form.active,
        });
        setFeedback(`Đã tạo tài khoản @${form.username}.`);
      }
      setModalOpen(false);
      loadUsers(page);
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Không thể lưu tài khoản'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (user) => {
    setError('');
    try {
      await usersApi.toggleStatus(user.id, !user.active);
      setFeedback(`Đã ${user.active ? 'vô hiệu hóa' : 'kích hoạt'} tài khoản @${user.username}.`);
      loadUsers(page);
    } catch (err) {
      setError(extractErrorMessage(err, 'Không thể thay đổi trạng thái tài khoản'));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Quản lý Tài khoản &amp; Phân quyền (RBAC)</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Phân bổ vai trò ROLE_ADMIN, ROLE_MANAGER và ROLE_STAFF cho nhân sự vận hành kho.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} aria-hidden="true" />
          Tạo tài khoản mới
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
        <div tabIndex={0} role="region" aria-label="Danh sách tài khoản người dùng" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Tên đăng nhập</th>
                <th scope="col">Họ và tên</th>
                <th scope="col" className="text-center nowrap">Vai trò</th>
                <th scope="col" className="text-center nowrap">Trạng thái</th>
                <th scope="col" className="text-center nowrap">Ngày tạo</th>
                <th scope="col" className="text-center nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center muted">
                    Đang tải danh sách tài khoản...
                  </td>
                </tr>
              ) : usersPage.content.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center muted">
                    Chưa có tài khoản người dùng nào.
                  </td>
                </tr>
              ) : (
                usersPage.content.map((u) => {
                  const isSelf = currentUser?.username?.toLowerCase() === u.username?.toLowerCase();
                  return (
                    <tr key={u.id}>
                      <td className="mono">
                        <strong>@{u.username}</strong>
                      </td>
                      <td>{u.fullName}</td>
                      <td className="text-center nowrap">
                        <RoleBadge role={u.role} />
                      </td>
                      <td className="text-center nowrap">
                        <span className={`badge ${u.active ? 'badge-success' : 'badge-danger'}`}>
                          {u.active ? 'Đang hoạt động' : 'Đã khóa'}
                        </span>
                      </td>
                      <td className="muted text-center nowrap" style={{ fontSize: '0.82rem' }}>
                        {formatDateTime(u.createdAt)}
                      </td>
                      <td className="text-center nowrap">
                        <div className="btn-group-nowrap">
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(u)}>
                            <Edit2 size={14} aria-hidden="true" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm user-status-btn ${u.active ? 'btn-danger' : 'btn-success'}`}
                            disabled={isSelf && u.active}
                            title={isSelf && u.active ? 'Không thể tự khóa tài khoản đang đăng nhập' : undefined}
                            onClick={() => toggleStatus(u)}
                          >
                            {u.active ? <ShieldOff size={14} aria-hidden="true" /> : <ShieldCheck size={14} aria-hidden="true" />}
                            {u.active ? 'Khóa' : 'Mở khóa'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={usersPage.page}
          totalPages={usersPage.totalPages}
          totalElements={usersPage.totalElements}
          onPageChange={setPage}
        />
      </section>

      <ModalDialog
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setModalError('');
        }}
        title={editing ? `Cập nhật tài khoản @${editing.username}` : 'Tạo tài khoản người dùng mới'}
        size="sm"
      >
        {modalError && (
          <div className="alert alert-error" role="alert">
            {modalError}
          </div>
        )}
        <form onSubmit={handleSave}>
          {!editing && (
            <>
              <div className="field">
                <label htmlFor="u-username">Tên đăng nhập *</label>
                <input
                  id="u-username"
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  autoFocus
                />
              </div>
              <div className="field">
                <label htmlFor="u-password">Mật khẩu (tối thiểu 6 ký tự) *</label>
                <input
                  id="u-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                />
              </div>
            </>
          )}

          <div className="field">
            <label htmlFor="u-fullname">Họ và tên *</label>
            <input
              id="u-fullname"
              type="text"
              autoComplete="name"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="u-role">Vai trò (RBAC) *</label>
            <select
              id="u-role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="ROLE_STAFF">ROLE_STAFF (Nhân viên kho)</option>
              <option value="ROLE_MANAGER">ROLE_MANAGER (Quản lý kho)</option>
              <option value="ROLE_ADMIN">ROLE_ADMIN (Quản trị viên)</option>
            </select>
          </div>

          {editing && (
            <div className="field">
              <label htmlFor="u-newpass">Đặt lại mật khẩu mới (để trống nếu không đổi)</label>
              <input
                id="u-newpass"
                type="password"
                autoComplete="new-password"
                minLength={6}
                value={form.newPassword}
                onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              />
            </div>
          )}

          <label className="checkbox-row" htmlFor="u-active">
            <input
              id="u-active"
              name="active"
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            <span>Kích hoạt tài khoản</span>
          </label>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu tài khoản'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
