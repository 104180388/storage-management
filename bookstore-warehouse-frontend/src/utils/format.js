export function formatCurrency(value) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

export function formatCompactVnd(value) {
  const num = Number(value || 0);
  if (Math.abs(num) >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} tỷ`;
  }
  if (Math.abs(num) >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} tr`;
  }
  if (Math.abs(num) >= 1_000) {
    return `${Math.round(num / 1_000)} k`;
  }
  return String(Math.round(num));
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export function computeIsbn13CheckDigit(first12Digits) {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const d = first12Digits.charCodeAt(i) - 48;
    sum += i % 2 === 0 ? d : d * 3;
  }
  return (10 - (sum % 10)) % 10;
}

export function validateIsbn13Detailed(raw) {
  const value = String(raw || '').trim();
  if (!value) {
    return { valid: false, message: 'Vui lòng nhập mã ISBN-13 (13 chữ số).' };
  }

  const stripped = value.replace(/[\s-]+/g, '');
  if (/[^0-9]/.test(stripped)) {
    return {
      valid: false,
      message: 'Mã ISBN-13 chỉ được gồm chữ số 0–9 (có thể ngăn cách bằng dấu gạch ngang "-").',
    };
  }

  if (stripped.length !== 13) {
    const diff = Math.abs(stripped.length - 13);
    const detail = stripped.length > 13 ? `đang dư ${diff} chữ số` : `đang thiếu ${diff} chữ số`;
    return {
      valid: false,
      message: `Bạn đang nhập ${stripped.length} chữ số (${detail}) — mã ISBN-13 bắt buộc phải có đúng 13 chữ số.`,
    };
  }

  if (!stripped.startsWith('978') && !stripped.startsWith('979')) {
    return {
      valid: false,
      message: `3 chữ số đầu phải là 978 hoặc 979 (hiện tại bạn đang nhập "${stripped.slice(0, 3)}").`,
    };
  }

  const prefix12 = stripped.slice(0, 12);
  const expectedCheck = computeIsbn13CheckDigit(prefix12);
  const actualCheck = stripped.charCodeAt(12) - 48;

  if (expectedCheck !== actualCheck) {
    const suggested = `${prefix12}${expectedCheck}`;
    return {
      valid: false,
      suggested,
      message: `Sai chữ số kiểm tra (chữ số thứ 13 theo chuẩn EAN-13): với 12 số đầu "${prefix12}", chữ số cuối phải là ${expectedCheck} (bạn đang nhập ${actualCheck}). Mã hợp lệ là ${suggested}.`,
    };
  }

  return { valid: true, normalized: stripped, message: '' };
}

export function isValidIsbn13(raw) {
  return validateIsbn13Detailed(raw).valid;
}

export function generateRandomIsbn13() {
  const random6 = String(Math.floor(100000 + Math.random() * 900000));
  const prefix12 = `978604${random6}`;
  const check = computeIsbn13CheckDigit(prefix12);
  return `${prefix12}${check}`;
}

export function generateRandomSku(categoryCode) {
  const rawPart = String(categoryCode || 'GEN')
    .replace(/^CAT-/i, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase() || 'GEN';
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return `BK-${rawPart}-${suffix}`;
}

export const OUTBOUND_REASON_LABELS = {
  RETAIL_COUNTER: 'Xuất quầy bán lẻ',
  WHOLESALE_ORDER: 'Xuất đơn sỉ',
  ONLINE_ORDER: 'Xuất đơn hàng online',
  RETURN_DEFECTIVE: 'Trả hàng lỗi về NCC',
  OTHER: 'Lý do khác',
};
