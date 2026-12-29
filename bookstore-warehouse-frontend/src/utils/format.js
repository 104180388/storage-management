export function formatCurrency(value) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export function isValidIsbn13(raw) {
  const digits = String(raw || '').replace(/[\s-]+/g, '');
  if (!/^(978|979)\d{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const d = digits.charCodeAt(i) - 48;
    sum += i % 2 === 0 ? d : d * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === digits.charCodeAt(12) - 48;
}

export const OUTBOUND_REASON_LABELS = {
  RETAIL_COUNTER: 'Xuất quầy bán lẻ',
  WHOLESALE_ORDER: 'Xuất đơn sỉ',
  ONLINE_ORDER: 'Xuất đơn hàng online',
  RETURN_DEFECTIVE: 'Trả hàng lỗi về NCC',
  OTHER: 'Lý do khác',
};
