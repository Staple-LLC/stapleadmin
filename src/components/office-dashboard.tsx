import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { createPortal } from 'react-dom';
import {
  Activity,
  BookOpen,
  Bell,
  ArrowRight,
  CalendarClock,
  ChartColumn,
  CheckCheck,
  ChevronRight,
  History,
  CirclePause,
  ClipboardList,
  Clock3,
  GitBranch,
  Inbox,
  LayoutDashboard,
  MessagesSquare,
  Plus,
  Settings2,
  Smartphone,
  Wallet,
  TriangleAlert,
} from 'lucide-react';
import type { Desk, OfficeMonitoring, TeamJob, Workforce } from '../lib/api';
import { desks, findingLabel, ownerProposal, time } from './team-labels';
import { codePending } from './team-code';

const pages = [
  ['overview', 'Today', LayoutDashboard],
  ['tasks', 'Tasks', ClipboardList],
  ['activity', 'Team', MessagesSquare],
  ['memory', 'Knowledge', BookOpen],
  ['results', 'Performance', ChartColumn],
  ['settings', 'Settings', Settings2],
] as const;
const taskPages = [
  ['tasks', 'Task board'],
  ['features', 'Feature builds'],
] as const;
const resultsPages = [
  ['results', 'Weekly review'],
  ['growth', 'Goals & projects'],
  ['calls', 'AI call history'],
] as const;
const healthPages = [
  ['activity', 'Conversations'],
  ['health', 'Monitoring'],
  ['qa', 'Mac tester'],
  ['sources', 'Connections'],
] as const;
const settingsPages = [
  ['settings', 'Schedule & budget'],
  ['alerts', 'WhatsApp alerts'],
  ['controls', 'Team controls'],
] as const;
export type Page =
  | (typeof pages)[number][0]
  | (typeof settingsPages)[number][0]
  | (typeof taskPages)[number][0]
  | (typeof healthPages)[number][0]
  | (typeof resultsPages)[number][0]
  | 'task';

export type Workspace = {
  doc: Document;
  page: Page;
  go: (page: Page) => void;
  tester: unknown;
  testerError: boolean;
  now: number;
  activeRun?: string;
  featureStatus?: string;
};

export const taskStage = (job: TeamJob) =>
  codePending(job.code) ? 'code' : job.state;
export const awaitingOwner = (job: TeamJob) =>
  ownerProposal(job) &&
  taskStage(job) === 'approval' &&
  job.code?.status !== 'draft';

type Props = {
  workspace: Workspace;
  team: Workforce;
  monitoring?: OfficeMonitoring;
  state: string;
  open: (stage: string, job?: TeamJob) => void;
  start: () => void;
  drafting: boolean;
  busy: boolean;
};

const avatarIds = { engineering: 0, marketing: 1, operations: 2, chief: 3 };
function Portrait({ desk }: { desk: Desk }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const win = el?.ownerDocument.defaultView as
      (Window & { officeAvatar?: (id: number) => HTMLCanvasElement }) | null;
    const avatar = win?.officeAvatar?.(avatarIds[desk]);
    if (avatar) el?.replaceChildren(avatar);
  }, [desk]);
  return (
    <span className="portrait" ref={ref} aria-hidden="true">
      {desks[desk][0]}
    </span>
  );
}

function JobLink({ job, open }: { job: TeamJob; open: Props['open'] }) {
  const stage = taskStage(job);
  const label =
    stage === 'blocked'
      ? 'See why'
      : stage === 'completed'
        ? 'View'
        : stage === 'approval'
          ? 'Review'
          : stage === 'queued'
            ? 'Queued'
            : stage === 'review'
              ? 'Chief review'
              : stage === 'code'
                ? 'Code'
                : 'Working';
  return (
    <button type="button" className="job-link" onClick={() => open(stage, job)}>
      <Portrait desk={job.desk} />
      <span className="job-caption">
        <small>
          {desks[job.desk]} <span>{time.format(job.updatedAt)}</span>
        </small>
        <strong>{job.title}</strong>
        {job.investigation && <small>{findingLabel(job)}</small>}
      </span>
      <span className="row-action" data-kind={stage}>
        {label}
        <ChevronRight size={15} aria-hidden />
      </span>
    </button>
  );
}

