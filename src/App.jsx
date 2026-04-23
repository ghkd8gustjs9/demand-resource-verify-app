import React, { useState, useMemo } from 'react';
import { Calculator, Upload, AlertTriangle, CheckCircle2, XCircle, Download, Filter } from 'lucide-react';
import * as XLSX from 'xlsx';
import { parsePerformance } from './parsers/parsePerformance.js';
import { parseBase } from './parsers/parseBase.js';
import { parseSellerBase, parseSellerPerformance } from './parsers/parseSeller.js';
import { verifyPerformanceRows, aggregatePerformanceResults } from './engine/verifyPerformance.js';
import { num, fmt, round } from './utils/number.js';

const TOLERANCE_DEFAULT = 1;

const FILE_TYPES = {
  PERFORMANCE: 'performance',
  BASE: 'base',
  SELLER_BASE: 'sellerBase',
  SELLER_PERF: 'sellerPerf'
};

export default function App() {
  const [activeTab, setActiveTab] = useState('upload');
  const [files, setFiles] = useState({});
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState(null);
  const [tolerance, setTolerance] = useState(TOLERANCE_DEFAULT);
  const [dragActive, setDragActive] = useState(false);

  // 필터 상태
  const [filterStatus, setFilterStatus] = useState('all'); // all, match, minor, mismatch
  const [filterCategory, setFilterCategory] = useState('all'); // all, SLRP, DRP, Frequency, PlusDR, Penalty
  const [expandedRowIdx, setExpandedRowIdx] = useState(null);

  // 파일 유형 판별
  const detectFileType = (fileName, sheetLength) => {
    const name = fileName.toLowerCase();
    if ((name.includes('판매') && name.includes('기본')) || sheetLength < 10) {
      return FILE_TYPES.SELLER_BASE;
    }
    if (name.includes('판매') && name.includes('실적')) {
      return FILE_TYPES.SELLER_PERF;
    }
    if (name.includes('기본') && sheetLength > 10 && sheetLength < 200) {
      return FILE_TYPES.BASE;
    }
    if (name.includes('실적') || sheetLength > 50000) {
      return FILE_TYPES.PERFORMANCE;
    }
    return null;
  };

  // 파일 선택 처리
  const handleFile = async (file) => {
    if (!file) return;

    setLoading(true);
    setProgress(0);

    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const data = e.target.result;
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });

        const fileType = detectFileType(file.name, sheet.length);

        if (!fileType) {
          alert('파일 유형을 판별할 수 없습니다. 파일명을 확인하세요.');
          setLoading(false);
          return;
        }

        setFiles(prev => ({ ...prev, [fileType]: { file, data: sheet, name: file.name } }));
        setProgress(100);
        setLoading(false);
      };
      reader.readAsArrayBuffer(file);
    } catch (err) {
      alert('파일 읽기 실패: ' + err.message);
      setLoading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  // 검증 실행
  const runVerification = () => {
    if (!files[FILE_TYPES.PERFORMANCE]) {
      alert('최소 실적 정산금 파일을 업로드하세요.');
      return;
    }

    setLoading(true);
    try {
      const perfData = files[FILE_TYPES.PERFORMANCE]?.data;
      const perfParsed = parsePerformance(perfData);

      // 디버깅: 첫 번째 행의 PPC 관련 값 확인
      console.log('=== PPC 디버깅 ===');
      console.log('colMap:', perfParsed.colMap);
      if (perfParsed.data.length > 0) {
        const row0 = perfParsed.data[0];
        console.log('첫 번째 행 원본:', row0.rawRow.slice(85, 95));
        console.log('PPC_ex:', row0.PPC_ex);
        console.log('PPCF:', row0.PPCF);
        console.log('RDF:', row0.RDF);
      }

      const perfVerified = verifyPerformanceRows(perfParsed.data, tolerance);
      const perfAggregated = aggregatePerformanceResults(perfVerified);

      setResults({
        performance: {
          verified: perfVerified,
          aggregated: perfAggregated
        },
        uploadedFiles: Object.keys(files).length
      });
      setActiveTab('results');
      setFilterStatus('all');
      setFilterCategory('all');
    } catch (err) {
      alert('검증 중 오류: ' + err.message);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // 필터링된 결과
  const getFilteredResults = () => {
    if (!results) return [];

    return results.performance.verified.filter(r => {
      // 상태 필터
      if (filterStatus !== 'all' && r.overallStatus !== filterStatus) return false;

      // 카테고리 필터
      if (filterCategory !== 'all') {
        const hasMismatchInCategory = Object.values(r.items).some(
          item => item.status === 'mismatch' && item.category === filterCategory
        );
        if (!hasMismatchInCategory) return false;
      }

      return true;
    });
  };

  // Pivot 테이블 항목 순서
  const ITEM_ORDER = ['SLR','SLRP','FR','FRP','FMC','DLR','DRD','DRP','XDRESMP','SLIP','DI','DLIP','TOTAL','PPC','R.TOTAL'];

  // CSV 다운로드 (Pivot 포맷)
  const downloadResults = () => {
    if (!results) return;

    const filtered = getFilteredResults();

    // Pivot 형식 헤더: 기본 정보 + 각 항목별 (거래소, 계산)
    const header = ['거래일', '시간', '사업자코드', '수요자원코드', '상태'];
    ITEM_ORDER.forEach(item => {
      header.push(`${item}_거래소`);
      header.push(`${item}_계산`);
    });

    const lines = [header.join(',')];

    // 각 행 데이터 (Pivot 형식)
    filtered.forEach(r => {
      const row = [r.거래일, r.시간, r.사업자코드, r.수요자원코드, r.overallStatus];

      ITEM_ORDER.forEach(itemName => {
        const itemResult = r.items[itemName];
        if (itemResult) {
          row.push(round(itemResult.actual, 2));
          row.push(round(itemResult.expected, 2));
        } else {
          row.push('-');
          row.push('-');
        }
      });

      lines.push(row.join(','));
    });

    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dr_verify_${Date.now()}.csv`;
    a.click();
  };

  const filteredResults = getFilteredResults();

  return (
    <div className="min-h-screen bg-stone-50" style={{ fontFamily: "'IBM Plex Sans KR', -apple-system, sans-serif" }}>
      {/* Header */}
      <header className="border-b-2 border-stone-900 bg-white sticky top-0 z-10">
        <div className="max-w-[1600px] mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-stone-900 flex items-center justify-center">
              <Calculator className="w-5 h-5 text-amber-400" strokeWidth={2.5} />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-stone-900">수요반응자원 정산 검증</h1>
              <p className="text-xs text-stone-500 font-mono">별표26 · KPX 전력시장운영규칙</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-stone-600">
            <span>TOL ±</span>
            <input
              type="number"
              value={tolerance}
              onChange={e => setTolerance(parseFloat(e.target.value) || 0)}
              className="w-20 px-2 py-1 border border-stone-300 rounded-none focus:outline-none focus:border-stone-900"
            />
            <span>원</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-[1600px] mx-auto px-6 flex gap-0 border-t border-stone-200">
          {[
            { id: 'upload', label: '01 · 파일 업로드' },
            { id: 'results', label: '02 · 검증 결과', disabled: !results },
          ].map(t => (
            <button
              key={t.id}
              disabled={t.disabled}
              onClick={() => setActiveTab(t.id)}
              className={`px-5 py-3 text-xs font-medium tracking-wide transition-colors ${
                activeTab === t.id
                  ? 'bg-stone-900 text-amber-400'
                  : t.disabled
                  ? 'text-stone-300 cursor-not-allowed'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-6 py-8">
        {activeTab === 'upload' && (
          <div className="grid grid-cols-1 gap-6">
            {/* 파일 업로드 영역 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {[
                { type: FILE_TYPES.PERFORMANCE, title: '수요관리사업자 실적 정산금', size: '(87,767행)' },
                { type: FILE_TYPES.BASE, title: '수요관리사업자 기본 정산금', size: '(86행)' },
                { type: FILE_TYPES.SELLER_BASE, title: '판매사업자 기본 정산금', size: '(3행)' },
                { type: FILE_TYPES.SELLER_PERF, title: '판매사업자 실적 정산금', size: '(410행)' }
              ].map(({ type, title, size }) => (
                <div
                  key={type}
                  onDragOver={e => { e.preventDefault(); setDragActive(true); }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => { e.preventDefault(); setDragActive(false); handleFile(e.dataTransfer.files[0]); }}
                  className={`border-2 border-dashed bg-white p-8 text-center transition-colors ${
                    dragActive ? 'border-amber-500 bg-amber-50' : 'border-stone-300'
                  }`}
                >
                  <Upload className="w-8 h-8 mx-auto mb-3 text-stone-400" strokeWidth={1.5} />
                  <h3 className="text-sm font-semibold text-stone-900 mb-1">{title}</h3>
                  <p className="text-xs text-stone-500 mb-4">{size}</p>
                  <label className="inline-block px-4 py-1.5 bg-stone-900 text-amber-400 text-xs font-medium cursor-pointer hover:bg-stone-800 transition-colors">
                    파일 선택
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
                      className="hidden"
                    />
                  </label>
                  {files[type] && (
                    <div className="mt-3 p-2 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2 justify-center">
                      <CheckCircle2 className="w-3 h-3" />
                      업로드됨
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* 검증 버튼 */}
            <button
              onClick={runVerification}
              disabled={loading || !files[FILE_TYPES.PERFORMANCE]}
              className="w-full py-3 bg-stone-900 text-amber-400 text-xs font-medium hover:bg-stone-800 disabled:bg-stone-300 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? '검증 중...' : files[FILE_TYPES.PERFORMANCE] ? '검증 시작 →' : '최소 1개 파일을 업로드하세요'}
            </button>

            {loading && (
              <div className="p-4 bg-amber-50 border border-amber-200 text-sm text-amber-700">
                파일 읽는 중... {progress}%
              </div>
            )}
          </div>
        )}

        {activeTab === 'results' && results && (
          <div className="space-y-6">
            {/* 통계 카드 */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="bg-white border border-stone-200 p-4">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">총 거래</div>
                <div className="text-2xl font-bold text-stone-900">{results.performance.aggregated.totalRows}</div>
              </div>
              <div className="bg-white border border-stone-200 p-4 border-l-4 border-l-emerald-500">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">일치</div>
                <div className="text-2xl font-bold text-emerald-700">{results.performance.aggregated.byStatus.match}</div>
                <div className="text-[10px] text-stone-500">{results.performance.aggregated.matchRate}%</div>
              </div>
              <div className="bg-white border border-stone-200 p-4 border-l-4 border-l-amber-500">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">미세오차</div>
                <div className="text-2xl font-bold text-amber-700">{results.performance.aggregated.byStatus.minor}</div>
              </div>
              <div className="bg-white border border-stone-200 p-4 border-l-4 border-l-red-500">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">불일치</div>
                <div className="text-2xl font-bold text-red-700">{results.performance.aggregated.byStatus.mismatch}</div>
              </div>
              <div className="bg-white border border-stone-200 p-4 border-l-4 border-l-blue-500">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">불일치 항목</div>
                <div className="text-2xl font-bold text-blue-700">{results.performance.aggregated.totalMismatchCount}</div>
              </div>
            </div>

            {/* 카테고리별 불일치 */}
            <div className="bg-white border border-stone-200 p-4">
              <h3 className="text-sm font-semibold text-stone-900 mb-3">카테고리별 불일치 항목</h3>
              <div className="grid grid-cols-3 md:grid-cols-6 gap-2 text-xs font-mono">
                {Object.entries(results.performance.aggregated.byCategory).map(([cat, count]) => (
                  <div key={cat} className={`p-2 border ${count > 0 ? 'bg-red-50 border-red-300 text-red-700' : 'bg-stone-50 border-stone-300'}`}>
                    <div className="font-semibold">{cat}</div>
                    <div>{count}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 필터 */}
            <div className="bg-white border border-stone-200 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Filter className="w-4 h-4" />
                <h3 className="text-sm font-semibold text-stone-900">필터</h3>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {[
                  { val: 'all', label: '전체' },
                  { val: 'match', label: '일치' },
                  { val: 'minor', label: '미세오차' },
                  { val: 'mismatch', label: '불일치' }
                ].map(f => (
                  <button
                    key={f.val}
                    onClick={() => setFilterStatus(f.val)}
                    className={`px-3 py-1.5 text-xs border transition-colors ${
                      filterStatus === f.val
                        ? 'bg-stone-900 text-amber-400 border-stone-900'
                        : 'bg-white text-stone-700 border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pivot 테이블 */}
            <div className="bg-white border border-stone-200 overflow-x-auto">
              <table className="text-xs border-collapse min-w-full">
                <thead className="bg-stone-100 sticky top-0 z-20">
                  {/* Row 1: 기본 정보 + 항목명 */}
                  <tr className="border-b border-stone-200">
                    <th className="px-2 py-2 text-left font-semibold text-stone-600 sticky left-0 bg-stone-100 z-10 min-w-16 border-r border-stone-300">거래일</th>
                    <th className="px-2 py-2 text-left font-semibold text-stone-600 sticky left-16 bg-stone-100 z-10 min-w-12 border-r border-stone-300">시간</th>
                    <th className="px-2 py-2 text-left font-semibold text-stone-600 sticky left-28 bg-stone-100 z-10 min-w-20 border-r border-stone-300">자원코드</th>
                    <th className="px-2 py-2 text-left font-semibold text-stone-600 sticky left-48 bg-stone-100 z-10 min-w-14 border-r border-stone-300">상태</th>
                    {ITEM_ORDER.map(item => (
                      <th key={item} colSpan={2} className="px-2 py-2 text-center font-semibold text-stone-600 border-r border-stone-200 bg-stone-50 min-w-24">
                        {item}
                      </th>
                    ))}
                  </tr>
                  {/* Row 2: 거래소/계산 */}
                  <tr className="border-b border-stone-200">
                    <th colSpan={4} className="sticky left-0 bg-stone-100 z-10 border-r border-stone-300"></th>
                    {ITEM_ORDER.map(item => (
                      <React.Fragment key={item}>
                        <th className="px-2 py-1 text-center font-normal text-stone-500 border-r border-stone-200 bg-white min-w-12 text-[10px]">거래소</th>
                        <th className="px-2 py-1 text-center font-normal text-stone-500 border-r border-stone-200 bg-white min-w-12 text-[10px]">계산</th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.slice(0, 100).map((r, rIdx) => (
                    <tr
                      key={rIdx}
                      className={`border-b border-stone-100 hover:bg-stone-50 transition-colors ${
                        r.overallStatus === 'mismatch' ? 'bg-red-50 hover:bg-red-100' : r.overallStatus === 'minor' ? 'bg-amber-50 hover:bg-amber-100' : ''
                      }`}
                    >
                      {/* 기본 정보 (sticky left) */}
                      <td className="px-2 py-2 text-stone-600 sticky left-0 z-5 bg-inherit border-r border-stone-200 font-mono min-w-16">{r.거래일}</td>
                      <td className="px-2 py-2 text-stone-600 sticky left-16 z-5 bg-inherit border-r border-stone-200 font-mono min-w-12">{r.시간}</td>
                      <td className="px-2 py-2 text-stone-900 sticky left-28 z-5 bg-inherit border-r border-stone-200 font-mono font-semibold min-w-20">{r.수요자원코드}</td>
                      <td className="px-2 py-2 sticky left-48 z-5 bg-inherit border-r border-stone-200 min-w-14">
                        {r.overallStatus === 'match' && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] rounded"><CheckCircle2 className="w-2.5 h-2.5" /></span>}
                        {r.overallStatus === 'minor' && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[10px] rounded"><AlertTriangle className="w-2.5 h-2.5" /></span>}
                        {r.overallStatus === 'mismatch' && <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-red-100 text-red-700 text-[10px] rounded"><XCircle className="w-2.5 h-2.5" /></span>}
                      </td>

                      {/* 항목별 거래소/계산 값 */}
                      {ITEM_ORDER.map(itemName => {
                        const item = r.items[itemName];
                        if (!item) {
                          return (
                            <React.Fragment key={itemName}>
                              <td className="px-2 py-2 text-center text-stone-400 border-r border-stone-200 min-w-12">-</td>
                              <td className="px-2 py-2 text-center text-stone-400 border-r border-stone-200 min-w-12">-</td>
                            </React.Fragment>
                          );
                        }

                        const cellBgClass = item.status === 'mismatch' ? 'bg-red-100' : item.status === 'minor' ? 'bg-amber-50' : '';
                        const textColorEx = item.displayOnly ? 'text-stone-600' : 'text-stone-900';
                        const textColorCal = item.displayOnly ? 'text-stone-400 italic' : item.status === 'mismatch' ? 'text-red-700 font-semibold' : 'text-stone-900';

                        return (
                          <React.Fragment key={itemName}>
                            <td className={`px-2 py-2 text-right font-mono text-[11px] border-r border-stone-200 min-w-12 ${cellBgClass} ${textColorEx}`}>
                              {fmt(item.actual, 0)}
                            </td>
                            <td className={`px-2 py-2 text-right font-mono text-[11px] border-r border-stone-200 min-w-12 ${cellBgClass} ${textColorCal}`}>
                              {item.displayOnly ? '계산 안 함' : fmt(item.expected, 0)}
                            </td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredResults.length > 100 && (
                <div className="p-3 text-center text-xs text-stone-500 bg-stone-50 border-t">
                  상위 100개 항목만 표시됩니다. CSV 다운로드로 전체 결과를 확인하세요.
                </div>
              )}
            </div>

            {/* 다운로드 버튼 */}
            <button
              onClick={downloadResults}
              className="w-full py-3 bg-stone-900 text-amber-400 text-xs font-medium hover:bg-stone-800 transition-colors flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              현재 필터 결과 CSV 다운로드 (Pivot 형식, {filteredResults.length}개 행)
            </button>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-200 mt-16 py-6 bg-white">
        <div className="max-w-[1600px] mx-auto px-6 text-[10px] font-mono text-stone-400 tracking-wider">
          KPX RULE · ANNEX 26 · DEMAND RESPONSE SETTLEMENT VERIFICATION ENGINE · v0.3 (Pivot Table)
        </div>
      </footer>
    </div>
  );
}
