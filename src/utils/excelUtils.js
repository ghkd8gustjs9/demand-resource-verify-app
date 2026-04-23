// Excel 파일의 시트명 추출
export const getSheetNames = (workbook) => {
  return workbook.SheetNames || [];
};

// 특정 시트를 JSON으로 변환 (header:1 = 배열 형식)
export const sheetToArray = (workbook, sheetName) => {
  const ws = workbook.Sheets[sheetName];
  if (!ws) return [];

  const range = ws['!ref'];
  if (!range) return [];

  // XLSX 라이브러리의 utils.sheet_to_json 사용
  // header:1 옵션으로 배열 형식 반환
  const XLSX = require('xlsx');
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
};

// 다중 행 헤더 처리: carry-forward로 병합 셀 값 채우기
export const carryForwardHeaders = (rows, headerRowCount = 1) => {
  if (rows.length < headerRowCount) return rows;

  const result = rows.map(r => [...r]); // deep copy

  // 각 컬럼마다 carry-forward
  const colCount = Math.max(...result.map(r => r.length));
  for (let col = 0; col < colCount; col++) {
    let lastValue = '';
    for (let row = 0; row < headerRowCount; row++) {
      if (result[row] && result[row][col]) {
        lastValue = result[row][col];
      } else if (result[row]) {
        result[row][col] = lastValue;
      }
    }
  }

  return result;
};

// 컬럼 인덱스 찾기 (헤더 행에서 특정 값 검색)
export const findColumnIndex = (headerRow, searchValue, caseInsensitive = true) => {
  if (!headerRow) return -1;
  const search = caseInsensitive ? String(searchValue).toLowerCase().trim() : String(searchValue).trim();

  for (let i = 0; i < headerRow.length; i++) {
    const val = caseInsensitive ? String(headerRow[i]).toLowerCase().trim() : String(headerRow[i]).trim();
    if (val === search) return i;
  }
  return -1;
};

// 여러 컬럼 인덱스 한 번에 찾기
export const findColumnIndices = (headerRow, searchValues, caseInsensitive = true) => {
  const result = {};
  for (const key of searchValues) {
    result[key] = findColumnIndex(headerRow, key, caseInsensitive);
  }
  return result;
};

// 행에서 값 추출 (컬럼 인덱스 기반)
export const extractRowValues = (row, columnMap) => {
  const result = {};
  for (const [key, idx] of Object.entries(columnMap)) {
    result[key] = idx >= 0 && idx < row.length ? row[idx] : undefined;
  }
  return result;
};
