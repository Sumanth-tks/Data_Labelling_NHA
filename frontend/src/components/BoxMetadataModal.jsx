import React, { useState } from 'react';

const C3_TYPES = ['text', 'signature', 'stamp'];
const C5_TYPES = ['body', 'header', 'footer'];
const C9_TYPES = ['name', 'date', 'amount', 'other'];

export default function BoxMetadataModal({ category, onConfirm, onCancel }) {
  const [c3Type, setC3Type] = useState('text');
  const [c5Type, setC5Type] = useState('body');
  const [c5Body, setC5Body] = useState('other');
  const [c5Header, setC5Header] = useState('other');
  const [c7Factor, setC7Factor] = useState('1.10');
  const [c9Type, setC9Type] = useState('amount');
  const [c9New, setC9New] = useState('');
  const [c9Old, setC9Old] = useState('');

  const handleConfirm = () => {
    if (category === 'C3') {
      onConfirm({ type: c3Type });
    } else if (category === 'C5') {
      onConfirm({ type: c5Type, body_source: c5Body || 'other', header_source: c5Header || 'other' });
    } else if (category === 'C7') {
      const factor = parseFloat(c7Factor);
      onConfirm({ stretch_factor: isNaN(factor) ? 1.0 : factor });
    } else if (category === 'C9') {
      onConfirm({ type: c9Type, new: c9New, old: c9Old });
    }
  };

  const title = {
    C3: 'C3 — What was added?',
    C5: 'C5 — Merged content details',
    C7: 'C7 — Spacing stretch factor',
    C9: 'C9 — What was changed?',
  }[category] || 'Extra details';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <div className="bg-slate-800 border border-slate-600 rounded-xl shadow-2xl p-6 w-full max-w-sm">
        <h3 className="text-white font-bold text-lg mb-4">{title}</h3>

        {category === 'C3' && (
          <div className="space-y-3">
            <label className="block text-sm text-slate-300">Content type</label>
            <div className="flex gap-2">
              {C3_TYPES.map(t => (
                <button
                  key={t}
                  onClick={() => setC3Type(t)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
                    c3Type === t
                      ? 'bg-yellow-500 text-black'
                      : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}

        {category === 'C5' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Body source filename (or "other")</label>
              <input
                value={c5Body}
                onChange={e => setC5Body(e.target.value)}
                placeholder="e.g. doc_page_3.jpg or other"
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Header source filename (or "other")</label>
              <input
                value={c5Header}
                onChange={e => setC5Header(e.target.value)}
                placeholder="e.g. doc_page_1.jpg or other"
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Region type</label>
              <div className="flex gap-2">
                {C5_TYPES.map(t => (
                  <button
                    key={t}
                    onClick={() => setC5Type(t)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
                      c5Type === t
                        ? 'bg-blue-500 text-white'
                        : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {category === 'C7' && (
          <div className="space-y-3">
            <label className="block text-sm text-slate-300">
              Stretch factor <span className="text-slate-500 text-xs">(e.g. 1.11 = 11% wider spacing)</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0.5"
              max="3.0"
              value={c7Factor}
              onChange={e => setC7Factor(e.target.value)}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>
        )}

        {category === 'C9' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Field type</label>
              <div className="flex flex-wrap gap-2">
                {C9_TYPES.map(t => (
                  <button
                    key={t}
                    onClick={() => setC9Type(t)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium capitalize transition-colors ${
                      c9Type === t
                        ? 'bg-teal-500 text-white'
                        : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">New value (after edit)</label>
              <input
                value={c9New}
                onChange={e => setC9New(e.target.value)}
                placeholder="e.g. 65,430.00"
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Old value (original)</label>
              <input
                value={c9Old}
                onChange={e => setC9Old(e.target.value)}
                placeholder="e.g. 397,502.00"
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        )}

        <div className="flex gap-3 mt-6">
          <button
            onClick={onCancel}
            className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm font-medium rounded-lg transition-colors"
          >
            Cancel (discard box)
          </button>
          <button
            onClick={handleConfirm}
            className="flex-1 py-2 bg-green-600 hover:bg-green-500 text-white text-sm font-bold rounded-lg transition-colors"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}
