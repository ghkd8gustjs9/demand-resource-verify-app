// 문자열/숫자 정규화
export const num = (v) => {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, ''));
  return isFinite(n) ? n : 0;
};

// 반올림
export const round = (v, d = 2) => Math.round(v * Math.pow(10, d)) / Math.pow(10, d);

// 숫자 포맷팅
export const fmt = (v, d = 0) => {
  if (v === null || v === undefined || isNaN(v)) return '-';
  return Number(round(v, d)).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
};

// 퍼센트 계산
export const pct = (a, b) => (b === 0 ? 0 : ((a - b) / b) * 100);
