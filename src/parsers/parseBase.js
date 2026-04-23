import { num } from '../utils/number.js';

// 기본 정산금 파일의 고정 컬럼 인덱스 (0-based, 3중 헤더)
export const BASE_COLS = {
  // Row2 (데이터 시작)부터 사용
  수요자원코드: 3,
  수요자원명: 5,
  지역: 6,

  // 고정 정산금
  ORC_DRHCF: 7,      // ∑(ORC × DRHCF)
  RDF: 8,            // 국민DR flag
  FPCF: 9,           // 고정 기본정산금 계수
  FBP: 21,           // 의무감축용량 고정기본급

  // 차등 정산금
  DBP: 52,           // 의무감축용량 차등기본급
  DRDBP: 64,         // 차등 정산금 (DR)

  // 위약금
  DRHCF: 66,         // 용량단가
  BPPCF: 67,         // 위약금산정 계수
  MRT: 68,           // 최대감축시간
  DRTM: 69,          // 감축시간 (거래시간)
  DRD: 70,           // 의무감축요청미이행량
  BPCF: 71,          // 기본위약금 계수
  IBPC: 72,          // 기본위약금

  TOTAL: 147         // 합계
};

export const parseBase = (rows) => {
  if (rows.length < 4) return { header: {}, data: [] };

  // Row 0-2: 헤더 (3중 행)
  const headerRows = [rows[0], rows[1], rows[2]];

  // Row 3부터 데이터 (최종정산 행들)
  const dataRows = rows.slice(3);

  const data = dataRows.map((row, idx) => ({
    idx,
    수요자원코드: String(row[BASE_COLS.수요자원코드] || '').trim(),
    수요자원명: String(row[BASE_COLS.수요자원명] || '').trim(),
    지역: String(row[BASE_COLS.지역] || '').trim(),

    // 입력값
    ORC_DRHCF: num(row[BASE_COLS.ORC_DRHCF]),
    RDF: num(row[BASE_COLS.RDF]),
    FPCF: num(row[BASE_COLS.FPCF]),

    // KMOS 지급액
    FBP_actual: num(row[BASE_COLS.FBP]),
    DBP_actual: num(row[BASE_COLS.DBP]),
    DRDBP_actual: num(row[BASE_COLS.DRDBP]),
    DRHCF: num(row[BASE_COLS.DRHCF]),
    BPPCF: num(row[BASE_COLS.BPPCF]),
    MRT: num(row[BASE_COLS.MRT]),
    DRTM: num(row[BASE_COLS.DRTM]),
    DRD: num(row[BASE_COLS.DRD]),
    BPCF: num(row[BASE_COLS.BPCF]),
    IBPC_actual: num(row[BASE_COLS.IBPC]),
    TOTAL_actual: num(row[BASE_COLS.TOTAL]),

    rawRow: row
  }));

  return { header: headerRows, data };
};
