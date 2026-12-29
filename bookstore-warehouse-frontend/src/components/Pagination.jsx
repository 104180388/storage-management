export default function Pagination({ page, totalPages, totalElements, onPageChange }) {
  if (!totalPages || totalPages <= 1) {
    return (
      <div className="pagination-bar">
        <span className="muted">Tổng cộng {totalElements || 0} bản ghi</span>
      </div>
    );
  }

  return (
    <div className="pagination-bar">
      <span className="muted">
        Trang <strong>{page + 1}</strong> / {totalPages} ({totalElements} bản ghi)
      </span>
      <div className="btn-group">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
        >
          ← Trước
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Sau →
        </button>
      </div>
    </div>
  );
}
