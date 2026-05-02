import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';

export default function AdminDashboard() {
  const { auth, logout } = useAuth();
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState([]);
  const [totalFiles, setTotalFiles] = useState(0);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [logsRes, statsRes] = await Promise.all([
        api.get('/admin/logs'),
        api.get('/admin/stats'),
      ]);
      setLogs(logsRes.data.logs);
      setStats(statsRes.data.stats);
      setTotalFiles(statsRes.data.totalFiles);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await api.get('/admin/download', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'annotations.zip';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError('Download failed — no annotations yet?');
    } finally {
      setDownloading(false);
    }
  };

  const formatTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString();
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 bg-slate-800 border-b border-slate-700">
        <div>
          <h1 className="text-xl font-bold">Admin Dashboard</h1>
          <p className="text-slate-400 text-sm">NHA Hackathon — PS3 Annotation Tool</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-400 text-sm">
            Signed in as <span className="text-white font-medium">{auth.username}</span>
          </span>
          <button
            onClick={logout}
            className="px-4 py-1.5 bg-slate-700 hover:bg-slate-600 text-sm rounded-lg"
          >
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {error && (
          <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        {/* Stats cards */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Team Progress</h2>
            <button
              onClick={fetchData}
              className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-sm rounded-lg"
            >
              ↻ Refresh
            </button>
          </div>

          {loading ? (
            <div className="text-slate-400 animate-pulse">Loading…</div>
          ) : stats.length === 0 ? (
            <div className="text-slate-500 text-sm">No annotation activity yet.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {stats.map(s => (
                <div key={s.username} className="bg-slate-800 rounded-xl p-4 border border-slate-700">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold">{s.username}</span>
                    <span className="text-sm text-slate-400">{s.annotated}/{s.total}</span>
                  </div>
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-green-500 rounded-full transition-all"
                      style={{ width: `${s.percent}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{s.percent}% complete</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Download button */}
        <section className="flex items-center gap-4">
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="flex items-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white font-bold rounded-xl text-sm transition-colors shadow-lg"
          >
            <span>{downloading ? '⏳' : '📦'}</span>
            {downloading ? 'Preparing ZIP…' : 'Download All Annotations (ZIP)'}
          </button>
          <p className="text-slate-500 text-sm">
            Downloads all JSON and YAML annotation files from every annotator.
          </p>
        </section>

        {/* Activity log table */}
        <section>
          <h2 className="text-lg font-semibold mb-4">
            Activity Log
            <span className="ml-2 text-sm text-slate-400 font-normal">({logs.length} entries)</span>
          </h2>

          {loading ? (
            <div className="text-slate-400 animate-pulse">Loading…</div>
          ) : logs.length === 0 ? (
            <div className="text-slate-500 text-sm">No activity yet.</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-700">
              <table className="w-full text-sm">
                <thead className="bg-slate-800 border-b border-slate-700">
                  <tr>
                    <th className="text-left px-4 py-3 text-slate-300 font-medium">Timestamp</th>
                    <th className="text-left px-4 py-3 text-slate-300 font-medium">Annotator</th>
                    <th className="text-left px-4 py-3 text-slate-300 font-medium">Original File</th>
                    <th className="text-left px-4 py-3 text-slate-300 font-medium">Saved As</th>
                    <th className="text-left px-4 py-3 text-slate-300 font-medium">Category</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log, i) => (
                    <tr
                      key={i}
                      className={`border-b border-slate-800 ${i % 2 === 0 ? 'bg-slate-900' : 'bg-slate-850'}`}
                    >
                      <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                        {formatTime(log.timestamp)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-white">{log.username}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-300">
                        {log.originalFile}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-300">
                        {log.savedAs || <span className="text-slate-600">—</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        <CategoryBadge id={log.categoryId} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function CategoryBadge({ id }) {
  if (!id) return <span className="text-slate-600">—</span>;
  const colorMap = {
    C8: 'bg-amber-900 text-amber-300',
    C10: 'bg-slate-600 text-slate-200',
    SKIPPED: 'bg-red-900 text-red-300',
  };
  const cls = colorMap[id] || 'bg-blue-900 text-blue-300';
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${cls}`}>
      {id}
    </span>
  );
}