function testerLabel(tester: unknown, now: number) {
  const t = tester as
    | { state?: string; updated?: number; phase?: string; review?: string }
    | undefined;
  if (!t?.updated) return 'No report';
  if (t.state === 'running')
    return now - t.updated > 45000
      ? 'Mac stopped reporting'
      : t.phase || 'Running';
  const flags = t.review?.match(
    /^Automated visual checks · ([1-9]\d*) review signals?\b/,
  );
  if (flags && t.state === 'passed')
    return 'Passed · ' + flags[1] + ' to inspect';
  if (t.state === 'failed' || t.state === 'passed')
    return (
      (t.state === 'passed' ? 'Passed' : 'Failed') +
      ' · ' +
      time.format(t.updated)
    );
  return 'No report';
}

// Observe the existing notification panel's poll without issuing a second request.
function DeliveryStatus({ scheduled }: { scheduled: boolean }) {
  const { data, isError } = useQuery({
    queryKey: ['purrse-notifications'],
    queryFn: ({ signal }) => api.getWhatsAppAlerts(signal),
    enabled: false,
    gcTime: 0,
  });
  if (isError) return 'Unavailable';
  if (!data) return 'Checking…';
  if (!data.enabled) return 'Off';
  if (!scheduled) return 'Team paused';
  if (!data.available) return 'Disconnected';
  if (data.alertsToday >= 6 || data.attemptsToday >= 10) return 'Daily limit';
  if (!data.windowOpen && !data.templateReady) return 'Message team first';
  if (data.history[0]?.status === 'failed') return 'Last attempt failed';
  if (data.history[0]?.status === 'reserved') return 'Pending';
  return data.history.length ? 'On · See attempts' : 'On · No attempts yet';
}

function healthLabel(monitor?: OfficeMonitoring) {
  if (!monitor?.available) return 'Unavailable';
  if (!monitor.enabled) return 'Off';
  if (!monitor.checks.length) return 'Waiting for first scan';
  const total = (status: string) =>
    monitor.checks.filter((c) => c.status === status).length;
  if (total('alert'))
    return total('alert') + (total('alert') === 1 ? ' alert' : ' alerts');
  if (total('unknown')) return total('unknown') + ' unknown';
  if (total('watch')) return total('watch') + ' on watch';
  return 'All checks healthy';
}

const money = (cents: number) => '$' + (cents / 100).toFixed(2);
const groups = [
  ['approval', 'To review', 'No reports waiting for your decision.'],
  ['blocked', 'Blocked', 'No blocked tasks.'],
  ['progress', 'In progress', 'No tasks queued or in progress.'],
] as const;
type Group = (typeof groups)[number][0];

