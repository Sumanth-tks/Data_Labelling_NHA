import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import AnnotationCanvas from './AnnotationCanvas';
import Sidebar from './Sidebar';
import BoxMetadataModal from './BoxMetadataModal';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// Categories that require extra metadata per drawn box
const META_CATEGORIES = new Set(['C3', 'C5', 'C7', 'C9']);

function buildCategoryId(annotations) {
  if (annotations.length === 0) return '';
  const counts = {};
  annotations.forEach(b => { counts[b.category] = (counts[b.category] || 0) + 1; });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([cat]) => cat)
    .join('||');
}

async function renderPDFPage(pdfDoc, pageNum) {
  const page = await pdfDoc.getPage(pageNum);
  const viewport = page.getViewport({ scale: 1.5 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    width: viewport.width,
    height: viewport.height,
  };
}

export default function AnnotatorView() {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();

  // ── File list & navigation ────────────────────────────────────────────────
  const [fileList, setFileList] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [allDone, setAllDone] = useState(false);
  const [error, setError] = useState('');

  // ── Current document state ────────────────────────────────────────────────
  const [docInfo, setDocInfo] = useState(null);
  const pdfDocRef = useRef(null);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfRendering, setPdfRendering] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [originalSize, setOriginalSize] = useState({ width: 0, height: 0 });

  // ── Annotation state ──────────────────────────────────────────────────────
  const [annotations, setAnnotations] = useState([]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [isC8, setIsC8] = useState(false);
  const [isC10, setIsC10] = useState(false);
  const [selectedBoxId, setSelectedBoxId] = useState(null);

  // ── Metadata modal (C3/C5/C7/C9) ─────────────────────────────────────────
  const [pendingBox, setPendingBox] = useState(null);

  // ── Progress & UI state ───────────────────────────────────────────────────
  const [progress, setProgress] = useState({ annotated: 0, total: 0 });
  const [submitting, setSubmitting] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState('');

  // ── Refs for auto-save (avoid stale closures) ─────────────────────────────
  const stateRef = useRef({});
  useEffect(() => {
    stateRef.current = {
      docInfo, annotations, isC8, isC10, activeCategory,
      currentPage, pdfTotalPages,
    };
  });

  // ── Load file list on mount ───────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/documents/list');
        const { files, firstUncompletedIndex } = res.data;
        setFileList(files);
        setProgress({ annotated: files.filter(f => f.isCompleted).length, total: files.length });
        if (files.length === 0) { setAllDone(true); setLoading(false); return; }
        const startIdx = Math.min(firstUncompletedIndex, files.length - 1);
        setCurrentIndex(startIdx);
        await loadFile(files[startIdx]);
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to load file list');
      } finally {
        setLoading(false);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load a specific file entry ────────────────────────────────────────────
  const resetAnnotationState = () => {
    setAnnotations([]);
    setActiveCategory(null);
    setIsC8(false);
    setIsC10(false);
    setSelectedBoxId(null);
    setPendingBox(null);
    setImageUrl('');
    pdfDocRef.current = null;
    setPdfTotalPages(0);
    setCurrentPage(1);
  };

  const loadFile = async (fileEntry) => {
    resetAnnotationState();
    setDocInfo(fileEntry);
    if (fileEntry.isPDF) {
      await loadPDF(fileEntry.url);
    } else {
      await loadImage(fileEntry.url);
    }
  };

  const loadImage = (url) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        setOriginalSize({ width: img.naturalWidth, height: img.naturalHeight });
        setImageUrl(url);
        resolve();
      };
      img.onerror = reject;
      img.src = url;
    });

  const loadPDF = async (url) => {
    setPdfRendering(true);
    const pdfDoc = await pdfjsLib.getDocument(url).promise;
    pdfDocRef.current = pdfDoc;
    setPdfTotalPages(pdfDoc.numPages);
    setCurrentPage(1);
    const { dataUrl, width, height } = await renderPDFPage(pdfDoc, 1);
    setOriginalSize({ width, height });
    setImageUrl(dataUrl);
    setPdfRendering(false);
  };

  const renderPage = async (pageNum) => {
    if (!pdfDocRef.current) return;
    setPdfRendering(true);
    const { dataUrl, width, height } = await renderPDFPage(pdfDocRef.current, pageNum);
    setOriginalSize({ width, height });
    setImageUrl(dataUrl);
    setPdfRendering(false);
  };

  const goToPDFPage = async (pageNum) => {
    if (!pdfDocRef.current || pageNum < 1 || pageNum > pdfTotalPages) return;
    setAnnotations([]);
    setActiveCategory(null);
    setIsC8(false);
    setIsC10(false);
    setSelectedBoxId(null);
    setCurrentPage(pageNum);
    await renderPage(pageNum);
  };

  // ── Document navigation ───────────────────────────────────────────────────
  const navigateTo = useCallback(async (newIndex) => {
    if (newIndex < 0 || newIndex >= fileList.length) return;
    setError('');
    setCurrentIndex(newIndex);
    setLoading(true);
    try {
      await loadFile(fileList[newIndex]);
    } catch (err) {
      setError('Failed to load document');
    } finally {
      setLoading(false);
    }
  }, [fileList]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Category selection ────────────────────────────────────────────────────
  const handleSelectCategory = (cat) => {
    if (cat === 'C8') {
      setAnnotations([]);
      setIsC8(true);
      setIsC10(false);
      setActiveCategory('C8');
      setSelectedBoxId(null);
      setPendingBox(null);
    } else if (cat === 'C10') {
      setAnnotations([]);
      setIsC8(false);
      setIsC10(true);
      setActiveCategory('C10');
      setSelectedBoxId(null);
      setPendingBox(null);
    } else {
      setIsC8(false);
      setIsC10(false);
      setActiveCategory(cat);
    }
  };

  // ── Box drawing with metadata modal ──────────────────────────────────────
  const handleAnnotationsChange = (newAnnotations) => {
    if (newAnnotations.length > annotations.length) {
      const newBox = newAnnotations[newAnnotations.length - 1];
      if (META_CATEGORIES.has(newBox.category)) {
        // Hold the box pending metadata confirmation
        setPendingBox(newBox);
        // Don't commit it yet
        return;
      }
    }
    setAnnotations(newAnnotations);
  };

  const handleMetaConfirm = (meta) => {
    const finalBox = { ...pendingBox, ...meta };
    setAnnotations(prev => [...prev, finalBox]);
    setPendingBox(null);
  };

  const handleMetaCancel = () => {
    setPendingBox(null); // discard the drawn box
  };

  // ── Erase / delete ────────────────────────────────────────────────────────
  const handleEraseAll = () => {
    setAnnotations([]);
    setIsC8(false);
    setIsC10(false);
    setActiveCategory(null);
    setSelectedBoxId(null);
  };

  const handleDeleteSelected = () => {
    if (!selectedBoxId) return;
    setAnnotations(prev => prev.filter(b => b.id !== selectedBoxId));
    setSelectedBoxId(null);
  };

  // ── Build save payload ────────────────────────────────────────────────────
  const buildSavePayload = (s, isComplete) => {
    const { docInfo, annotations, isC8, isC10, currentPage, pdfTotalPages } = s;
    if (!docInfo) return null;
    const baseName = docInfo.filename.replace(/\.[^.]+$/, '');
    const pageFilename = docInfo.isPDF
      ? `${baseName}_page_${currentPage}.jpg`
      : docInfo.filename;
    const categoryId = isC8 ? 'C8' : isC10 ? 'C10' : buildCategoryId(annotations);
    return {
      originalFilename: docInfo.filename,
      pageFilename,
      isComplete,
      annotations: isC8 || isC10 ? [] : annotations,
      categoryId,
      isC8,
      isC10,
    };
  };

  // ── Submit annotation ─────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!docInfo) return;
    setSubmitting(true);
    try {
      const isLastPage = !docInfo.isPDF || currentPage === pdfTotalPages;
      const payload = buildSavePayload(
        { docInfo, annotations, isC8, isC10, currentPage, pdfTotalPages },
        isLastPage,
      );
      await api.post('/documents/save', payload);

      if (docInfo.isPDF && currentPage < pdfTotalPages) {
        await goToPDFPage(currentPage + 1);
      } else {
        // Mark complete locally and advance to next uncompleted
        const updated = fileList.map((f, i) =>
          i === currentIndex ? { ...f, isCompleted: true } : f
        );
        setFileList(updated);
        setProgress(p => ({ ...p, annotated: p.annotated + 1 }));
        const nextIdx = updated.findIndex((f, i) => i > currentIndex && !f.isCompleted);
        if (nextIdx === -1) {
          const anyLeft = updated.findIndex(f => !f.isCompleted);
          if (anyLeft === -1) {
            setAllDone(true);
          } else {
            await navigateTo(anyLeft);
          }
        } else {
          await navigateTo(nextIdx);
        }
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save annotation');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Skip document ─────────────────────────────────────────────────────────
  const handleSkip = async () => {
    if (!docInfo) return;
    try {
      await api.post('/documents/skip', { filename: docInfo.filename });
      const updated = fileList.map((f, i) =>
        i === currentIndex ? { ...f, isCompleted: true } : f
      );
      setFileList(updated);
      const nextIdx = updated.findIndex((f, i) => i > currentIndex && !f.isCompleted);
      await navigateTo(nextIdx !== -1 ? nextIdx : currentIndex + 1);
    } catch {
      setError('Failed to skip document');
    }
  };

  // ── Auto-save every 30 seconds ────────────────────────────────────────────
  useEffect(() => {
    const interval = setInterval(async () => {
      const s = stateRef.current;
      if (!s.docInfo || submitting) return;
      if (!s.isC8 && !s.isC10 && s.annotations.length === 0) return;

      const payload = buildSavePayload(s, false);
      if (!payload) return;
      try {
        await api.post('/documents/save', payload);
        setAutoSaveStatus(`Auto-saved at ${new Date().toLocaleTimeString()}`);
      } catch {
        // silent fail
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-slate-300 text-lg animate-pulse">Loading document…</div>
      </div>
    );
  }

  if (allDone) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-4">🎉</div>
          <h2 className="text-2xl font-bold text-white mb-2">All Done!</h2>
          <p className="text-slate-400">All {progress.total} documents annotated.</p>
          <button
            onClick={logout}
            className="mt-6 px-6 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg"
          >
            Log Out
          </button>
        </div>
      </div>
    );
  }

  const completedCount = fileList.filter(f => f.isCompleted).length;

  return (
    <div className="flex flex-col h-screen bg-slate-900 overflow-hidden">
      {/* Metadata modal overlay */}
      {pendingBox && (
        <BoxMetadataModal
          category={pendingBox.category}
          onConfirm={handleMetaConfirm}
          onCancel={handleMetaCancel}
        />
      )}

      {/* Top bar */}
      <header className="flex items-center justify-between px-4 py-2 bg-slate-800 border-b border-slate-700 flex-shrink-0 gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-white font-bold text-sm whitespace-nowrap">NHA PS-3</span>
          {docInfo && (
            <span className="px-2 py-0.5 bg-slate-700 rounded text-xs text-slate-300 font-mono truncate max-w-xs">
              {docInfo.filename}
              {docInfo.isPDF && ` — page ${currentPage}/${pdfTotalPages}`}
            </span>
          )}
          {/* Doc navigation */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => navigateTo(currentIndex - 1)}
              disabled={currentIndex <= 0}
              className="px-2 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-30 text-white text-xs rounded"
              title="Previous document"
            >
              ◀ Prev
            </button>
            <span className="text-slate-400 text-xs whitespace-nowrap">
              {currentIndex + 1} / {fileList.length}
              {fileList[currentIndex]?.isCompleted && (
                <span className="ml-1 text-green-400">✓</span>
              )}
            </span>
            <button
              onClick={() => navigateTo(currentIndex + 1)}
              disabled={currentIndex >= fileList.length - 1}
              className="px-2 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-30 text-white text-xs rounded"
              title="Next document"
            >
              Next ▶
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <span className="text-slate-400 text-xs">
            {completedCount}/{fileList.length} done ·{' '}
            <span className="text-white">{auth.username}</span>
          </span>
          <button
            onClick={logout}
            className="px-3 py-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg"
          >
            Logout
          </button>
        </div>
      </header>

      {error && (
        <div className="mx-4 mt-2 px-4 py-2 bg-red-900/50 border border-red-700 text-red-300 text-sm rounded-lg flex-shrink-0">
          {error}
          <button className="ml-3 underline text-xs" onClick={() => setError('')}>dismiss</button>
        </div>
      )}

      {/* Main layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Canvas area */}
        <div className="flex flex-col flex-1 overflow-auto p-3 gap-2" style={{ width: '75%' }}>
          {/* PDF page navigation */}
          {docInfo?.isPDF && pdfTotalPages > 1 && (
            <div className="flex items-center gap-3 flex-shrink-0">
              <button
                onClick={() => goToPDFPage(currentPage - 1)}
                disabled={currentPage <= 1 || pdfRendering}
                className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white text-sm rounded-lg"
              >
                ← Prev Page
              </button>
              <span className="text-slate-300 text-sm">
                Page {currentPage} of {pdfTotalPages}
              </span>
              <button
                onClick={() => goToPDFPage(currentPage + 1)}
                disabled={currentPage >= pdfTotalPages || pdfRendering}
                className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white text-sm rounded-lg"
              >
                Next Page →
              </button>
              <span className="text-xs text-slate-500">
                (Submit each page individually)
              </span>
            </div>
          )}

          {pdfRendering ? (
            <div className="flex-1 flex items-center justify-center text-slate-400 animate-pulse">
              Rendering PDF page…
            </div>
          ) : (
            <AnnotationCanvas
              imageUrl={imageUrl}
              originalWidth={originalSize.width}
              originalHeight={originalSize.height}
              annotations={annotations}
              onAnnotationsChange={handleAnnotationsChange}
              activeCategory={isC8 || isC10 ? null : activeCategory}
              isC8={isC8}
              isC10={isC10}
              selectedBoxId={selectedBoxId}
              onSelectBox={setSelectedBoxId}
            />
          )}
        </div>

        {/* Sidebar */}
        <div className="flex-shrink-0 overflow-hidden" style={{ width: '25%', minWidth: 230, maxWidth: 330 }}>
          <Sidebar
            activeCategory={activeCategory}
            onSelectCategory={handleSelectCategory}
            isC8={isC8}
            isC10={isC10}
            annotations={annotations}
            selectedBoxId={selectedBoxId}
            onDeleteSelected={handleDeleteSelected}
            onEraseAll={handleEraseAll}
            onSubmit={handleSubmit}
            onSkip={handleSkip}
            submitting={submitting}
            progress={{ annotated: completedCount, total: fileList.length }}
            autoSaveStatus={autoSaveStatus}
          />
        </div>
      </div>
    </div>
  );
}
