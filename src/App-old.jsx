import React, { useState, useRef } from 'react';
import { Calculator, Upload, AlertTriangle, CheckCircle2, XCircle, Download, ChevronDown, ChevronRight } from 'lucide-react';
import * as XLSX from 'xlsx';
import { parsePerformance } from './parsers/parsePerformance.js';
import { parseBase } from './parsers/parseBase.js';
import { parseSellerBase, parseSellerPerformance } from './parsers/parseSeller.js';
import { verifyPerformanceRows, aggregatePerformanceResults } from './engine/verifyPerformance.js';
import { num, fmt, round, pct } from './utils/number.js';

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
  const fileInputRef = useRef(null);

  // 파일 유형 판별
  const detectFileType = (fileName, sheetLength) => {
    const name = fileName.toLowerCase();

    // 판매사업자 기본 정산금 (매우 작음, 3행)
    if ((name.includes('판매') && name.includes('기본')) || sheetLength < 10) {
      return FILE_TYPES.SELLER_BASE;
    }
    // 판매사업자 실적 정산금 (중간, 410행)
    if (name.includes('판매') && name.includes('실적')) {
      return FILE_TYPES.SELLER_PERF;
    }
    // 수요관리사업자 기본 정산금 (86행)
    if (name.includes('기본') && sheetLength > 10 && sheetLength < 200) {
      return FILE_TYPES.BASE;
    }
    // 수요관리사업자 실적 정산금 (87,767행)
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

        // 파일 유형 판별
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
      const baseData = files[FILE_TYPES.BASE]?.data;
      const sellerBaseData = files[FILE_TYPES.SELLER_BASE]?.data;
      const sellerPerfData = files[FILE_TYPES.SELLER_PERF]?.data;

      // 실적 정산금 파싱 및 검증
      const perfParsed = parsePerformance(perfData);
      const perfVerified = verifyPerformanceRows(perfParsed.data, tolerance);
      const perfAggregated = aggregatePerformanceResults(perfVerified);

      // 기본 정산금 파싱 (선택)
      let baseParsed = null;
      if (baseData) {
        baseParsed = parseBase(baseData);
      }

      // 판매사업자 파싱 (선택)
      let sellerBaseParsed = null;
      let sellerPerfParsed = null;
      if (sellerBaseData) {
        sellerBaseParsed = parseSellerBase(sellerBaseData);
      }
      if (sellerPerfData) {
        sellerPerfParsed = parseSellerPerformance(sellerPerfData);
      }

      setResults({
        performance: {
          verified: perfVerified,
          aggregated: perfAggregated
        },
        base: baseParsed ? { data: baseParsed.data } : null,
        sellerBase: sellerBaseParsed ? { data: sellerBaseParsed.data } : null,
        sellerPerf: sellerPerfParsed ? { data: sellerPerfParsed.data } : null,
        uploadedFiles: Object.keys(files).length
      });
      setActiveTab('results');
    } catch (err) {
      alert('검증 중 오류: ' + err.message);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // CSV 다운로드
  const downloadResults = () => {
    if (!results) return;

    const header = ['거래일', '시간', '사업자코드', '수요자원코드', 'SLRP 예상', 'SLRP 실제', 'DRP 예상', 'DRP 실제', '상태'];
    const lines = [header.join(',')];

    results.performance.verified.forEach(r => {
      const slrp = r.items.SLRP;
      const drp = r.items.DRP;
      lines.push([
        r.거래일,
        r.시간,
        r.사업자코드,
        r.수요자원코드,
        round(slrp.expected, 2),
        round(slrp.actual, 2),
        round(drp.expected, 2),
        round(drp.actual, 2),
        r.overallStatus
      ].join(','));
    });

    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dr_verify_${Date.now()}.csv`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-stone-50" style={{ fontFamily: "'IBM Plex Sans KR', -apple-system, sans-serif" }}>
      {/* Header */}
      <header className="border-b-2 border-stone-900 bg-white">
        <div className="max-w-[1400px] mx-auto px-6 py-5 flex items-center justify-between">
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
        <div className="max-w-[1400px] mx-auto px-6 flex gap-0 border-t border-stone-200">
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

      <main className="max-w-[1400px] mx-auto px-6 py-8">
        {activeTab === 'upload' && (
          <div className="grid grid-cols-1 gap-6">
            {/* 파일 업로드 영역 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 수요관리사업자 실적 정산금 */}
              <div
                onDragOver={e => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => { e.preventDefault(); setDragActive(false); handleFile(e.dataTransfer.files[0]); }}
                className={`border-2 border-dashed bg-white p-8 text-center transition-colors ${
                  dragActive ? 'border-amber-500 bg-amber-50' : 'border-stone-300'
                }`}
              >
                <Upload className="w-8 h-8 mx-auto mb-3 text-stone-400" strokeWidth={1.5} />
                <h3 className="text-sm font-semibold text-stone-900 mb-1">수요관리사업자 실적 정산금</h3>
                <p className="text-xs text-stone-500 mb-4">(87,767행)</p>
                <label className="inline-block px-4 py-1.5 bg-stone-900 text-amber-400 text-xs font-medium cursor-pointer hover:bg-stone-800 transition-colors">
                  파일 선택
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
                    className="hidden"
                  />
                </label>
                {files[FILE_TYPES.PERFORMANCE] && (
                  <div className="mt-3 p-2 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2 justify-center">
                    <CheckCircle2 className="w-3 h-3" />
                    업로드됨
                  </div>
                )}
              </div>

              {/* 수요관리사업자 기본 정산금 */}
              <div
                onDragOver={e => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => { e.preventDefault(); setDragActive(false); handleFile(e.dataTransfer.files[0]); }}
                className={`border-2 border-dashed bg-white p-8 text-center transition-colors ${
                  dragActive ? 'border-amber-500 bg-amber-50' : 'border-stone-300'
                }`}
              >
                <Upload className="w-8 h-8 mx-auto mb-3 text-stone-400" strokeWidth={1.5} />
                <h3 className="text-sm font-semibold text-stone-900 mb-1">수요관리사업자 기본 정산금</h3>
                <p className="text-xs text-stone-500 mb-4">(86행, 3중 헤더)</p>
                <label className="inline-block px-4 py-1.5 bg-stone-900 text-amber-400 text-xs font-medium cursor-pointer hover:bg-stone-800 transition-colors">
                  파일 선택
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
                    className="hidden"
                  />
                </label>
                {files[FILE_TYPES.BASE] && (
                  <div className="mt-3 p-2 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2 justify-center">
                    <CheckCircle2 className="w-3 h-3" />
                    업로드됨
                  </div>
                )}
              </div>

              {/* 판매사업자 기본 정산금 */}
              <div
                onDragOver={e => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => { e.preventDefault(); setDragActive(false); handleFile(e.dataTransfer.files[0]); }}
                className={`border-2 border-dashed bg-white p-8 text-center transition-colors ${
                  dragActive ? 'border-amber-500 bg-amber-50' : 'border-stone-300'
                }`}
              >
                <Upload className="w-8 h-8 mx-auto mb-3 text-stone-400" strokeWidth={1.5} />
                <h3 className="text-sm font-semibold text-stone-900 mb-1">판매사업자 기본 정산금</h3>
                <p className="text-xs text-stone-500 mb-4">(3행)</p>
                <label className="inline-block px-4 py-1.5 bg-stone-900 text-amber-400 text-xs font-medium cursor-pointer hover:bg-stone-800 transition-colors">
                  파일 선택
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
                    className="hidden"
                  />
                </label>
                {files[FILE_TYPES.SELLER_BASE] && (
                  <div className="mt-3 p-2 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2 justify-center">
                    <CheckCircle2 className="w-3 h-3" />
                    업로드됨
                  </div>
                )}
              </div>

              {/* 판매사업자 실적 정산금 */}
              <div
                onDragOver={e => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => { e.preventDefault(); setDragActive(false); handleFile(e.dataTransfer.files[0]); }}
                className={`border-2 border-dashed bg-white p-8 text-center transition-colors ${
                  dragActive ? 'border-amber-500 bg-amber-50' : 'border-stone-300'
                }`}
              >
                <Upload className="w-8 h-8 mx-auto mb-3 text-stone-400" strokeWidth={1.5} />
                <h3 className="text-sm font-semibold text-stone-900 mb-1">판매사업자 실적 정산금</h3>
                <p className="text-xs text-stone-500 mb-4">(410행)</p>
                <label className="inline-block px-4 py-1.5 bg-stone-900 text-amber-400 text-xs font-medium cursor-pointer hover:bg-stone-800 transition-colors">
                  파일 선택
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
                    className="hidden"
                  />
                </label>
                {files[FILE_TYPES.SELLER_PERF] && (
                  <div className="mt-3 p-2 bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2 justify-center">
                    <CheckCircle2 className="w-3 h-3" />
                    업로드됨
                  </div>
                )}
              </div>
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
          <div>
            {/* 업로드된 파일 정보 */}
            <div className="bg-stone-100 border border-stone-300 p-4 mb-6">
              <div className="text-xs font-mono text-stone-600">
                <p>📂 업로드된 파일: {results.uploadedFiles}개</p>
                {files[FILE_TYPES.PERFORMANCE] && <p>✓ 수요관리사업자 실적 정산금</p>}
                {files[FILE_TYPES.BASE] && <p>✓ 수요관리사업자 기본 정산금</p>}
                {files[FILE_TYPES.SELLER_BASE] && <p>✓ 판매사업자 기본 정산금</p>}
                {files[FILE_TYPES.SELLER_PERF] && <p>✓ 판매사업자 실적 정산금</p>}
              </div>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
              <div className="bg-white border border-stone-200 p-4">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">총 행</div>
                <div className="text-2xl font-bold text-stone-900">{results.performance.aggregated.totalRows}</div>
              </div>
              <div className="bg-white border border-stone-200 p-4 border-l-4 border-l-emerald-500">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">일치</div>
                <div className="text-2xl font-bold text-emerald-700">
                  {results.performance.verified.filter(r => r.overallStatus === 'match').length}
                </div>
              </div>
              <div className="bg-white border border-stone-200 p-4 border-l-4 border-l-amber-500">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">미세오차</div>
                <div className="text-2xl font-bold text-amber-700">
                  {results.performance.verified.filter(r => r.overallStatus === 'minor').length}
                </div>
              </div>
              <div className="bg-white border border-stone-200 p-4 border-l-4 border-l-red-500">
                <div className="text-[10px] font-mono tracking-wider text-stone-500 mb-1">불일치</div>
                <div className="text-2xl font-bold text-red-700">
                  {results.performance.verified.filter(r => r.overallStatus === 'mismatch').length}
                </div>
              </div>
            </div>

            {/* Export */}
            <div className="mb-6 flex justify-end">
              <button
                onClick={downloadResults}
                className="flex items-center gap-2 px-4 py-2 bg-stone-900 text-amber-400 text-xs font-medium hover:bg-stone-800 transition-colors"
              >
                <Download className="w-3 h-3" />
                CSV 다운로드
              </button>
            </div>

            {/* Table */}
            <div className="bg-white border border-stone-200 overflow-auto">
              <table className="w-full text-xs font-mono">
                <thead className="bg-stone-100 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left text-[10px] font-semibold text-stone-600">거래일</th>
                    <th className="px-3 py-2 text-left text-[10px] font-semibold text-stone-600">시간</th>
                    <th className="px-3 py-2 text-left text-[10px] font-semibold text-stone-600">자원코드</th>
                    <th className="px-3 py-2 text-right text-[10px] font-semibold text-stone-600">SLRP</th>
                    <th className="px-3 py-2 text-right text-[10px] font-semibold text-stone-600">DRP</th>
                    <th className="px-3 py-2 text-left text-[10px] font-semibold text-stone-600">상태</th>
                  </tr>
                </thead>
                <tbody>
                  {results.performance.verified.slice(0, 100).map((r, idx) => (
                    <tr key={idx} className={`border-t border-stone-100 ${r.overallStatus === 'mismatch' ? 'bg-red-50' : ''}`}>
                      <td className="px-3 py-2 text-stone-600">{r.거래일}</td>
                      <td className="px-3 py-2 text-stone-600">{r.시간}</td>
                      <td className="px-3 py-2 text-stone-900">{r.수요자원코드}</td>
                      <td className="px-3 py-2 text-right text-stone-900">
                        {fmt(r.items.SLRP.actual, 0)}
                      </td>
                      <td className="px-3 py-2 text-right text-stone-900">
                        {fmt(r.items.DRP.actual, 0)}
                      </td>
                      <td className="px-3 py-2">
                        {r.overallStatus === 'match' && <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px]"><CheckCircle2 className="w-3 h-3" />일치</span>}
                        {r.overallStatus === 'minor' && <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-700 text-[10px]"><AlertTriangle className="w-3 h-3" />미소</span>}
                        {r.overallStatus === 'mismatch' && <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 text-[10px]"><XCircle className="w-3 h-3" />차이</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {results.performance.verified.length > 100 && (
                <div className="p-3 text-center text-xs text-stone-500 bg-stone-50 border-t">
                  상위 100개만 표시됩니다. CSV 다운로드로 전체 결과를 확인하세요.
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-200 mt-16 py-6">
        <div className="max-w-[1400px] mx-auto px-6 text-[10px] font-mono text-stone-400 tracking-wider">
          KPX RULE · ANNEX 26 · DEMAND RESPONSE SETTLEMENT VERIFICATION ENGINE
        </div>
      </footer>
    </div>
  );
}
