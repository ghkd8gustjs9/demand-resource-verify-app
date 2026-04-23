import { num, round } from '../utils/number.js';

// 별표26 기반 동적 컬럼 탐지용 키워드 맵
// Excel 헤더의 row0(대분류) + row1(소분류) 합산 문자열에서 키워드로 컬럼 위치 찾음
const COL_KEYWORDS = {
  // 기본 정보
  거래일: ['거래일', '일자'],
  시간: ['시간대', '시간'],
  사업자코드: ['사업자코드'],
  수요자원코드: ['수요자원코드', '자원코드'],
  사업자명: ['사업자명'],
  수요자원명: ['수요자원명'],
  지역: ['지역'],

  // SLRP 관련
  SMP: ['SMP[^일]', '계통한계가격', 'SMP'],
  DA_SMP: ['DA_SMP', '제주', 'SMP'],
  SSR: ['계획감축량', 'SSR'],
  SR: ['자발적감축[실결]', 'SR', '실적량'],
  SLR: ['자발적감축[계획]', 'SLR'],
  DLR: ['의무감축[요청]', 'DLR'],
  SLRP: ['자발적.*정산', 'SLRP'],

  // DRP 관련
  DR: ['의무감축[이행]', 'DR[^A]'],
  RSO: ['의무감축요청량', 'RSO'],
  XRSOF: ['초과요청', 'XRSOF'],
  DRD: ['미이행량', 'DRD'],
  DRTF: ['감축시험', 'DRTF'],
  RTWF: ['실적감축', 'RTWF'],
  RDF: ['국민', 'RDF'],
  MGP: ['광역망비', 'MGP'],
  RBP: ['국민.*기본', 'RBP'],
  MRT: ['최대감축시간', 'MRT'],
  RT: ['감축준비', 'RT[^W]'],
  ORC: ['의무감축용량', 'ORC'],
  DRP: ['의무감축.*정산', 'DRP'],
  RT_SMP: ['실시간.*SMP', 'RT_SMP'],

  // FRP 관련
  FDRBPy: ['주파수.*기본정산', 'FDRBP'],
  FR: ['주파수.*감축량', 'FR[^P]'],
  FLF: ['주파수.*수준', 'FLF'],
  WFFR: ['발령횟수', 'WFFR'],
  VTF: ['유효거래시간', 'VTF'],
  FDRTF: ['주파수.*시험', 'FDRTF'],
  FRP: ['주파수.*정산[^시]', 'FRP'],
  FMC: ['주파수.*수수료', 'FMC', '추가정산'],
  FTP: ['주파수.*시험정산', 'FTP'],

  // PlusDR 관련
  SLI: ['계획증대량', 'SLI'],
  SI: ['실적증대량', 'SI'],
  RSI: ['RSI'],
  JSLIP: ['제주.*플러스', 'JSLIP'],
  LSLIP: ['육지.*플러스', 'LSLIP'],

  // DemandIncrease 관련
  DI: ['수요증대요청[이]행량', 'DI[^A]'],
  DLIP: ['수요증대.*정산', 'DLIP'],
  XDRESMP: ['XDRESMP', '제외정산'],

  // 위약금/합계
  PPCF: ['위약금.*계수', '실적위약금.*계수', 'PPCF'],
  PPC: ['자발적.*미이행.*위약금', '실적위약금[^계]', '미이행.*위약금정산', 'PPC(?!F)'],
  TOTAL: ['정산.*합계[^조R]', '합계[^조R]', 'TOTAL[^R]'],
  R_TOTAL: ['R\\.TOTAL', 'R\\.합계', '조정.*합계', '정산합계'],
};

// 헤더 기반 동적 컬럼 위치 탐지
export const buildColMap = (rows) => {
  const h0 = rows[0] || [];
  const h1 = rows[1] || [];

  // 대분류 + 소분류 합산 (구분자 제거)
  const combined = h0.map((v, i) => {
    const s0 = String(v || '').replace(/\s+/g, '');
    const s1 = String(h1[i] || '').replace(/\s+/g, '');
    return s0 + s1;
  });

  const map = {};
  for (const [key, keywords] of Object.entries(COL_KEYWORDS)) {
    const idx = combined.findIndex(header =>
      keywords.some(kw => {
        try {
          return new RegExp(kw, 'i').test(header);
        } catch {
          return header.includes(kw);
        }
      })
    );
    if (idx >= 0) map[key] = idx;
  }

  return map;
};