export default function OfficeDashboard({
  workspace,
  team,
  monitoring,
  state,
  open,
  start,
  drafting,
  busy,
}: Props) {
  const { doc, page, go, activeRun, tester, now } = workspace;
  const section = healthPages.some(([key]) => key === page)
    ? 'activity'
    : page === 'calls' || page === 'growth'
      ? 'results'
      : settingsPages.some(([key]) => key === page)
        ? 'settings'
        : page === 'task' || page === 'features'
          ? 'tasks'
          : page;
  const menu =
    section === 'activity'
      ? healthPages
      : section === 'results'
        ? resultsPages
        : section === 'settings'
          ? settingsPages
          : section === 'tasks'
            ? taskPages
            : [];
  const activeJob = team.jobs.find((job) => 'job-' + job.id === activeRun);
  const live = Boolean(activeRun);

  const { budget, jobs } = team;
  const [selection, setSelection] = useState<Group>();
  const sorted = [...jobs].sort((a, b) => b.updatedAt - a.updatedAt);
  const lists = {
    approval: sorted.filter(awaitingOwner),
    blocked: sorted.filter((j) => taskStage(j) === 'blocked'),
    progress: sorted.filter((j) =>
      ['queued', 'review', 'running', 'code'].includes(taskStage(j)),
    ),
  };
  const group =
    groups.find(([id]) => id === selection) ??
    groups.find(([id]) => lists[id].length) ??
    groups[0];
  const [id, , empty] = group;
  const completed = sorted.filter((j) => j.state === 'completed');
  const accessCheck =
    lists.blocked[0]?.investigation?.outcome === 'needs_owner';
  const next = [...team.schedule].sort((a, b) => a.nextAt - b.nextAt)[0];
  const isOn = state === 'Enabled';
  const health =
    !team.enabled && monitoring?.enabled ? 'Paused' : healthLabel(monitoring);
  const alerts =
    monitoring?.enabled && monitoring.available && team.enabled
      ? monitoring.checks.filter((c) => c.status === 'alert').length
      : 0;
  const slot = (name: string, content: React.ReactNode) => {
    const target = doc.getElementById(name);
    return target && createPortal(content, target);
  };
  return (
    <>
      {slot(
        'hq-action',
        <button
          type="button"
          className="primary-task"
          onClick={start}
          disabled={busy}
        >
          {drafting ? (
            'Continue draft'
          ) : (
            <>
              <Plus size={17} aria-hidden />
              New task
            </>
          )}
        </button>,
      )}
      {slot(
        'hq-nav',
        pages.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            aria-current={section === key ? 'page' : undefined}
            onClick={() => go(key)}
          >
            <Icon size={17} aria-hidden />
            {label}
            {key === 'activity' && live && (
              <span className="live-dot" aria-label="Active now" />
            )}
            {key === 'activity' && alerts > 0 && (
              <span className="count-alert">{alerts}</span>
            )}
          </button>
        )),
      )}
      {slot(
        'hq-menu',
        menu.map(([key, label]) => (
          <button key={key} aria-pressed={page === key} onClick={() => go(key)}>
            {label}
          </button>
        )),
      )}
      {page === 'overview' &&
        slot(
          'hq-today',
          <section className="brief-strip" aria-label="Today's priorities">
            <Portrait desk="chief" />
            <div>
              <small>Daily overview · {time.format(now)} MYT</small>
              <strong>
                {alerts
                  ? 'Review service alerts first'
                  : lists.approval.length
                    ? 'Your team needs a decision'
                    : accessCheck
                      ? 'A source needs your help'
                      : lists.blocked.length
                        ? 'Some work has stopped'
                        : live
                          ? 'Your team is working'
                          : isOn
                            ? 'No decisions waiting'
                            : 'Scheduled work is paused'}
              </strong>
              <p>
                {alerts ? health + ' · ' : ''}
                {lists.approval.length} awaiting review · {lists.blocked.length}{' '}
                blocked · {lists.progress.length} in progress
              </p>
            </div>
            {alerts ? (
              <button onClick={() => go('health')}>
                Check alerts <ArrowRight aria-hidden size={15} />
              </button>
            ) : lists.approval.length || lists.blocked.length ? (
              <button
                onClick={() => {
                  const j = lists.approval[0] ?? lists.blocked[0];
                  open(taskStage(j), j);
                }}
              >
                {lists.approval.length ? 'Review next' : 'See why'}{' '}
                <ArrowRight size={15} aria-hidden />
              </button>
            ) : (
              <button onClick={() => go(isOn ? 'activity' : 'settings')}>
                {isOn ? 'View activity' : 'Check schedule'}{' '}
                <ArrowRight size={15} aria-hidden />
              </button>
            )}
          </section>,
        )}
      {slot(
        'hq-inbox',
        <>
          <div className="panel-title">
            <h2>
              <Inbox aria-hidden size={19} />
              Needs your attention
            </h2>
            <button className="jump" onClick={() => open('open')}>
              Open tasks <ArrowRight size={15} aria-hidden />
            </button>
          </div>
          <div
            className="inbox-filters"
            role="group"
            aria-label="Inbox filters"
          >
            {groups.map(([key, label]) => (
              <button
                key={key}
                aria-pressed={id === key}
                onClick={() => setSelection(key)}
              >
                {label} <b>{lists[key].length}</b>
              </button>
            ))}
          </div>
          <div className="inbox-list" key={id}>
            {!lists[id].length && (
              <div className="quiet">
                <CheckCheck size={24} aria-hidden />
                <strong>{empty}</strong>
                <span>New updates appear here automatically.</span>
              </div>
            )}
            {lists[id].map((job) => (
              <JobLink key={job.id} job={job} open={open} />
            ))}
          </div>
          {next && isOn && (
            <button className="next-shift" onClick={() => go('settings')}>
              <CalendarClock size={19} aria-hidden />
              <span>
                <small>Up next · {time.format(next.nextAt)} MYT</small>
                <strong>
                  {desks[next.desk]} · {next.title}
                </strong>
              </span>
              <ChevronRight size={16} aria-hidden />
            </button>
          )}
        </>,
      )}
      {slot(
        'hq-live',
        <div className="studio-caption">
          <div>
            <h2>
              <span className={'live-dot' + (live ? '' : ' idle')} />
              {live
                ? activeJob
                  ? desks[activeJob.desk] + ' task in progress'
                  : 'Team at work'
                : isOn
                  ? 'Team idle'
                  : 'Schedule · ' + state}
            </h2>
            <p>{activeJob?.title ?? 'Select a desk to read its messages.'}</p>
          </div>
          <button className="jump" onClick={() => go('activity')}>
            Activity <ArrowRight size={15} aria-hidden />
          </button>
        </div>,
      )}
      {slot(
        'hq-summary',
        <>
          <section className="hq-card">
            <div className="panel-title">
              <h2>
                <History size={19} aria-hidden />
                Recently closed
              </h2>
              <button className="jump" onClick={() => open('completed')}>
                View all <ArrowRight size={15} aria-hidden />
              </button>
            </div>
            {completed.slice(0, 3).map((job) => (
              <JobLink key={job.id} job={job} open={open} />
            ))}
            {!completed.length && (
              <p className="summary-empty">
                Closed tasks from the last 30 days will appear here.
              </p>
            )}
          </section>
          <section className="hq-card">
            <div className="panel-title">
              <h2>
                <Clock3 size={19} aria-hidden />
                Team status
              </h2>
              <small>MYT</small>
            </div>
            <button className="health-link" onClick={() => go('settings')}>
              {isOn ? (
                <CalendarClock />
              ) : team.enabled ? (
                <TriangleAlert />
              ) : (
                <CirclePause />
              )}
              Schedule <b>{state}</b>
              <ChevronRight />
            </button>
            <button className="health-link" onClick={() => go('alerts')}>
              <Bell /> WhatsApp{' '}
              <b>
                <DeliveryStatus scheduled={team.enabled && team.available} />
              </b>
              <ChevronRight />
            </button>
            <button className="health-link" onClick={() => go('health')}>
              {alerts ? <TriangleAlert /> : <Activity />}
              Monitoring <b>{health}</b>
              <ChevronRight />
            </button>
            <button className="health-link" onClick={() => go('features')}>
              <GitBranch />
              Feature builds <b>{workspace.featureStatus ?? 'View'}</b>
              <ChevronRight />
            </button>
            <button className="health-link" onClick={() => go('qa')}>
              <Smartphone />
              Mac tester{' '}
              <b>
                {workspace.testerError
                  ? 'Unavailable'
                  : testerLabel(tester, now)}
              </b>
              <ChevronRight />
            </button>
            <button className="health-link" onClick={() => go('settings')}>
              <Wallet />
              Monthly AI reserved{' '}
              <b>
                {money(budget.used)} / {money(budget.limit)} USD
              </b>
              <ChevronRight />
            </button>
          </section>
        </>,
      )}
    </>
  );
}
