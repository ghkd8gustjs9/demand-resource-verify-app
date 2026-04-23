import { num } from '../utils/number.js';

// 판매사업자 기본 정산금 파일 파서 (매우 소규모)
export const parseSellerBase = (rows) => {
  if (rows.length < 3) return { header: {}, data: [] };

  // Row 0-1: 헤더 (2중 행)
  const headerRows = [rows[0], rows[1]];

  // Row 2부터 데이터 (일반적으로 1행)
  const dataRows = rows.slice(2);

  const data = dataRows.map((row, idx) => ({
    idx,
    사업자코드: String(row[2] || '').trim(),
    사업자명: String(row[3] || '').trim(),

    // 값들 (정확한 컬럼 인덱스는 파일 확인 후 조정 필요)
    FBP_actual: num(row[4]),
    TET: num(row[5]),
    PES: num(row[6]),
    FBSS: num(row[7]),
    DBP_actual: num(row[8]),
    // ... 나머지 컬럼

    rawRow: row
  }));

  return { header: headerRows, data };
};

// 판매사업자 실적 정산금 파일 파서 (중간 크기, 410행)
export const parseSellerPerformance = (rows) => {
  if (rows.length < 2) return { header: {}, data: [] };

  // Row 0-1: 헤더 (2중 행)
  const headerRows = [rows[0], rows[1]];

  // Row 2부터 데이터
  const dataRows = rows.slice(2);

  const data = dataRows.map((row, idx) => ({
    idx,
    사업자코드: String(row[3] || '').trim(),
    사업자명: String(row[4] || '').trim(),
    거래일: num(row[1]),
    시간: num(row[2]),

    // 주요 정산금 컬럼들 (정확한 인덱스는 파일 확인 필요)
    SLRP_actual: num(row[5]),
    FRP_actual: num(row[6]),
    FTP_actual: num(row[7]),
    DRP_actual: num(row[8]),
    JSLIP_actual: num(row[9]),
    LSLIP_actual: num(row[10]),
    PPC_actual: num(row[11]),

    rawRow: row
  }));

  return { header: headerRows, data };
};