// 실적 정산금 파일의 고정 컬럼 인덱스 (백업용, 동적 탐지 실패시 폴백)
// 0-based index (Excel column = index + A): CI=86, CJ=87, CK=88, CL=89, CM=90
export const PERF_COLS = {
  거래일: 0,
  시간: 1,
  사업자코드: 2,
  수요자원코드: 3,
  사업자명: 4,
  수요자원명: 5,
  지역: 6,
  SMP: 7,
  DA_SMP: 8,
  SSR: 12,
  SR: 13,
  DLR: 16,
  SLR: 14,
  DR: 15,
  FDRBPy: 21,
  FR: 24,
  FLF: 25,
  WFFR: 26,
  VTF: 27,
  FDRTF: 33,
  FRP: 35,
  FMC: 36,
  FTP: 37,
  RT_SMP: 44,
  RBP: 45,
  ORC: 46,
  RSO: 47,
  XRSOF: 48,
  MGP: 49,
  RTWF: 51,
  RDF: 52,
  MRT: 53,
  RT: 54,
  DRTF: 55,
  DRD: 56,
  DRP: 58,
  SLI: 67,
  SI: 68,
  JSLIP: 70,
  RSI: 71,
  LSLIP: 72,
  TOTAL: 86,       // CI
  PPCF: 87,        // CJ (위약금 계수)
  OLD_PPC: 88,     // CK (폐기된 위약금 컬럼)
  PPC: 89,         // CL (실제 위약금 정산금)
  R_TOTAL: 90,     // CM (조정합계)
};

export const parsePerformance = (rows) => {
  if (rows.length < 3) return { header: {}, data: [], colMap: {} };

  const headerRow = rows[1] || [];
  const dataRows = rows.slice(2);

  // 동적 컬럼 탐지 (header 기반)
  const colMap = buildColMap(rows);

  // 헬퍼: colMap에서 컬럼 값 추출 (실패시 폴백으로 PERF_COLS 사용)
  const getCol = (key) => {
    if (colMap[key] !== undefined) return colMap[key];
    return PERF_COLS[key];
  };

  const data = dataRows.map((row, idx) => {
    const g = (key) => {
      const colIdx = getCol(key);
      return colIdx !== undefined ? row[colIdx] : undefined;
    };
    const gNum = (key) => num(g(key));
    const gStr = (key) => String(g(key) || '').trim();

    return {
      idx,
      // 기본 정보
      거래일: gNum('거래일'),
      시간: gNum('시간'),
      사업자코드: gStr('사업자코드'),
      수요자원코드: gStr('수요자원코드'),
      사업자명: gStr('사업자명'),
      지역: gStr('지역'),

      // ===== 계산 입력값 (수식 계산에 필요) =====
      SMP: gNum('SMP'),
      DA_SMP: gNum('DA_SMP'),
      SSR: gNum('SSR'),
      SR: gNum('SR'),
      DLR: gNum('DLR'),
      DR: gNum('DR'),
      RSO: gNum('RSO'),
      XRSOF: gNum('XRSOF'),

      FDRBPy: gNum('FDRBPy'),
      FR: gNum('FR'),
      FLF: gNum('FLF'),
      WFFR: gNum('WFFR'),
      VTF: gNum('VTF'),
      FDRTF: gNum('FDRTF'),

      RT_SMP: gNum('RT_SMP'),
      RBP: gNum('RBP'),
      ORC: gNum('ORC'),
      MGP: gNum('MGP'),
      RTWF: gNum('RTWF'),
      RDF: gNum('RDF'),
      MRT: gNum('MRT'),
      RT: gNum('RT'),
      DRTF: gNum('DRTF'),

      SLI: gNum('SLI'),
      SI: gNum('SI'),

      PPCF: gNum('PPCF'),

      // ===== 거래소(Exchange) 제공값 (_ex suffix) =====
      SLR_ex: gNum('SLR'),
      DLR_ex: gNum('DLR'),
      DRD_ex: gNum('DRD'),
      SLRP_ex: gNum('SLRP'),
      DRP_ex: gNum('DRP'),
      FR_ex: gNum('FR'),
      FRP_ex: gNum('FRP'),
      FTP_ex: gNum('FTP'),
      FMC_ex: gNum('FMC'),
      JSLIP_ex: gNum('JSLIP'),
      LSLIP_ex: gNum('LSLIP'),
      RSI_ex: gNum('RSI'),
      DI_ex: gNum('DI'),
      DLIP_ex: gNum('DLIP'),
      XDRESMP_ex: gNum('XDRESMP'),
      PPC_ex: gNum('PPC'),
      TOTAL_ex: gNum('TOTAL'),
      R_TOTAL_ex: gNum('R_TOTAL'),

      // 원본 행 (디버깅용)
      rawRow: row
    };
  });

  return { header: headerRow, data, colMap };
};
