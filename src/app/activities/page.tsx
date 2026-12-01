'use client';

import React, { Suspense, useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import LoadError from '@/components/ui/LoadError';
import AppShell from '@/components/layout/AppShell';
import Link from 'next/link';
import {
  CalendarCheck,
  Clock,
  ShieldAlert,
  CheckCircle,
  AlertCircle,
  Calendar,
  Check,
  CalendarClock,
} from 'lucide-react';
import { formatDateTime, humanize, stageLabel, TIMEZONE } from '@/lib/utils';
import CompleteTaskModal from '@/components/modals/CompleteTaskModal';
import RescheduleTaskModal from '@/components/modals/RescheduleTaskModal';
import { useRecordFilters } from '@/components/ui/RecordFilter';
import RecordSearch from '@/components/ui/RecordSearch';
import { EMPTY_FILTERS, presetFilters } from '@/lib/recordFilters';

const HISTORY_KINDS = [
  { value: '', label: 'Everything', badge: '', style: '' },
  { value: 'CALL', label: 'Calls & visits', badge: 'Call / visit', style: 'bg-sky-50 text-sky-700' },
  { value: 'FOLLOW_UP', label: 'Follow-ups set', badge: 'Follow-up set', style: 'bg-indigo-50 text-indigo-700' },
  { value: 'RESCHEDULE', label: 'Reschedules', badge: 'Rescheduled', style: 'bg-amber-100 text-amber-800' },
  { value: 'DONE', label: 'Follow-ups done', badge: 'Follow-up closed', style: 'bg-emerald-50 text-emerald-700' },
  { value: 'CHANGE', label: 'Other changes', badge: 'Change', style: 'bg-violet-50 text-violet-700' },
];

export default function ActivitiesPage() {
  return <Suspense fallback={<AppShell><p className="p-6 text-xs text-slate-500">Loading follow-ups…</p></AppShell>}><ActivitiesContent /></Suspense>;
}

function ActivitiesContent() {
  const searchParams = useSearchParams();
  const requestedView = searchParams.get('view');
  const [activeTab, setActiveTab] = useState<'tasks' | 'missing' | 'activities'>(requestedView === 'missing_action' ? 'missing' : 'tasks');

  const [tasks, setTasks] = useState<any[]>([]);
  const [missingEnquiries, setMissingEnquiries] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const taskFilter = useRecordFilters(tasks);
  // Activity history: every call, follow-up, reschedule and change; narrowed by kind here
  const [historyKind, setHistoryKind] = useState<string>('');
  const historyRows = useMemo(() => (historyKind ? activities.filter((a) => a.kind === historyKind) : activities), [activities, historyKind]);
  const activityFilter = useRecordFilters(historyRows);
  const missingFilter = useRecordFilters(missingEnquiries);
  useEffect(() => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date());
    let preset = EMPTY_FILTERS;
    if (requestedView === 'overdue') preset = presetFilters('followUpTiming', 'text', 'equals', 'OVERDUE');
    if (requestedView === 'completed') preset = presetFilters('status', 'text', 'equals', 'COMPLETED');
    if (requestedView === 'today' || requestedView === 'upcoming') {
      preset = { mode: 'all', rules: [
        ...presetFilters('status', 'text', 'equals', 'PENDING').rules,
        ...presetFilters('dueDateTime', 'date', requestedView === 'today' ? 'equals' : 'gt', today).rules,
      ] };
    }
    taskFilter.onChange(preset);
    setActiveTab(requestedView === 'missing_action' ? 'missing' : 'tasks');
  }, [requestedView]);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => { fetch('/api/auth/me').then(r => r.json()).then(data => { setUserRole(data.user?.role || null); setUserId(data.user?.id || null); }).catch(() => {}); }, []);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Selected task for complete or reschedule
  const [selectedTaskForComplete, setSelectedTaskForComplete] = useState<any>(null);
  const [selectedTaskForReschedule, setSelectedTaskForReschedule] = useState<any>(null);

  async function loadTasks() {
    setLoadError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/tasks?view=all');
      if (!res.ok) throw new Error(`Unable to load records (${res.status}). Please try again.`);
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks || []);
        setMissingEnquiries(data.missingActionEnquiries || []);
      }
    } catch (error: any) { setLoadError(error.message || 'Connection failed. Please try again.'); }
    setLoading(false);
  }

  async function loadActivities() {
    setLoadError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/activities/history');
      if (!res.ok) throw new Error(`Unable to load records (${res.status}). Please try again.`);
      if (res.ok) {
        const data = await res.json();
        setActivities(data.history || []);
      }
    } catch (error: any) { setLoadError(error.message || 'Connection failed. Please try again.'); }
    setLoading(false);
  }

  useEffect(() => {
    if (activeTab !== 'activities') {
      loadTasks();
    } else {
      loadActivities();
    }
  }, [activeTab]);

  return (
    <AppShell>
      <div className="space-y-5">
        <LoadError message={loadError} onRetry={() => activeTab === 'activities' ? loadActivities() : loadTasks()} />
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Follow-ups</h1>
          </div>

          <div className="flex bg-white p-1 rounded-xl border border-slate-200 text-xs font-semibold">
            <button
              onClick={() => setActiveTab('tasks')}
              className={`px-3 py-1.5 rounded-lg transition ${
                activeTab === 'tasks' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Follow-ups
            </button>
            <button type="button" onClick={() => setActiveTab('missing')} className={`px-3 py-1.5 rounded-lg transition ${activeTab === 'missing' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Without follow-up</button>
            <button
              onClick={() => setActiveTab('activities')}
              className={`px-3 py-1.5 rounded-lg transition ${
                activeTab === 'activities' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Activity history
            </button>
          </div>
        </div>

        {/* Content Table / Cards */}
        <RecordSearch {...(activeTab === 'activities' ? activityFilter : activeTab === 'missing' ? missingFilter : taskFilter)} />
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {activeTab !== 'activities' ? (
            activeTab === 'missing' ? (
              /* Missing Next Action Enquiries List */
              <div className="divide-y divide-slate-100">
                {missingFilter.rows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Every open requirement has a follow-up.
                  </div>
                ) : (
                  missingFilter.rows.map((enq) => (
                    <div key={enq.id} className="p-4 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{enq.client.name}</span>
                        <p className="text-slate-500 mt-0.5">
                          {enq.title} · {enq.assignedTo.name}
                        </p>
                      </div>
                      <Link
                        href={`/clients/${enq.clientId}?followup=${enq.id}`}
                        className="bg-sky-50 text-sky-700 font-semibold px-3 py-1.5 rounded-lg hover:bg-sky-100"
                      >
                        Add Follow-up
                      </Link>
                    </div>
                  ))
                )}
              </div>
            ) : (
              /* Tasks Table */
              <div className="divide-y divide-slate-100">
                {taskFilter.rows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Nothing here.
                  </div>
                ) : (
                  taskFilter.rows.map((task) => {
                    const isOverdue = task.status === 'PENDING' && new Date(task.dueDateTime).getTime() < Date.now();
                    return (
                      <div
                        key={task.id}
                        className={`p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-xs ${
                          isOverdue ? 'bg-rose-50/30' : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="min-w-0 pr-4">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-slate-900">{task.client.name}</span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                              {humanize(task.actionType)}
                            </span>
                            {isOverdue && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500 text-white">
                                Overdue
                              </span>
                            )}
                          </div>
                          {task.enquiry && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              <span className="font-bold tracking-wider text-sky-700">{task.enquiry.enquiryNumber}</span> · {task.enquiry.title}
                              {task.enquiry.stage && <> · {stageLabel(task.enquiry.stage)}</>}
                            </p>
                          )}
                          <p className="text-slate-700 font-medium mt-1">{task.description}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-1">
                            {task.rescheduleHistory && task.rescheduleHistory.length > 0 ? (
                              <span>
                                Rescheduled {task.rescheduleHistory.length === 1 ? 'once' : `${task.rescheduleHistory.length} times`} · now{' '}
                                <strong className={isOverdue ? 'text-rose-600' : 'text-slate-800'}>{formatDateTime(task.dueDateTime)}</strong>
                              </span>
                            ) : (
                              <strong className={isOverdue ? 'text-rose-600' : 'text-slate-800'}>
                                {formatDateTime(task.dueDateTime)}
                              </strong>
                            )}
                            <span>{task.assignedSalesperson.name}</span>
                            {task.status === 'COMPLETED' && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                                Done{task.completedAt ? ` ${formatDateTime(task.completedAt)}` : ''}
                              </span>
                            )}
                            {task.status === 'CANCELLED' && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">Cancelled</span>
                            )}
                          </div>
                          {/* Every date this follow-up has had: the original, then each reschedule in order */}
                          {task.rescheduleHistory && task.rescheduleHistory.length > 0 && (
                            <ol className="mt-1.5 space-y-0.5 border-l-2 border-amber-200 pl-2.5 text-[11px] text-slate-600">
                              {[...task.rescheduleHistory].reverse().map((r: any, i: number, list: any[]) => (
                                <React.Fragment key={r.id}>
                                  {i === 0 && (
                                    <li>
                                      <span className="font-semibold text-slate-700">Original date:</span>{' '}
                                      <span className="line-through">{formatDateTime(r.previousDueDateTime)}</span>
                                    </li>
                                  )}
                                  <li>
                                    <span className="font-semibold text-slate-700">
                                      {list.length === 1 ? 'Rescheduled to' : `Reschedule ${i + 1}:`}
                                    </span>{' '}
                                    {list.length > 1 && <>{formatDateTime(r.previousDueDateTime)} → </>}
                                    <span className={i === list.length - 1 ? 'font-semibold text-slate-900' : 'line-through'}>
                                      {formatDateTime(r.newDueDateTime)}
                                    </span>
                                    <span className="text-slate-500">
                                      {' '}
                                      · on {formatDateTime(r.createdAt)}
                                      {r.rescheduledBy?.name && ` by ${r.rescheduledBy.name}`}
                                    </span>
                                  </li>
                                </React.Fragment>
                              ))}
                            </ol>
                          )}
                          {task.completionOutcome && (
                            <p className="text-[11px] text-emerald-800 mt-1">
                              <strong>Outcome:</strong> {task.completionOutcome}
                            </p>
                          )}
                        </div>

                        {task.status === 'PENDING' && (
                          <div className="flex items-center space-x-2 shrink-0">
                            <button
                              onClick={() => setSelectedTaskForReschedule(task)}
                              className="border border-slate-300 hover:border-slate-400 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1"
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                              <span>Reschedule</span>
                            </button>
                            {(userRole === 'SALESPERSON' || (task.assignedSalesperson?.id ?? task.assignedSalespersonId) === userId) && (                            <button
                              onClick={() => setSelectedTaskForComplete(task)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1 shadow-xs"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Mark Done</span>
                            </button>)}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )
          ) : (
            /* Activity history: calls, follow-ups, every reschedule and every change, newest first */
            <div className="divide-y divide-slate-100">
              <div className="flex flex-wrap items-center gap-1.5 p-3 text-xs">
                {HISTORY_KINDS.map((k) => (
                  <button
                    key={k.value}
                    type="button"
                    onClick={() => setHistoryKind(k.value)}
                    aria-pressed={historyKind === k.value}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      historyKind === k.value ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {k.label}
                    <span className="ml-1 opacity-75">
                      {k.value ? activities.filter((a) => a.kind === k.value).length : activities.length}
                    </span>
                  </button>
                ))}
              </div>
              {loading && activities.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading history…</div>
              ) : activityFilter.rows.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">Nothing here yet.</div>
              ) : (
                activityFilter.rows.map((row: any) => {
                  const kind = HISTORY_KINDS.find((k) => k.value === row.kind);
                  return (
                    <div key={row.id} className="p-4 text-xs space-y-1">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px] text-slate-500">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${kind?.style || 'bg-slate-100 text-slate-700'}`}>
                            {kind?.badge || row.kind}
                          </span>
                          {row.clientId ? (
                            <Link href={`/clients/${row.clientId}`} className="font-bold text-slate-900 text-xs hover:text-sky-700">
                              {row.clientName}
                            </Link>
                          ) : (
                            row.clientName && <span className="font-bold text-slate-900 text-xs">{row.clientName}</span>
                          )}
                        </div>
                        <span>
                          {formatDateTime(row.at)} · {row.by}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-800">{row.title}</p>
                      {row.details?.length > 0 && (
                        <ul className="space-y-0.5 text-slate-600">
                          {row.details.map((d: string, i: number) => (
                            <li key={i} className="whitespace-pre-line">
                              {d}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {selectedTaskForComplete && (
        <CompleteTaskModal
          isOpen={!!selectedTaskForComplete}
          onClose={() => setSelectedTaskForComplete(null)}
          onSuccess={() => {
            setSelectedTaskForComplete(null);
            loadTasks();
          }}
          task={selectedTaskForComplete}
        />
      )}

      {selectedTaskForReschedule && (
        <RescheduleTaskModal
          isOpen={!!selectedTaskForReschedule}
          onClose={() => setSelectedTaskForReschedule(null)}
          onSuccess={() => {
            setSelectedTaskForReschedule(null);
            loadTasks();
          }}
          task={selectedTaskForReschedule}
        />
      )}
    </AppShell>
  );
}
