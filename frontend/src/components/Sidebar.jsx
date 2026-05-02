import React from 'react';
import { CATEGORY_COLORS } from './AnnotationCanvas';

const CATEGORIES = [
  { id: 'C1',  label: 'Copy-paste within the same document' },
  { id: 'C2',  label: 'Overwriting on existing text' },
  { id: 'C3',  label: 'Adding new content (text, stamp, signature)' },
  { id: 'C4',  label: 'Removing or erasing text or image' },
  { id: 'C5',  label: 'Merging content from different documents' },
  { id: 'C6',  label: 'Watermark removal' },
  { id: 'C7',  label: 'Irregular spacing between words or characters' },
  { id: 'C8',  label: 'Fully AI-generated document' },
  { id: 'C9',  label: 'Partial AI-generated edits' },
  { id: 'C10', label: 'No Editing/discrepancy Found' },
];

export default function Sidebar({
  activeCategory,
  onSelectCategory,
  isC8,
  isC10,
  annotations,
  selectedBoxId,
  onDeleteSelected,
  onEraseAll,
  onSubmit,
  onSkip,
  submitting,
  progress,
  autoSaveStatus,
}) {
  const handleCategoryClick = (catId) => {
    if (isC8 && catId !== 'C8') return; // C8 locks all others
    if (catId === 'C8' || catId === 'C10') {
      onSelectCategory(catId);
      return;
    }
    // Toggle off if already active
    onSelectCategory(activeCategory === catId ? null : catId);
  };

  return (
    <div className="flex flex-col h-full bg-slate-800 border-l border-slate-700 overflow-y-auto">
      {/* Progress header */}
      <div className="p-4 border-b border-slate-700 bg-slate-900 flex-shrink-0">
        <p className="text-xs text-slate-400 mb-1">Progress</p>
        <p className="text-white font-semibold text-sm">
          {progress.annotated} / {progress.total} documents
        </p>
        <div className="mt-2 h-1.5 bg-slate-700 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-500 rounded-full transition-all"
            style={{ width: `${progress.total ? (progress.annotated / progress.total) * 100 : 0}%` }}
          />
        </div>
        {autoSaveStatus && (
          <p className="text-xs text-slate-500 mt-1 italic">{autoSaveStatus}</p>
        )}
      </div>

      {/* Category buttons C1–C10 */}
      <div className="p-3 border-b border-slate-700">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
          Forgery Category
        </p>
        <div className="space-y-1">
          {CATEGORIES.map(({ id, label }) => {
            const color = CATEGORY_COLORS[id];
            const isActive =
              (id === 'C8' && isC8) ||
              (id === 'C10' && isC10) ||
              (!isC8 && !isC10 && activeCategory === id);
            const isDisabled = isC8 && id !== 'C8';

            return (
              <button
                key={id}
                onClick={() => handleCategoryClick(id)}
                disabled={isDisabled}
                title={`${id}: ${label}`}
                className={`
                  w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all
                  ${isActive ? 'ring-2 ring-white/40 scale-[1.01]' : 'hover:brightness-110'}
                  ${isDisabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}
                `}
                style={{
                  backgroundColor: isActive ? color : `${color}2a`,
                  borderLeft: `3px solid ${color}`,
                }}
              >
                <span style={{ color: isActive ? '#fff' : color, fontWeight: 700, marginRight: 5 }}>
                  {id}
                </span>
                <span className="text-slate-300">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Status banner */}
      {(isC8 || isC10) && (
        <div className={`mx-3 mt-3 px-3 py-2 rounded-lg text-xs font-semibold text-center
          ${isC8
            ? 'bg-amber-900/60 text-amber-300 border border-amber-700'
            : 'bg-slate-600/60 text-slate-300 border border-slate-500'
          }`}>
          {isC8
            ? '⚠ C8 active — drawing disabled, no YAML generated'
            : '✓ C10 active — all boxes cleared, no YAML generated'}
        </div>
      )}

      {/* Box count */}
      {!isC8 && !isC10 && (
        <div className="mx-3 mt-3 px-3 py-2 bg-slate-700 rounded-lg text-xs text-slate-300">
          <span className="font-semibold text-white">{annotations.length}</span>
          {' '}box{annotations.length !== 1 ? 'es' : ''} drawn
          {activeCategory && (
            <span
              className="ml-2 px-1.5 py-0.5 rounded text-xs font-bold"
              style={{ backgroundColor: CATEGORY_COLORS[activeCategory], color: '#fff' }}
            >
              {activeCategory} active
            </span>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="p-3 space-y-2 mt-auto flex-shrink-0">
        <button
          onClick={onDeleteSelected}
          disabled={!selectedBoxId}
          className="w-full py-2 px-3 bg-red-800 hover:bg-red-700 disabled:opacity-30 disabled:cursor-not-allowed text-white text-xs font-medium rounded-lg transition-colors"
        >
          Delete Selected Box
        </button>
        <button
          onClick={onEraseAll}
          disabled={annotations.length === 0 && !isC8 && !isC10}
          className="w-full py-2 px-3 bg-orange-800 hover:bg-orange-700 disabled:opacity-30 disabled:cursor-not-allowed text-white text-xs font-medium rounded-lg transition-colors"
        >
          Erase All Boxes
        </button>
        <button
          onClick={onSkip}
          className="w-full py-2 px-3 bg-slate-600 hover:bg-slate-500 text-slate-300 text-xs font-medium rounded-lg transition-colors"
        >
          Skip Document
        </button>
        <button
          onClick={onSubmit}
          disabled={submitting || (!isC8 && !isC10 && annotations.length === 0)}
          className="w-full py-2.5 px-3 bg-green-600 hover:bg-green-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold rounded-lg transition-colors"
        >
          {submitting ? 'Saving…' : 'Submit Annotation ✓'}
        </button>
      </div>
    </div>
  );
}
