import { calcSLRP, calcDRP, calcFRP, calcFTP, calcJSLIP, calcLSLIP, calcPPC } from './formulas.js';
import { num, round } from '../utils/number.js';

const TOLERANCE_DEFAULT = 1; // 원 단위 허용오차

// 항목 표시 순서
const ITEM_ORDER = ['SLR','SLRP','FR','FRP','FMC','DLR','DRD','DRP','XDRESMP','SLIP','DI','DLIP','TOTAL','PPC','R.TOTAL'];

export const verifyPerformanceRows = (rows, tolerance = TOLERANCE_DEFAULT) => {
  const results = [];

  for (const row of rows) {
    if (!row.수요자원코드) continue; // 빈 행 skip

    // 지역 판별
    const isJeju = String(row.지역).includes('제주');
    const region = isJeju ? 'jeju' : 'land';

    // 기본 정보 + region 추가
    const rowData = { ...row, region };

    // 검증할 항목들
    const items = [];

    // ===== SLR 검증 =====
    if (row.SR !== undefined && row.SSR !== undefined && row.DR !== undefined && row.RSO !== undefined) {
      const slrResult = calcSLRP(rowData);
      items.push({
        name: 'SLR',
        expected: round(slrResult.SLR, 4),
        actual: row.SLR_ex,
        category: 'SLRP',
        desc: 'Min(Max(SR-DLR,0), SSR)',
        displayOnly: false
      });
    }

    // ===== SLRP 검증 =====
    if (row.SR !== undefined && row.SSR !== undefined && row.SMP !== undefined) {
      const slrpResult = calcSLRP(rowData);
      items.push({
        name: 'SLRP',
        expected: round(slrpResult.SLRP, 0),
        actual: row.SLRP_ex,
        category: 'SLRP',
        desc: 'SLR × SMP × 1000',
        displayOnly: false
      });
    }

    // ===== FR (표시 전용) =====
    if (row.FR !== undefined) {
      items.push({
        name: 'FR',
        expected: row.FR_ex,
        actual: row.FR_ex,
        category: 'Frequency',
        desc: '주파수연계 감축량 (거래소 값만 표시)',
        displayOnly: true
      });
    }

    // ===== FRP 검증 =====
    if (row.FR !== undefined && row.FDRBPy !== undefined && row.FDRTF !== undefined) {
      const frpResult = calcFRP(rowData);
      items.push({
        name: 'FRP',
        expected: round(frpResult.FRP, 0),
        actual: row.FRP_ex,
        category: 'Frequency',
        desc: 'Max(FR,0) × (1-FDRTF) × (FDRBP_y/BTS) × WFFR × FLF × VTF × 1000',
        displayOnly: false
      });
    }

    // ===== FMC (pass-through) =====
    if (row.FMC_ex !== undefined) {
      items.push({
        name: 'FMC',
        expected: row.FMC_ex,
        actual: row.FMC_ex,
        category: 'Frequency',
        desc: '주파수연계 수수료 또는 추가정산',
        displayOnly: true
      });
    }

    // ===== DLR 검증 =====
    if (row.DR !== undefined && row.RSO !== undefined && row.XRSOF !== undefined) {
      const drpResult = calcDRP(rowData);
      items.push({
        name: 'DLR',
        expected: round(drpResult.DLR, 4),
        actual: row.DLR_ex,
        category: 'DRP',
        desc: 'Min(Max(DR,0), RSO×1.2) × (1-XRSOF) + Max(DR,0) × XRSOF',
        displayOnly: false
      });
    }

    // ===== DRD 검증 (의무감축요청미이행량) =====
    if (row.RSO !== undefined && row.DR !== undefined) {
      const calcDRD = Math.max(num(row.RSO) * 0.97 - num(row.DR), 0);
      items.push({
        name: 'DRD',
        expected: round(calcDRD, 4),
        actual: row.DRD_ex,
        category: 'DRP',
        desc: 'Max(RSO×0.97-DR, 0)',
        displayOnly: false
      });
    }

    // ===== DRP 검증 =====
    if (row.DR !== undefined && row.RSO !== undefined) {
      const drpResult = calcDRP(rowData);
      items.push({
        name: 'DRP',
        expected: round(drpResult.DRP, 0),
        actual: row.DRP_ex,
        category: 'DRP',
        desc: '[DLR×{SMP×DRTF+MGP×(1-DRTF)}×(1-RDF)+...] × RTWF × 1000',
        displayOnly: false
      });
    }

    // ===== XDRESMP (pass-through) =====
    if (row.XDRESMP_ex !== undefined) {
      items.push({
        name: 'XDRESMP',
        expected: row.XDRESMP_ex,
        actual: row.XDRESMP_ex,
        category: 'Other',
        desc: 'SMP 결정시 제외된 추가정산',
        displayOnly: true
      });
    }

    // ===== SLIP (JSLIP/LSLIP 통합) =====
    if (row.SI !== undefined && row.SLI !== undefined) {
      if (isJeju) {
        const jslipResult = calcJSLIP(rowData);
        items.push({
          name: 'SLIP',
          expected: round(jslipResult.JSLIP, 0),
          actual: row.JSLIP_ex,
          category: 'PlusDR',
          desc: '제주 플러스DR 정산',
          displayOnly: false
        });
      } else {
        const lslipResult = calcLSLIP(rowData);
        items.push({
          name: 'SLIP',
          expected: round(lslipResult.LSLIP, 0),
          actual: row.LSLIP_ex,
          category: 'PlusDR',
          desc: '육지 플러스DR 정산',
          displayOnly: false
        });
      }
    }

    // ===== DI (pass-through) =====
    if (row.DI_ex !== undefined) {
      items.push({
        name: 'DI',
        expected: row.DI_ex,
        actual: row.DI_ex,
        category: 'DemandIncrease',
        desc: '전력수요증대요청이행량',
        displayOnly: true
      });
    }

    // ===== DLIP (pass-through) =====
    if (row.DLIP_ex !== undefined) {
      items.push({
        name: 'DLIP',
        expected: row.DLIP_ex,
        actual: row.DLIP_ex,
        category: 'DemandIncrease',
        desc: '전력수요증대요청이행량 정산',
        displayOnly: true
      });
    }

    // ===== TOTAL (pass-through) =====
    if (row.TOTAL_ex !== undefined) {
      items.push({
        name: 'TOTAL',
        expected: row.TOTAL_ex,
        actual: row.TOTAL_ex,
        category: 'Summary',
        desc: '정산항목 합계',
        displayOnly: true
      });
    }

    // ===== PPC 검증 (미이행 위약금) =====
    // 국민DR(RDF=1)은 위약금 없음, 일반DR(RDF=0)만 검증
    if (row.SR !== undefined && row.SSR !== undefined && row.SMP !== undefined && row.RDF !== undefined && row.RDF !== 1) {
      const ppcResult = calcPPC(rowData);
      items.push({
        name: 'PPC',
        expected: round(ppcResult.PPC, 0),
        actual: row.PPC_ex,
        category: 'Penalty',
        desc: '일반DR 미이행 위약금: {SSR-Min(Max(SR,0),SSR)}×SMP×PPCF×1000',
        displayOnly: false
      });
    }

    // ===== R.TOTAL (pass-through) =====
    if (row.R_TOTAL_ex !== undefined) {
      items.push({
        name: 'R.TOTAL',
        expected: row.R_TOTAL_ex,
        actual: row.R_TOTAL_ex,
        category: 'Summary',
        desc: '조정 및 정산 합계',
        displayOnly: true
      });
    }

    // 각 항목 검증
    const itemResults = {};
    for (const item of items) {
      const diff = item.actual - item.expected;
      const absDiff = Math.abs(diff);
      const relDiff = item.expected !== 0 ? Math.abs(diff) / Math.abs(item.expected) : 0;

      // displayOnly 항목은 항상 match (비교 불필요)
      const status = item.displayOnly
        ? 'match'
        : absDiff <= tolerance
        ? 'match'
        : relDiff < 0.001
        ? 'minor'
        : 'mismatch';

      itemResults[item.name] = {
        expected: item.expected,
        actual: item.actual,
        diff: round(diff, 2),
        relDiff: round(relDiff * 100, 3),
        status,
        category: item.category,
        desc: item.desc,
        displayOnly: item.displayOnly
      };
    }

    results.push({
      거래일: row.거래일,
      시간: row.시간,
      사업자코드: row.사업자코드,
      수요자원코드: row.수요자원코드,
      사업자명: row.사업자명,
      지역: row.지역,
      items: itemResults,
      overallStatus: Object.values(itemResults).some(r => r.status === 'mismatch') ? 'mismatch'
        : Object.values(itemResults).some(r => r.status === 'minor') ? 'minor'
        : 'match',
      mismatchCount: Object.values(itemResults).filter(r => r.status === 'mismatch').length,
      minorCount: Object.values(itemResults).filter(r => r.status === 'minor').length
    });
  }

  return results;
};

