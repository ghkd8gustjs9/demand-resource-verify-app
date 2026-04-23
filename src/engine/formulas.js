// ===== 기본 계산 공식 (별표26 기준) =====

/**
 * 1. 자발적 수요감축 계획감축량 정산 (SLRP)
 * SLRPi,t = SLRi,t × SMPt × 1000 (육지)
 *        = SLRi,t × DA_SMPt × 1000 (제주)
 * SLRi,t = Min{ Max(SRi,t – DLRi,t , 0) , SSRi,t }
 * DLRi,t = Min[Max(DRi,t,0), RSOi,t×1.2] × (1-XRSOF) + Max(DRi,t,0) × XRSOF
 */
export function calcSLRP(row) {
  const SR = row.SR || 0;        // 계획감축량 (MWh)
  const SSR = row.SSR || 0;      // 감축계획량 (MWh)
  const DR = row.DR || 0;        // 의무감축이행량 (MWh)
  const RSO = row.RSO || 0;      // 의무감축요청량 (MWh)
  const XRSOF = row.XRSOF || 0;  // 초과요청 flag
  const SMP = row.SMP || 0;      // 육지 SMP
  const isJeju = row.region === 'jeju';

  const DLR = Math.min(Math.max(DR, 0), RSO * 1.2) * (1 - XRSOF) + Math.max(DR, 0) * XRSOF;
  const SLR = Math.min(Math.max(SR - DLR, 0), SSR);
  const price = isJeju ? (row.DA_SMP || 0) : SMP;
  const SLRP = SLR * price * 1000;

  return { SLR, DLR, SLRP, formula: isJeju ? 'SLR × DA_SMP × 1000' : 'SLR × SMP × 1000' };
}

/**
 * 2. 실시간 의무감축이행량 정산 (DRP)
 * 표준DR/중소형DR (육지):
 *   DRP = [ DLR × {SMP × DRTF + MGP × (1 - DRTF)} × (1-RDF)
 *         + Max(DR,0) × {(RBP_y/MRT) + MGP} × RDF ] × RTWF × 1000
 * 제주DR:
 *   DRP = [ DLR × {RT_SMP × DRTF + MGP × (1-DRTF)} × (1-RDF)
 *         + Max(DR,0) × {(RBP_y/MRT) + MGP} × RDF ] × RTWF × 1000
 * RTWF = 1 + {(60/RT)/10} × RDF
 */
export function calcDRP(row) {
  const DR = row.DR || 0;
  const RSO = row.RSO || 0;
  const XRSOF = row.XRSOF || 0;
  const SMP = row.SMP || 0;       // 육지 SMP
  const RT_SMP = row.RT_SMP || 0; // 제주 실시간 SMP
  const MGP = row.MGP || 0;
  const DRTF = row.DRTF || 0;     // 감축시험 flag
  const RDF = row.RDF || 0;       // 국민DR flag
  const RBP_y = row.RBP || 0;     // 국민DR 연간 기본정산금 단가
  const MRT = row.MRT || 60;      // 최대감축시간
  const RT = row.RT || 60;        // 최소감축준비시간
  const isJeju = row.region === 'jeju';

  const DLR = Math.min(Math.max(DR, 0), RSO * 1.2) * (1 - XRSOF) + Math.max(DR, 0) * XRSOF;
  const RTWF = 1 + ((60 / RT) / 10) * RDF;

  const basePrice = isJeju ? RT_SMP : SMP;
  const nonKDR = DLR * (basePrice * DRTF + MGP * (1 - DRTF)) * (1 - RDF);
  const kDR = Math.max(DR, 0) * ((RBP_y / MRT) + MGP) * RDF;
  const DRP = (nonKDR + kDR) * RTWF * 1000;

  return { DLR, RTWF, DRP };
}

/**
 * 3. 주파수연계 감축량 정산 (FRP)
 * FRP = Max(FR,0) × (1-FDRTF) × (FDRBP_y/BTS) × WFFR × FLF × VTF × 1000
 */
export function calcFRP(row) {
  const FR = row.FR || 0;           // 감축량 (MWh)
  const FDRBP_y = row.FDRBPy || 0;  // 연간 기본정산금 단가
  const BTS = row.BTS || 1;         // 정산기준시간 (1hr)
  const WFFR = row.WFFR || 1;       // 발령횟수 가중치
  const FLF = row.FLF || 1;         // 주파수 수준별 계수
  const VTF = row.VTF || 1;         // 유효거래시간 계수
  const FDRTF = row.FDRTF || 0;     // 감축시험 flag

  const FRP = Math.max(FR, 0) * (1 - FDRTF) * (FDRBP_y / BTS) * WFFR * FLF * VTF * 1000;
  return { FRP };
}

/**
 * 3-다. 주파수연계 감축시험 정산 (FTP)
 * FTP = Max(FR,0) × FDRTF × (FDRBP_y/BTS) × FTCF × 1000
 */
export function calcFTP(row) {
  const FR = row.FR || 0;
  const FDRBP_y = row.FDRBPy || 0;
  const BTS = row.BTS || 1;
  const FTCF = row.FTCF || 0.1;
  const FDRTF = row.FDRTF || 0;

  const FTP = Math.max(FR, 0) * FDRTF * (FDRBP_y / BTS) * FTCF * 1000;
  return { FTP };
}

/**
 * 4-가. 의무감축용량 고정기본정산금 (FBP)
 * 표준/중소형/제주DR:
 *   FBP = Σ(ORC × DRHCF × FPCF) × (1-RDF) × (1-HDRF) × 1000
 * H-표준/H-중소형/H-제주DR:
 *   FBP = Σ(ORC × RCP) × (1-RDF) × HDRF × 1000
 */
