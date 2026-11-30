import React, { useState, useEffect } from 'react';
import { ReportItem, AuditLogItem } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { CheckCircle, Trash2, ArrowLeft, AlertTriangle } from 'lucide-react';
import { api } from '../../lib/api';

interface ModerationDashboardProps {
  onBack: () => void;
}

export const ModerationDashboard: React.FC<ModerationDashboardProps> = ({ onBack }) => {
  const { currentUser } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'reports' | 'audit'>('reports');
  const [actionReason, setActionReason] = useState('');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [repRes, audRes] = await Promise.all([
        api.getAdminReports(),
        api.getAdminAudit(),
      ]);
      setReports(repRes.reports);
      setAuditLogs(audRes.logs);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAction = async (reportId: string, action: string) => {
    setActionError(null);
    try {
      const res = await api.takeModerationAction(reportId, action, actionReason);
      setActionSuccess(res.message);
      setActionReason('');
      await fetchData();
    } catch (err: any) {
      setActionError(err.message || 'Moderation action failed');
    }
  };

  const pendingReports = reports.filter((r) => r.status === 'pending');

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-text)] hover:text-[var(--neu-accent)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Feed</span>
        </button>

        <span className="neu-inset-sm inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[var(--neu-heading)]">
          <span>Moderator Console</span>
          <span className="text-[var(--neu-accent)]">({currentUser?.alias})</span>
        </span>
      </div>

      {actionSuccess && (
        <div className="neu-inset-sm p-3.5 text-[var(--neu-success)] text-xs font-medium flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-2xl bg-[var(--neu-danger-bg)] border border-[var(--neu-danger-border)] text-[var(--neu-danger-strong)] text-xs font-medium">
          {actionError}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="card p-5 space-y-1">
          <span className="text-xs font-medium text-[var(--neu-muted)]">Pending Reports</span>
          <p className="text-3xl font-mono font-bold text-[var(--neu-danger)] tabular-nums">
            {pendingReports.length}
          </p>
        </div>

        <div className="card p-5 space-y-1">
          <span className="text-xs font-medium text-[var(--neu-muted)]">Reviewed Cases</span>
          <p className="text-3xl font-mono font-bold text-[var(--neu-success)] tabular-nums">
            {reports.length - pendingReports.length}
          </p>
        </div>

        <div className="card p-5 space-y-1">
          <span className="text-xs font-medium text-[var(--neu-muted)]">Audit Log Entries</span>
          <p className="text-3xl font-mono font-bold text-[var(--neu-accent-text)] tabular-nums">
            {auditLogs.length}
          </p>
        </div>
      </div>

      {/* Main Panel */}
      <div className="card p-0 overflow-hidden">
        {/* Navigation Tabs */}
        <div className="px-6 py-4 border-b border-[var(--neu-border)] flex items-center justify-between overflow-x-auto no-scrollbar">
          <div
            className="neu-inset-sm p-1.5 inline-flex items-center gap-1 rounded-full text-xs"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'reports'}
              onClick={() => setActiveTab('reports')}
              className={`px-4 py-1.5 rounded-full font-semibold transition-all whitespace-nowrap ${
                activeTab === 'reports'
                  ? 'neu-card-sm text-[var(--neu-accent)]'
                  : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
              }`}
            >
              Incident Reports Queue ({pendingReports.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'audit'}
              onClick={() => setActiveTab('audit')}
              className={`px-4 py-1.5 rounded-full font-semibold transition-all whitespace-nowrap ${
                activeTab === 'audit'
                  ? 'neu-card-sm text-[var(--neu-accent)]'
                  : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
              }`}
            >
              Enforcement Audit Log
            </button>
          </div>
        </div>

        {/* Tab 1: Incident Reports Queue */}
        {activeTab === 'reports' && (
          <div className="p-6">
            {loading ? (
              <div className="py-12 text-center text-xs text-[var(--neu-muted)]">
                Loading incident reports...
              </div>
            ) : pendingReports.length === 0 ? (
              <div className="py-16 text-center text-xs text-[var(--neu-muted)] space-y-2">
                <div className="chip mx-auto">
                  <CheckCircle className="w-5 h-5 text-[var(--neu-success)]" />
                </div>
                <p className="text-base font-bold text-[var(--neu-heading)]">Zero pending reports</p>
                <p>The NIET campus community is in good standing.</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--neu-border)]">
                {pendingReports.map((report) => (
                  <div key={report.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-xs font-bold text-[var(--neu-danger-strong)]">
                          {report.reason}
                        </span>
                        <span className="text-[var(--neu-muted)]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-[var(--neu-muted)]">
                          Target:{' '}
                          <strong className="text-[var(--neu-heading)] font-mono">
                            {report.target_type} ({report.target_id})
                          </strong>
                        </span>
                      </div>
                      <span className="text-xs font-mono text-[var(--neu-muted)]">
                        Reported by {report.reporter_alias} ·{' '}
                        {new Date(report.created_at).toLocaleString()}
                      </span>
                    </div>

                    {report.description && (
                      <p className="inset p-3.5 text-xs text-[var(--neu-heading)] leading-relaxed">
                        "{report.description}"
                      </p>
                    )}

                    {/* Action Controls */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAction(report.id, 'content_removed')}
                        className="neu-btn-danger px-4 py-2 text-xs flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Content</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAction(report.id, 'warning')}
                        className="button px-4 py-2 min-h-[2.25rem] text-xs flex items-center gap-1.5 text-[var(--neu-warn)]"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Issue Warning</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAction(report.id, 'dismissed')}
                        className="button px-4 py-2 min-h-[2.25rem] text-xs"
                      >
                        Dismiss Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Audit Trail */}
        {activeTab === 'audit' && (
          <div className="p-6">
            {auditLogs.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--neu-muted)]">
                No moderation actions recorded yet.
              </div>
            ) : (
              <div className="inset p-2 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--neu-border)] text-[var(--neu-muted)] font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Timestamp</th>
                      <th className="py-2.5 px-3">Moderator</th>
                      <th className="py-2.5 px-3">Action</th>
                      <th className="py-2.5 px-3">Target</th>
                      <th className="py-2.5 px-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--neu-border)]/50">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[var(--neu-hover)] transition-colors">
                        <td className="py-2.5 px-3 font-mono text-[var(--neu-muted)] whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[var(--neu-heading)] whitespace-nowrap">
                          {log.actor_alias || 'System'}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[var(--neu-accent-text)] whitespace-nowrap">
                          {log.action_type}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[var(--neu-text)] whitespace-nowrap">
                          {log.target_type}: {log.target_id}
                        </td>
                        <td className="py-2.5 px-3 text-[var(--neu-heading)]">{log.details || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
