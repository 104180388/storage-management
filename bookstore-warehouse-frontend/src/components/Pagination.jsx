export default function Pagination({ page, totalPages, totalElements, onPageChange }) {
  const safeTotalPages = totalPages || 0;
  const isOutOfBounds = page > 0 && (safeTotalPages <= 1 || page >= safeTotalPages);

  if (safeTotalPages <= 1 && page <= 0) {
    return (
      <div className="pagination-bar">
        <span className="muted">Tổng cộng {totalElements || 0} bản ghi</span>
      </div>
    );
  }

  const prevTargetPage = Math.min(page - 1, Math.max(0, (safeTotalPages || 1) - 1));

  return (
    <div className="pagination-bar">
      <span className="muted">
        {isOutOfBounds ? (
          <>
            Trang <strong>{page + 1}</strong> (không còn dữ liệu • tổng {totalElements || 0} bản ghi)
          </>
        ) : (
          <>
            Trang <strong>{page + 1}</strong> / {safeTotalPages} ({totalElements || 0} bản ghi)
          </>
        )}
      </span>
      <div className="btn-group">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={page <= 0}
          onClick={() => onPageChange(prevTargetPage)}
        >
          ← Trước
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={page + 1 >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Sau →
        </button>
      </div>
    </div>
  );
}