export const aggregatePerformanceResults = (verifyResults) => {
  const byOperator = new Map();
  const byCategory = {
    SLRP: 0, DRP: 0, Frequency: 0, PlusDR: 0, DemandIncrease: 0, Penalty: 0, Summary: 0, Other: 0
  };
  const byStatus = {
    match: 0, minor: 0, mismatch: 0
  };

  let totalMismatchCount = 0;
  let totalMinorCount = 0;

  for (const result of verifyResults) {
    // 상태별 집계
    byStatus[result.overallStatus]++;
    totalMismatchCount += result.mismatchCount;
    totalMinorCount += result.minorCount;

    // 카테고리별 집계 (불일치만)
    for (const itemResult of Object.values(result.items)) {
      if (itemResult.status === 'mismatch') {
        const cat = itemResult.category;
        if (byCategory[cat] !== undefined) {
          byCategory[cat]++;
        }
      }
    }

    // 사업자별 집계
    const key_op = result.사업자코드;
    if (!byOperator.has(key_op)) {
      byOperator.set(key_op, {
        사업자명: result.사업자명,
        사업자코드: result.사업자코드,
        matchCount: 0,
        mismatchCount: 0,
        minorCount: 0,
        totalItems: 0
      });
    }

    const op = byOperator.get(key_op);
    if (result.overallStatus === 'mismatch') {
      op.mismatchCount++;
    } else if (result.overallStatus === 'minor') {
      op.minorCount++;
    } else {
      op.matchCount++;
    }
    op.totalItems++;
  }

  return {
    byOperator: Array.from(byOperator.values()),
    byStatus,
    byCategory,
    totalMismatchCount,
    totalMinorCount,
    totalRows: verifyResults.length,
    totalOperators: byOperator.size,
    matchRate: ((verifyResults.filter(r => r.overallStatus === 'match').length / verifyResults.length) * 100).toFixed(1)
  };
};
