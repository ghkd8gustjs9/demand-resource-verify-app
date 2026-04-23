// Excel serial date를 JavaScript Date로 변환
// Excel은 1900년 1월 1일을 1로 시작 (1900년 2월 29일 버그 포함)
export const excelSerialToDate = (serialDate) => {
  if (!serialDate || typeof serialDate !== 'number') return null;

  // Excel의 1900 버그 처리: 1900년 2월 29일(실제 없는 날)을 고려
  const excelEpoch = new Date(1900, 0, 0); // 1900년 0월 0일 = 1899년 12월 31일
  const date = new Date(excelEpoch.getTime() + (serialDate - 1) * 86400000);

  // 1900년 2월 29일 이후인 경우 1일 추가 보정
  if (serialDate > 59) {
    date.setDate(date.getDate() + 1);
  }

  return date;
};

// Date를 YYYY-MM-DD 형식으로
export const formatDate = (date) => {
  if (!date) return '-';
  const d = date instanceof Date ? date : excelSerialToDate(date);
  if (!d) return '-';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// 거래월 코드 (2024년 1월 = 202401 형식)
export const getTradeMonth = (date) => {
  if (!date) return '';
  const d = date instanceof Date ? date : excelSerialToDate(date);
  if (!d) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}${month}`;
};
