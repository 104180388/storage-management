import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock3,
  Eye,
  FileCheck2,
  Printer,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { transactionsApi } from '../../api/endpoints';
import { extractErrorMessage, MVC_BASE_URL } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import ModalDialog from '../../components/ModalDialog';
import RejectTransactionModal from '../../components/RejectTransactionModal';
import Pagination from '../../components/Pagination';
import { StatusBadge, TypeBadge } from '../../components/LowStockBadge';
import { formatCurrency, formatDateTime, OUTBOUND_REASON_LABELS } from '../../utils/format';

const EMPTY_SUMMARY = {
  pendingTotal: 0,
  pendingInbound: 0,
  pendingOutbound: 0,
  pendingAdjustment: 0,
  completedTotal: 0,
  cancelledTotal: 0,
  myPending: 0,
  myCompleted: 0,
  myCancelled: 0,
  decidedByMeCompleted: 0,
  decidedByMeCancelled: 0,
};

function toStartOfDayIso(dateStr) {
  if (!dateStr) return undefined;
  const d = new Date(`${dateStr}T00:00:00`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function toEndOfDayIso(dateStr) {
  if (!dateStr) return undefined;
  const d = new Date(`${dateStr}T23:59:59.999`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function renderTxSummary(tx) {
  if (tx.type === 'INBOUND') {
    return (
      <>
        <div style={{ fontWeight: 500 }}>{tx.supplierName || '—'}</div>
        <div className="muted" style={{ fontSize: '0.76rem' }}>
          {tx.totalQuantity} cuốn ({tx.totalItems} mã) • {formatCurrency(tx.totalAmount)}
        </div>
      </>
    );
  }
  if (tx.type === 'OUTBOUND') {
    const reasonLabel = tx.outboundReason
      ? OUTBOUND_REASON_LABELS[tx.outboundReason] || tx.outboundReason
      : 'Xuất kho';
    return (
      <>
        <div style={{ fontWeight: 500 }}>{reasonLabel}</div>
        <div className="muted" style={{ fontSize: '0.76rem' }}>
          {tx.totalQuantity} cuốn ({tx.totalItems} mã)
          {tx.supplierName ? ` • NCC: ${tx.supplierName}` : ''}
        </div>
      </>
    );
  }
  return (
    <>
      <div style={{ fontWeight: 500 }}>{tx.auditScope || 'Toàn kho'}</div>
      <div className="muted" style={{ fontSize: '0.76rem' }}>
        {tx.totalItems} đầu sách kiểm kê
      </div>
    </>
  );
}

export default function ApprovalsPage() {
  const { isManagerOrAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabIdPrefix = useId();

  const validManagerTabs = ['pending', 'history', 'my-requests'];
  const validStaffTabs = ['ALL', 'PENDING', 'COMPLETED', 'CANCELLED'];

  const resolveInitialTab = () => {
    const raw = searchParams.get('tab');
    if (isManagerOrAdmin) {
      return validManagerTabs.includes(raw) ? raw : 'pending';
    }
    return validStaffTabs.includes(raw) ? raw : 'ALL';
  };

  const [activeTab, setActiveTab] = useState(resolveInitialTab);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [txPage, setTxPage] = useState({ content: [], page: 0, totalPages: 0, totalElements: 0 });
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Filters
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [historyScope, setHistoryScope] = useState('ALL'); // ALL | MINE
  const [historyDecision, setHistoryDecision] = useState('ALL'); // ALL | COMPLETED | CANCELLED
  const [myReqStatus, setMyReqStatus] = useState('ALL'); // ALL | PENDING | COMPLETED | CANCELLED

  // Modals
  const [detailTx, setDetailTx] = useState(null);
  const [detailError, setDetailError] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectError, setRejectError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const listReqIdRef = useRef(0);
  const detailReqIdRef = useRef(0);
  const tabRefs = useRef([]);

  // Keep activeTab synced when URL query param ?tab= changes (e.g., from notification popover)
  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (!paramTab) return;
    const allowed = isManagerOrAdmin ? validManagerTabs : validStaffTabs;
    if (allowed.includes(paramTab) && paramTab !== activeTab) {
      setActiveTab(paramTab);
      setPage(0);
    }
  }, [searchParams, isManagerOrAdmin]);

  // Reset state if role context ever changes
  useEffect(() => {
    setActiveTab(resolveInitialTab());
    setPage(0);
    setHistoryScope('ALL');
    setHistoryDecision('ALL');
    setMyReqStatus('ALL');
    setError('');
    setFeedback('');
  }, [isManagerOrAdmin]);

  const loadSummary = useCallback(async () => {
    try {
      const data = await transactionsApi.approvalSummary();
      setSummary(data || EMPTY_SUMMARY);
    } catch {
      // Keep previous summary on transient failure
    }
  }, []);

  const loadList = useCallback(
    async (targetPage = page) => {
      const reqId = ++listReqIdRef.current;
      setLoading(true);
      setError('');
      try {
        const params = {
          page: targetPage,
          size: 10,
          type: typeFilter || undefined,
          keyword: appliedKeyword.trim() || undefined,
          fromDate: toStartOfDayIso(fromDate),
          toDate: toEndOfDayIso(toDate),
        };

        if (isManagerOrAdmin) {
          if (activeTab === 'pending') {
            params.status = 'PENDING';
            params.sortBy = 'createdAt';
          } else if (activeTab === 'history') {
            params.decidedOnly = true;
            params.status = historyDecision === 'ALL' ? undefined : historyDecision;
            params.approvedByMe = historyScope === 'MINE';
            params.sortBy = 'completedAt';
          } else {
            params.createdByMe = true;
            params.status = myReqStatus === 'ALL' ? undefined : myReqStatus;
            params.sortBy = 'createdAt';
          }
        } else {
          params.createdByMe = true;
          params.status = activeTab === 'ALL' ? undefined : activeTab;
          params.sortBy = 'createdAt';
        }

        const data = await transactionsApi.list(params);
        if (reqId !== listReqIdRef.current) return;
        setTxPage(data);
      } catch (err) {
        if (reqId !== listReqIdRef.current) return;
        setError(extractErrorMessage(err, 'Không thể tải danh sách yêu cầu / lịch sử phê duyệt'));
      } finally {
        if (reqId === listReqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [
      isManagerOrAdmin,
      activeTab,
      page,
      typeFilter,
      appliedKeyword,
      fromDate,
      toDate,
      historyScope,
      historyDecision,
      myReqStatus,
    ]
  );

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadList(page);
    return () => {
      listReqIdRef.current += 1;
    };
  }, [loadList, page]);

  // Listen for notification / inventory changes triggered elsewhere
  useEffect(() => {
    const onChanged = () => {
      loadSummary();
      loadList(page);
    };
    window.addEventListener('bwms:pending-changed', onChanged);
    return () => window.removeEventListener('bwms:pending-changed', onChanged);
  }, [loadSummary, loadList, page]);

  const openDetail = useCallback(async (id) => {
    const reqId = ++detailReqIdRef.current;
    setDetailError('');
    setError('');
    try {
      const detail = await transactionsApi.detail(id);
      if (reqId !== detailReqIdRef.current) return;
      setDetailTx(detail);
    } catch (err) {
      if (reqId !== detailReqIdRef.current) return;
      setError(extractErrorMessage(err, 'Không thể tải chi tiết phiếu'));
    }
  }, []);

  // Auto-open transaction detail modal when arriving via ?open=<id>
  useEffect(() => {
    const openId = searchParams.get('open');
    if (!openId) return;
    const numericId = Number(openId);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('open');
    setSearchParams(nextParams, { replace: true });
    if (Number.isInteger(numericId) && numericId > 0) {
      openDetail(numericId);
    }
  }, [searchParams, setSearchParams, openDetail]);

  const switchTab = (nextTab, extra = {}) => {
    setActiveTab(nextTab);
    setPage(0);
    setError('');
    setFeedback('');
    if (extra.historyScope) setHistoryScope(extra.historyScope);
    if (extra.historyDecision) setHistoryDecision(extra.historyDecision);
    if (extra.myReqStatus) setMyReqStatus(extra.myReqStatus);

    const nextParams = new URLSearchParams();
    nextParams.set('tab', nextTab);
    setSearchParams(nextParams, { replace: true });
  };

  const resetFilters = () => {
    setKeyword('');
    setAppliedKeyword('');
    setTypeFilter('');
    setFromDate('');
    setToDate('');
    if (isManagerOrAdmin && activeTab === 'history') {
      setHistoryScope('ALL');
      setHistoryDecision('ALL');
    }
    if (isManagerOrAdmin && activeTab === 'my-requests') {
      setMyReqStatus('ALL');
    }
    setPage(0);
  };

  const handleApprove = async (tx) => {
    if (!window.confirm(`Phê duyệt phiếu ${tx.code}? Hệ thống sẽ cập nhật tồn kho ngay lập tức.`)) {
      return;
    }
    setActionBusy(true);
    setError('');
    setDetailError('');
    setFeedback('');
    try {
      const updated = await transactionsApi.approve(tx.id);
      setFeedback(`Đã phê duyệt phiếu ${updated.code} thành công.`);
      if (detailTx?.id === tx.id) setDetailTx(updated);
      window.dispatchEvent(new Event('bwms:pending-changed'));
      window.dispatchEvent(new Event('bwms:inventory-changed'));
      loadSummary();
      if (activeTab === 'pending' && txPage.content.length <= 1 && page > 0) {
        setPage(page - 1);
      } else {
        loadList(page);
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'Phê duyệt phiếu thất bại');
      if (detailTx?.id === tx.id) setDetailError(msg);
      else setError(msg);
    } finally {
      setActionBusy(false);
    }
  };

  const openRejectModal = (tx) => {
    setRejectError('');
    setRejectTarget(tx);
  };

  const handleConfirmReject = async (reason) => {
    if (!rejectTarget) return;
    setActionBusy(true);
    setRejectError('');
    setError('');
    setFeedback('');
    try {
      const updated = await transactionsApi.cancel(rejectTarget.id, reason);
      setFeedback(`Đã từ chối phiếu ${updated.code} kèm lý do: "${updated.rejectionReason || reason}".`);
      if (detailTx?.id === rejectTarget.id) setDetailTx(updated);
      setRejectTarget(null);
      window.dispatchEvent(new Event('bwms:pending-changed'));
      loadSummary();
      if (activeTab === 'pending' && txPage.content.length <= 1 && page > 0) {
        setPage(page - 1);
      } else {
        loadList(page);
      }
    } catch (err) {
      setRejectError(extractErrorMessage(err, 'Không thể từ chối phiếu'));
    } finally {
      setActionBusy(false);
    }
  };

  const tabs = useMemo(() => {
    if (isManagerOrAdmin) {
      return [
        { key: 'pending', label: 'Chờ phê duyệt', count: summary.pendingTotal },
        { key: 'history', label: 'Lịch sử phê duyệt', count: summary.completedTotal + summary.cancelledTotal },
        {
          key: 'my-requests',
          label: 'Yêu cầu của tôi',
          count: summary.myPending + summary.myCompleted + summary.myCancelled,
        },
      ];
    }
    return [
      {
        key: 'ALL',
        label: 'Tất cả yêu cầu',
        count: summary.myPending + summary.myCompleted + summary.myCancelled,
      },
      { key: 'PENDING', label: 'Chờ duyệt', count: summary.myPending },
      { key: 'COMPLETED', label: 'Đã phê duyệt', count: summary.myCompleted },
      { key: 'CANCELLED', label: 'Bị từ chối', count: summary.myCancelled },
    ];
  }, [isManagerOrAdmin, summary]);

  const handleTabKeyDown = (e, idx) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    else return;
    e.preventDefault();
    const target = tabs[nextIdx];
    switchTab(target.key);
    tabRefs.current[nextIdx]?.focus();
  };

  const activeTabIndex = Math.max(0, tabs.findIndex((t) => t.key === activeTab));
  const activeTabId = `${tabIdPrefix}-tab-${activeTab}`;
  const isManagerPendingTab = isManagerOrAdmin && activeTab === 'pending';
  const isManagerHistoryTab = isManagerOrAdmin && activeTab === 'history';
  const colCount = isManagerPendingTab ? 7 : 8;
  const dateLabelPrefix = isManagerHistoryTab ? 'Ngày xử lý' : 'Ngày gửi';

  const myTotal = summary.myPending + summary.myCompleted + summary.myCancelled;
  const decidedByMeTotal = summary.decidedByMeCompleted + summary.decidedByMeCancelled;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{isManagerOrAdmin ? 'Phê duyệt & Lịch sử xử lý' : 'Yêu cầu phê duyệt của tôi'}</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            {isManagerOrAdmin
              ? 'Xử lý tập trung toàn bộ phiếu Nhập / Xuất / Kiểm kê đang chờ duyệt và tra cứu lịch sử phê duyệt, từ chối.'
              : 'Theo dõi trạng thái, người duyệt và lý do từ chối của tất cả phiếu Nhập / Xuất / Kiểm kê bạn đã gửi.'}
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

      {/* Role-aware KPI Summary */}
      {isManagerOrAdmin ? (
        <div className="kpi-grid kpi-grid-4">
          <button
            type="button"
            className="kpi-card kpi-card-btn"
            onClick={() => switchTab('pending')}
          >
            <div className="kpi-top">
              <span className="kpi-label">Đang chờ duyệt</span>
              <span className="kpi-icon amber" aria-hidden="true">
                <Clock3 size={18} />
              </span>
            </div>
            <div className="kpi-value num">{summary.pendingTotal}</div>
            <div className="kpi-sub">
              Nhập: {summary.pendingInbound} • Xuất: {summary.pendingOutbound} • Kiểm kê: {summary.pendingAdjustment}
            </div>
          </button>

          <button
            type="button"
            className="kpi-card kpi-card-btn"
            onClick={() => switchTab('history', { historyScope: 'ALL', historyDecision: 'COMPLETED' })}
          >
            <div className="kpi-top">
              <span className="kpi-label">Đã phê duyệt</span>
              <span className="kpi-icon emerald" aria-hidden="true">
                <CheckCircle2 size={18} />
              </span>
            </div>
            <div className="kpi-value num">{summary.completedTotal}</div>
            <div className="kpi-sub">Do tôi duyệt: {summary.decidedByMeCompleted}</div>
          </button>

          <button
            type="button"
            className="kpi-card kpi-card-btn"
            onClick={() => switchTab('history', { historyScope: 'ALL', historyDecision: 'CANCELLED' })}
          >
            <div className="kpi-top">
              <span className="kpi-label">Đã từ chối / hủy</span>
              <span className="kpi-icon rose" aria-hidden="true">
                <XCircle size={18} />
              </span>
            </div>
            <div className="kpi-value num">{summary.cancelledTotal}</div>
            <div className="kpi-sub">Do tôi từ chối: {summary.decidedByMeCancelled}</div>
          </button>

          <button
            type="button"
            className="kpi-card kpi-card-btn"
            onClick={() => switchTab('my-requests', { myReqStatus: 'ALL' })}
          >
            <div className="kpi-top">
              <span className="kpi-label">Yêu cầu tôi lập</span>
              <span className="kpi-icon indigo" aria-hidden="true">
                <FileCheck2 size={18} />
              </span>
            </div>
            <div className="kpi-value num">{myTotal}</div>
            <div className="kpi-sub">
              Chờ: {summary.myPending} • Duyệt: {summary.myCompleted} • Hủy: {summary.myCancelled}
            </div>
          </button>
        </div>
      ) : (
        <div className="kpi-grid kpi-grid-3">
          <button
            type="button"
            className="kpi-card kpi-card-btn"
            onClick={() => switchTab('PENDING')}
          >
            <div className="kpi-top">
              <span className="kpi-label">Đang chờ duyệt</span>
              <span className="kpi-icon amber" aria-hidden="true">
                <Clock3 size={18} />
              </span>
            </div>
            <div className="kpi-value num">{summary.myPending}</div>
            <div className="kpi-sub">Đang chờ Quản lý / Admin xử lý</div>
          </button>

          <button
            type="button"
            className="kpi-card kpi-card-btn"
            onClick={() => switchTab('COMPLETED')}
          >
            <div className="kpi-top">
              <span className="kpi-label">Đã phê duyệt</span>
              <span className="kpi-icon emerald" aria-hidden="true">
                <CheckCircle2 size={18} />
              </span>
            </div>
            <div className="kpi-value num">{summary.myCompleted}</div>
            <div className="kpi-sub">Đã cập nhật tồn kho thành công</div>
          </button>

          <button
            type="button"
            className="kpi-card kpi-card-btn"
            onClick={() => switchTab('CANCELLED')}
          >
            <div className="kpi-top">
              <span className="kpi-label">Bị từ chối</span>
              <span className="kpi-icon rose" aria-hidden="true">
                <XCircle size={18} />
              </span>
            </div>
            <div className="kpi-value num">{summary.myCancelled}</div>
            <div className="kpi-sub">Xem chi tiết lý do từ chối từng phiếu</div>
          </button>
        </div>
      )}

      {/* Single-row scrollable accessible tablist */}
      <div className="tabs" role="tablist" aria-label="Danh mục phê duyệt và lịch sử">
        {tabs.map((tab, idx) => {
          const selected = tab.key === activeTab;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`${tabIdPrefix}-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={`tab-btn ${selected ? 'active' : ''}`}
              onClick={() => switchTab(tab.key)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              <span>{tab.label}</span>
              <span className="tab-count num">{tab.count}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" aria-labelledby={activeTabId}>
        <section className="card">
          <search>
            <form
              className="filter-bar"
              onSubmit={(e) => {
                e.preventDefault();
                if (keyword === appliedKeyword && page === 0) {
                  loadList(0);
                } else {
                  setAppliedKeyword(keyword);
                  setPage(0);
                }
              }}
            >
              <div className="field" style={{ flex: '2 1 220px', marginBottom: 0 }}>
                <label htmlFor="appr-kw">Mã phiếu / Ghi chú / Lý do từ chối</label>
                <input
                  id="appr-kw"
                  type="search"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="VD: IN-2026, Sai đơn giá..."
                />
              </div>

              <div className="field" style={{ flex: '1 1 160px', marginBottom: 0 }}>
                <label htmlFor="appr-type">Loại phiếu</label>
                <select
                  id="appr-type"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">Tất cả loại</option>
                  <option value="INBOUND">Nhập kho</option>
                  <option value="OUTBOUND">Xuất kho</option>
                  <option value="ADJUSTMENT">Kiểm kê</option>
                </select>
              </div>

              <div className="field" style={{ flex: '1 1 155px', marginBottom: 0 }}>
                <label htmlFor="appr-from">{dateLabelPrefix} từ</label>
                <input
                  id="appr-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(0);
                  }}
                />
              </div>

              <div className="field" style={{ flex: '1 1 155px', marginBottom: 0 }}>
                <label htmlFor="appr-to">Đến ngày</label>
                <input
                  id="appr-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(0);
                  }}
                />
              </div>

              <div className="btn-group" style={{ alignItems: 'flex-end' }}>
                <button type="submit" className="btn btn-primary">
                  Lọc
                </button>
                <button type="button" className="btn btn-outline" onClick={resetFilters}>
                  <RotateCcw size={14} aria-hidden="true" />
                  Đặt lại
                </button>
              </div>
            </form>
          </search>
        </section>

        <section className="card" aria-labelledby="approvals-table-title">
          <div className="card-header">
            <h2 id="approvals-table-title">
              {tabs[activeTabIndex]?.label} ({txPage.totalElements})
            </h2>

            {isManagerHistoryTab && (
              <div className="btn-group" style={{ gap: '0.75rem' }}>
                <div className="chip-row" style={{ marginBottom: 0 }} role="group" aria-label="Phạm vi người xử lý">
                  <button
                    type="button"
                    className={`filter-chip ${historyScope === 'ALL' ? 'active' : ''}`}
                    onClick={() => {
                      setHistoryScope('ALL');
                      setPage(0);
                    }}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    className={`filter-chip ${historyScope === 'MINE' ? 'active' : ''}`}
                    onClick={() => {
                      setHistoryScope('MINE');
                      setPage(0);
                    }}
                  >
                    Do tôi xử lý ({decidedByMeTotal})
                  </button>
                </div>

                <div className="chip-row" style={{ marginBottom: 0 }} role="group" aria-label="Kết quả phê duyệt">
                  {[
                    { value: 'ALL', label: 'Tất cả kết quả' },
                    { value: 'COMPLETED', label: 'Đã duyệt' },
                    { value: 'CANCELLED', label: 'Đã từ chối' },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={`filter-chip ${historyDecision === item.value ? 'active' : ''}`}
                      onClick={() => {
                        setHistoryDecision(item.value);
                        setPage(0);
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isManagerOrAdmin && activeTab === 'my-requests' && (
              <div className="chip-row" style={{ marginBottom: 0 }} role="group" aria-label="Trạng thái yêu cầu">
                {[
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'PENDING', label: 'Chờ duyệt' },
                  { value: 'COMPLETED', label: 'Đã duyệt' },
                  { value: 'CANCELLED', label: 'Đã từ chối' },
                ].map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`filter-chip ${myReqStatus === item.value ? 'active' : ''}`}
                    onClick={() => {
                      setMyReqStatus(item.value);
                      setPage(0);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div tabIndex={0} role="region" aria-labelledby="approvals-table-title" className="table-wrapper">
            <table className="data-table data-table-compact">
              <thead>
                {isManagerPendingTab ? (
                  <tr>
                    <th scope="col">Mã phiếu</th>
                    <th scope="col" className="text-center nowrap">Loại</th>
                    <th scope="col">Tóm tắt</th>
                    <th scope="col">Người lập</th>
                    <th scope="col">Ghi chú</th>
                    <th scope="col" className="text-center nowrap">Ngày gửi</th>
                    <th scope="col" className="nowrap">Thao tác</th>
                  </tr>
                ) : isManagerHistoryTab ? (
                  <tr>
                    <th scope="col">Mã phiếu</th>
                    <th scope="col" className="text-center nowrap">Loại</th>
                    <th scope="col" className="text-center nowrap">Kết quả</th>
                    <th scope="col">Người lập</th>
                    <th scope="col">Người xử lý</th>
                    <th scope="col">Lý do / Ghi chú</th>
                    <th scope="col" className="text-center nowrap">Thời gian</th>
                    <th scope="col" className="text-center nowrap">Thao tác</th>
                  </tr>
                ) : (
                  <tr>
                    <th scope="col">Mã phiếu</th>
                    <th scope="col" className="text-center nowrap">Loại</th>
                    <th scope="col" className="text-center nowrap">Trạng thái</th>
                    <th scope="col">Tóm tắt</th>
                    <th scope="col">Người xử lý</th>
                    <th scope="col">Lý do / Ghi chú</th>
                    <th scope="col" className="text-center nowrap">Thời gian</th>
                    <th scope="col" className="text-center nowrap">Thao tác</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={colCount} className="text-center muted">
                      Đang tải dữ liệu...
                    </td>
                  </tr>
                ) : txPage.content.length === 0 ? (
                  <tr>
                    <td colSpan={colCount} className="text-center muted">
                      Không có phiếu nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  txPage.content.map((tx) => {
                    const isCancelled = tx.status === 'CANCELLED';

                    if (isManagerPendingTab) {
                      return (
                        <tr key={tx.id}>
                          <td className="mono nowrap">
                            <strong>{tx.code}</strong>
                          </td>
                          <td className="text-center nowrap">
                            <TypeBadge type={tx.type} />
                          </td>
                          <td style={{ maxWidth: 200 }}>{renderTxSummary(tx)}</td>
                          <td style={{ maxWidth: 145 }}>{tx.createdByName || '—'}</td>
                          <td className="muted" style={{ maxWidth: 180 }}>
                            {tx.note || '—'}
                          </td>
                          <td className="muted text-center nowrap" style={{ fontSize: '0.78rem' }}>
                            {formatDateTime(tx.createdAt)}
                          </td>
                          <td className="nowrap">
                            <div className="btn-group-nowrap">
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => openDetail(tx.id)}
                              >
                                <Eye size={14} aria-hidden="true" />
                                Xem
                              </button>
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
                                onClick={() => openRejectModal(tx)}
                              >
                                <XCircle size={14} aria-hidden="true" />
                                Từ chối
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    if (isManagerHistoryTab) {
                      return (
                        <tr key={tx.id}>
                          <td className="mono nowrap">
                            <strong>{tx.code}</strong>
                          </td>
                          <td className="text-center nowrap">
                            <TypeBadge type={tx.type} />
                          </td>
                          <td className="text-center nowrap">
                            <StatusBadge status={tx.status} />
                          </td>
                          <td style={{ maxWidth: 150 }}>{tx.createdByName || '—'}</td>
                          <td style={{ maxWidth: 150 }}>{tx.approvedByName || '—'}</td>
                          <td style={{ maxWidth: 205 }}>
                            {isCancelled ? (
                              tx.rejectionReason ? (
                                <div className="rejection-inline">
                                  <strong>Từ chối:</strong> {tx.rejectionReason}
                                </div>
                              ) : (
                                <span className="muted">Không ghi lý do</span>
                              )
                            ) : (
                              <span className="muted">{tx.note || '—'}</span>
                            )}
                          </td>
                          <td className="muted text-center nowrap" style={{ fontSize: '0.78rem' }}>
                            {formatDateTime(tx.completedAt || tx.createdAt)}
                          </td>
                          <td className="text-center nowrap">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => openDetail(tx.id)}
                            >
                              <Eye size={14} aria-hidden="true" />
                              Xem
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    // Staff view & Manager "my-requests" tab
                    return (
                      <tr key={tx.id}>
                        <td className="mono nowrap">
                          <strong>{tx.code}</strong>
                        </td>
                        <td className="text-center nowrap">
                          <TypeBadge type={tx.type} />
                        </td>
                        <td className="text-center nowrap">
                          <StatusBadge status={tx.status} />
                        </td>
                        <td style={{ maxWidth: 195 }}>{renderTxSummary(tx)}</td>
                        <td style={{ maxWidth: 145 }}>{tx.approvedByName || <span className="muted">—</span>}</td>
                        <td style={{ maxWidth: 200 }}>
                          {isCancelled ? (
                            tx.rejectionReason ? (
                              <div className="rejection-inline">
                                <strong>Lý do từ chối:</strong> {tx.rejectionReason}
                              </div>
                            ) : (
                              <span className="muted">Không ghi lý do</span>
                            )
                          ) : (
                            <span className="muted">{tx.note || '—'}</span>
                          )}
                        </td>
                        <td className="muted text-center nowrap" style={{ fontSize: '0.78rem' }}>
                          <div>{formatDateTime(tx.createdAt)}</div>
                          {tx.completedAt && (
                            <div style={{ fontSize: '0.72rem' }}>
                              Xử lý: {formatDateTime(tx.completedAt)}
                            </div>
                          )}
                        </td>
                        <td className="text-center nowrap">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openDetail(tx.id)}
                          >
                            <Eye size={14} aria-hidden="true" />
                            Xem
                          </button>
                        </td>
                      </tr>
                    );
                  })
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
      </div>

      {/* Unified Detail Modal */}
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

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.9rem' }}>
              <TypeBadge type={detailTx.type} />
              <StatusBadge status={detailTx.status} />
              {detailTx.supplierName && <span className="badge badge-neutral">NCC: {detailTx.supplierName}</span>}
              {detailTx.outboundReason && (
                <span className="badge badge-neutral">
                  {OUTBOUND_REASON_LABELS[detailTx.outboundReason] || detailTx.outboundReason}
                </span>
              )}
              {detailTx.auditScope && (
                <span className="badge badge-neutral">Phạm vi: {detailTx.auditScope}</span>
              )}
            </div>

            <p className="muted" style={{ marginTop: 0 }}>
              Người lập: <strong>{detailTx.createdByName || '—'}</strong> ({formatDateTime(detailTx.createdAt)})
              {detailTx.approvedByName && (
                <>
                  {' • '}
                  {detailTx.status === 'CANCELLED' ? 'Người từ chối' : 'Người duyệt'}:{' '}
                  <strong>{detailTx.approvedByName}</strong> ({formatDateTime(detailTx.completedAt)})
                </>
              )}
            </p>

            {detailTx.status === 'CANCELLED' && (
              <div className="rejection-box" role="status">
                <div className="rejection-box-title">
                  <XCircle size={15} aria-hidden="true" />
                  Lý do từ chối / hủy phiếu
                </div>
                <div className="rejection-box-body">
                  {detailTx.rejectionReason || 'Không ghi lý do cụ thể.'}
                </div>
              </div>
            )}

            {detailTx.note && <p style={{ marginTop: 0 }}>Ghi chú: {detailTx.note}</p>}

            <div tabIndex={0} role="region" aria-label="Chi tiết đầu sách trong phiếu" className="table-wrapper">
              {detailTx.type === 'ADJUSTMENT' ? (
                <table className="data-table data-table-compact">
                  <thead>
                    <tr>
                      <th scope="col">Tên sách</th>
                      <th scope="col" className="text-center nowrap">Kệ</th>
                      <th scope="col" className="text-right nowrap">Hệ thống</th>
                      <th scope="col" className="text-right nowrap">Thực tế</th>
                      <th scope="col" className="text-center nowrap">Độ lệch</th>
                      <th scope="col" className="text-right nowrap">Giá trị lệch</th>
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
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Tên sách</th>
                      <th scope="col" className="text-center nowrap">Kệ</th>
                      <th scope="col" className="text-right nowrap">Số lượng</th>
                      <th scope="col" className="text-right nowrap">Đơn giá</th>
                      <th scope="col" className="text-right nowrap">Thành tiền</th>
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
              )}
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
                    onClick={() => openRejectModal(detailTx)}
                  >
                    Từ chối
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={actionBusy}
                    onClick={() => handleApprove(detailTx)}
                  >
                    Phê duyệt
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
        onConfirm={handleConfirmReject}
      />
    </div>
  );
}