export function calcFBP(row) {
  const ORC = row.ORC || 0;      // 의무감축용량 (MW)
  const RCP = row.RCP || 0;      // 기준용량가격
  const RCF = row.RCF || 1;
  const TCF = row.TCF || 1;
  const FPCF = row.FPCF || 1;    // 고정 기본정산금 계수
  const RDF = row.RDF || 0;      // 국민DR flag
  const HDRF = row.HDRF || 0;    // 휴일DR flag

  let FBP;
  if (HDRF === 1) {
    // 휴일DR: 간단한 공식
    FBP = ORC * RCP * (1 - RDF) * HDRF * 1000;
  } else {
    // 표준DR/중소형DR/제주DR
    const DRHCF = RCP * RCF * TCF;
    FBP = ORC * DRHCF * FPCF * (1 - RDF) * (1 - HDRF) * 1000;
  }
  return { FBP };
}

/**
 * 4-나. 의무감축용량 차등기본정산금 (DBP)
 * DBP = Σ{ORC × DRHCF × (DPCF - FPCF)} × (1-RDF) × (1-HDRF) × 1000
 */
export function calcDBP(row) {
  const ORC = row.ORC || 0;
  const RCP = row.RCP || 0;
  const RCF = row.RCF || 1;
  const TCF = row.TCF || 1;
  const FPCF = row.FPCF || 1;
  const DPCF = row.DPCF || 1;
  const RDF = row.RDF || 0;
  const HDRF = row.HDRF || 0;

  const DRHCF = RCP * RCF * TCF;
  const DBP = ORC * DRHCF * (DPCF - FPCF) * (1 - RDF) * (1 - HDRF) * 1000;
  return { DBP, DRHCF };
}

/**
 * 5-가. 자발적 수요감축 미이행 실적위약금 (PPC)
 * 국민DR(RDF=1)은 위약금 없음 → PPC = 0
 * 일반DR(RDF=0):
 *   육지: PPC = {SSR - Min(Max(SR,0), SSR)} × SMP × PPCF × 1000
 *   제주: PPC = {SSR - Min(Max(SR,0), SSR)} × DA_SMP × PPCF × 1000
 */
export function calcPPC(row) {
  const SR = row.SR || 0;
  const SSR = row.SSR || 0;
  const SMP = row.SMP || 0;
  const PPCF = row.PPCF || 1;
  const RDF = row.RDF || 0;  // 국민DR flag (0=일반DR, 1=국민DR)
  const isJeju = row.region === 'jeju';

  // 국민DR은 위약금 없음
  if (RDF === 1) {
    return { PPC: 0, shortfall: 0 };
  }

  const shortfall = SSR - Math.min(Math.max(SR, 0), SSR);
  const price = isJeju ? (row.DA_SMP || 0) : SMP;
  const PPC = shortfall * price * PPCF * 1000;
  return { PPC, shortfall };
}

/**
 * 5-나. 기본위약금 (IBPC) - 월단위
 * IBPC = (Σ DRHCF × BPPCF / (MRT×DRTM)) × Σ DRD × BPCF × (1-RDF) × 1000
 * DRD = Max(RSO × 0.97 - DR, 0)
 */
export function calcIBPC(row) {
  const DRD_sum = row.DRD_sum || 0;       // 거래시간별 의무감축요청미이행량 합
  const DRHCF_sum = row.DRHCF_sum || 0;   // 거래시간별 용량단가 합
  const BPPCF = row.BPPCF || 1;
  const BPCF = row.BPCF || 2;
  const MRT = row.MRT || 60;
  const DRTM = row.DRTM || 12;
  const RDF = row.RDF || 0;

  const rate = (DRHCF_sum * BPPCF) / (MRT * DRTM);
  const IBPC = rate * DRD_sum * BPCF * (1 - RDF) * 1000;
  return { IBPC, rate };
}

/**
 * 7-가. 제주 플러스DR 계획증대량 정산 (JSLIP)
 * SI < SLI × 0.8: JSLIP = Max(SI,0) × JPP × 0.8 × 1000
 * SI ≥ SLI × 0.8: JSLIP = Min[Max(SI,0), SLI×1.2] × JPP × 1000
 */
export function calcJSLIP(row) {
  const SI = row.SI || 0;
  const SLI = row.SLI || 0;
  const JPP = row.JPP || 0;

  let JSLIP;
  if (SI < SLI * 0.8) {
    JSLIP = Math.max(SI, 0) * JPP * 0.8 * 1000;
  } else {
    JSLIP = Math.min(Math.max(SI, 0), SLI * 1.2) * JPP * 1000;
  }
  return { JSLIP };
}

/**
 * 7-나. 육지 플러스DR (LSLIP)
 * 이행률 = SI/SLI
 * <40%: 0
 * 40~100%: RSI × LPP × 이행률 × 1000
 * ≥100%: RSI × LPP × 1000
 * RSI = Min(SI, SLI × 1.2)
 */
export function calcLSLIP(row) {
  const SI = row.SI || 0;
  const SLI = row.SLI || 0;
  const LPP = row.LPP || 50;  // 기본 50원/kWh

  const rate = SLI > 0 ? SI / SLI : 0;
  if (rate < 0.4) return { LSLIP: 0, rate };

  const RSI = Math.min(SI, SLI * 1.2);
  const LSLIP = RSI * LPP * Math.min(1, rate) * 1000;
  return { LSLIP, rate, RSI };
}
