import * as XLSX from 'xlsx';

export const FILE_TYPES = {
  PERFORMANCE_SETTLEMENT: 'performanceSettlement', // 실적 정산금
  BASE_SETTLEMENT: 'baseSettlement', // 기본 정산금
  PRICE_TABLE: 'priceTable', // 기본정산금 단가
  DR_RESOURCE: 'drResource', // 수요반응자원 정보
  UNKNOWN: 'unknown'
};

// 파일 자동 판별
export const detectFileType = (file) => {
  const name = file.name.toLowerCase();

  if (name.includes('실적') || name.includes('실명') || name.includes('performance')) {
    return FILE_TYPES.PERFORMANCE_SETTLEMENT;
  }
  if (name.includes('기본') && (name.includes('정산금') || name.includes('settlement'))) {
    return FILE_TYPES.BASE_SETTLEMENT;
  }
  if (name.includes('단가') || name.includes('price') || name.includes('정산금') && name.includes('단가')) {
    return FILE_TYPES.PRICE_TABLE;
  }
  if (name.includes('자원') || name.includes('정보') || name.includes('resource')) {
    return FILE_TYPES.DR_RESOURCE;
  }

  return FILE_TYPES.UNKNOWN;
};

// 파일 읽기
export const readExcelFile = async (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target.result;
        const workbook = XLSX.read(data, { type: 'array' });
        resolve(workbook);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('파일 읽기 실패'));
    reader.readAsArrayBuffer(file);
  });
};

// 시트를 배열로 변환
export const sheetToArray = (workbook, sheetName) => {
  const ws = workbook.Sheets[sheetName];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
};
