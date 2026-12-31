import { useEffect, useState } from 'react';
import { TypeBadge } from './LowStockBadge';
import ModalDialog from './ModalDialog';
import { formatDateTime } from '../utils/format';

const QUICK_REASONS = [
  'Sai số lượng thực tế',
  'Sai đơn giá / chứng từ NCC',
  'Chọn nhầm đầu sách / NCC',
  'Cần kiểm đếm lại tồn kho',
  'Yêu cầu bị trùng lặp',
];

export default function RejectTransactionModal({
  open,
  transaction,
  busy = false,
  error = '',
  onClose,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setLocalError('');
    }
  }, [open, transaction?.id]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setLocalError('Vui lòng nhập lý do từ chối / hủy phiếu để nhân viên nắm rõ nguyên nhân.');
      return;
    }
    if (trimmed.length > 500) {
      setLocalError('Lý do từ chối tối đa 500 ký tự.');
      return;
    }
    setLocalError('');
    onConfirm?.(trimmed);
  };

  const visibleError = localError || error;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={transaction ? `Từ chối phiếu ${transaction.code}` : 'Từ chối / hủy phiếu'}
      size="sm"
    >
      {transaction && (
        <form onSubmit={handleSubmit}>
          <div className="reject-tx-summary">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <strong className="mono">{transaction.code}</strong>
              <TypeBadge type={transaction.type} />
            </div>
            <div className="muted" style={{ fontSize: '0.82rem', marginTop: '0.3rem' }}>
              Người lập: <strong>{transaction.createdByName || '—'}</strong> • {formatDateTime(transaction.createdAt)}
            </div>
          </div>

          {visibleError && (
            <div className="alert alert-error" role="alert">
              {visibleError}
            </div>
          )}

          <div className="field" style={{ marginBottom: '0.65rem' }}>
            <span className="field-label-small">Chọn nhanh lý do phổ biến</span>
            <div className="reason-chips" role="group" aria-label="Gợi ý lý do từ chối">
              {QUICK_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`reason-chip ${reason === preset ? 'active' : ''}`}
                  onClick={() => {
                    setReason(preset);
                    setLocalError('');
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <label htmlFor="reject-reason-input" style={{ marginBottom: 0 }}>
                Lý do từ chối / hủy phiếu <span aria-hidden="true">*</span>
              </label>
              <span className="muted mono" style={{ fontSize: '0.75rem' }}>
                {reason.length}/500
              </span>
            </div>
            <textarea
              id="reject-reason-input"
              data-autofocus
              rows={3}
              maxLength={500}
              style={{ marginTop: '0.4rem' }}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (localError) setLocalError('');
              }}
              placeholder="Mô tả rõ lý do từ chối để nhân viên chỉnh sửa và lập lại phiếu..."
              aria-invalid={visibleError ? 'true' : undefined}
              required
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" disabled={busy} onClick={onClose}>
              Hủy bỏ
            </button>
            <button type="submit" className="btn btn-danger" disabled={busy}>
              {busy ? 'Đang xử lý...' : 'Xác nhận từ chối'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
