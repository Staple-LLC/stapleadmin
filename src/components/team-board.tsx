import { type ReactNode, useState, useRef, useLayoutEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import OfficeDashboard, {
  type Workspace,
  taskStage,
  awaitingOwner,
} from './office-dashboard';
import { CodeProgress, CodeRequest } from './team-code';
import {
  BookOpen,
  CalendarClock,
  Plus,
  Pause,
  Play,
  Radio,
  X,
} from 'lucide-react';
import {
  api,
  ApiError,
  type Desk,
  type Investigation,
  type OfficeMonitoring,
  type ReviewLesson,
  type TeamJob,
  type Workforce,
  type WorkAction,
  type WorkRequest,
} from '../lib/api';

import {
  desks,
  findings,
  fullReport,
  ownerProposal,
  stages,
  taskLabel,
  taskNotes,
  time,
} from './team-labels';
import TeamMonitoring from './team-monitoring';

const dollars = (cents: number) => '$' + (cents / 100).toFixed(2);
type Props = {
  team: Workforce;
  children?: ReactNode;
  workspace?: Workspace;
  monitoring?: OfficeMonitoring;
  runs: { id: string }[];
  refresh: () => Promise<unknown>;
  viewRun: (id: string) => void;
};

function Allowance({
  name,
  used,
  limit,
}: {
  name: string;
  used: number;
  limit: number;
}) {
  return (
    <div className="allowance">
      <div className="row">
        <span>{name}</span>
        <b>
          {dollars(used)} / {dollars(limit)}
        </b>
      </div>
      <progress
        max={limit}
        value={used}
        aria-label={name}
        aria-valuetext={dollars(used) + ' of ' + dollars(limit)}
      />
    </div>
  );
}

function DeskOptions() {
  return Object.entries(desks).map(([desk, name]) => (
    <option key={desk} value={desk}>
      {name}
    </option>
  ));
}

function Evidence({
  evidence,
  summary,
}: Pick<Investigation, 'evidence' | 'summary'>) {
  if (!evidence.length) return <p>No source details available.</p>;
  return (
    <dl className="evidence" aria-label="Sources checked">
      {evidence.map(({ source, status, checkedAt, detail, checkId }, index) => (
        <div key={checkId ?? source + index}>
          <dt>
            <b>{source}</b>
            {checkedAt != null && (
              <time dateTime={new Date(checkedAt).toISOString()}>
                {time.format(checkedAt)} MYT
              </time>
            )}
          </dt>
          <dd>{status}</dd>
          {detail && detail !== summary && (
            <dd>
              {detail.startsWith(source + ' · ')
                ? detail.slice(source.length + 3)
                : detail}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

const issue = (error: unknown) => {
  if (error instanceof ApiError) {
    if (error.status === 400)
      return 'Check the task details and feedback. Keep private information out of both.';
    if (error.status === 403) return 'Only an owner can manage the team.';
    if (error.status === 409)
      return 'The task or queue has changed. Check its current status before trying again.';
  }
  return 'Couldn’t confirm the change. Check the task board before trying again.';
};

const decisions: Record<string, string> = {
  approve: 'Approved internally',
  reject: 'Rejected',
  complete: 'Archived',
  revise: 'Revision requested',
  delegate: 'Delegated',
  'issue-mobile': 'Mobile issue',
  'issue-backend': 'Backend issue',
  'draft-mobile': 'Mobile draft PR',
  'draft-backend': 'Backend draft PR',
  'code-draft': 'Code change submitted for review',
};

function ReviewLearning({
  learning,
  lessons = [],
  busy,
  submit,
  notice,
}: {
  learning: boolean;
  lessons?: ReviewLesson[];
  busy: boolean;
  submit: (a: WorkAction) => void;
  notice: ReactNode;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const change = (action: WorkAction) => {
    setConfirm(null);
    submit(action);
  };
  return (
    <section className="learning" aria-label="Automatic learning">
      <div className="row shift-head">
        <h2>
          <BookOpen aria-hidden size={20} />
          Automatic learning
          <span className="schedule-state" data-ready={learning}>
            {learning ? 'On' : 'Off'}
          </span>
        </h2>
        {(learning || confirm !== 'enable') && (
          <button
            type="button"
            className="subtle"
            disabled={busy}
            onClick={() =>
              learning
                ? change({ action: 'learning-off' })
                : setConfirm('enable')
            }
          >
            {learning ? 'Turn off learning' : 'Turn on learning'}
          </button>
        )}
      </div>
      <p>
        {learning
          ? 'Approvals, rejections and revision notes guide future drafts for up to 30 days. Agents still need evidence to verify results. They can also save preferences from WhatsApp.'
          : 'Agents have stopped saving and using review lessons and learning new WhatsApp preferences. Existing lessons still expire after 30 days.'}
      </p>
      {!learning && confirm === 'enable' && (
        <div className="actions learning-confirm">
          <p>
            Resume using unexpired lessons and learn from new reviews and
            WhatsApp messages? Saved preferences stay until you remove them.
          </p>
          <button
            className="subtle"
            type="button"
            onClick={() => setConfirm(null)}
          >
            Cancel
          </button>
          <button
            className="accent"
            type="button"
            disabled={busy}
            onClick={() => change({ action: 'learning-on' })}
          >
            Confirm learning
          </button>
        </div>
      )}
      <details>
        <summary>Recent review lessons ({lessons.length})</summary>
        {lessons.length ? (
          <ul>
            {lessons.map((lesson) => (
              <li key={lesson.id} data-desk={lesson.desk}>
                <div>
                  <div className="actions">
                    <strong>
                      {desks[lesson.desk]} #{lesson.id}
                    </strong>
                    {decisions[lesson.decision] ?? lesson.decision}
                    <time dateTime={new Date(lesson.updatedAt).toISOString()}>
                      {time.format(lesson.updatedAt)} MYT
                    </time>
                  </div>
                  <h3>{lesson.title}</h3>
                  <p>
                    {lesson.feedback || 'Decision only. No feedback added.'}
                  </p>
                </div>
                {confirm === lesson.id ? (
                  <div className="actions learning-confirm">
                    <p>
                      Forget this lesson and any outcome linked to it? The task
                      and its activity will stay in history.
                    </p>
                    <button
                      className="subtle"
                      type="button"
                      onClick={() => setConfirm(null)}
                    >
                      Cancel
                    </button>
                    <button
                      className="accent"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        change({ action: 'forget-lesson', id: lesson.id })
                      }
                    >
                      Confirm removal
                    </button>
                  </div>
                ) : (
                  <button
                    className="link"
                    type="button"
                    disabled={busy}
                    aria-label={'Forget lesson for task #' + lesson.id}
                    onClick={() => setConfirm(lesson.id)}
                  >
                    Forget lesson
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>No review lessons saved yet.</p>
        )}
      </details>
      {notice}
    </section>
  );
}

const choices = {
  approve: 'Approve internally',
  revise: 'Request changes',
  delegate: 'Delegate',
  reject: 'Reject',
  'issue-mobile': 'Create mobile issue',
  'issue-backend': 'Create backend issue',
  'draft-mobile': 'Open mobile draft PR',
  'draft-backend': 'Open backend draft PR',
};
function DecisionPanel({
  job,
  github,
  learning,
  busy,
  submit,
}: {
  job: TeamJob;
  github: boolean;
  learning?: boolean;
  busy: boolean;
  submit: (a: WorkAction) => void;
}) {
  const [choice, setChoice] = useState<keyof typeof choices>('approve');
  const [feedback, setFeedback] = useState('');
  const [desk, setDesk] = useState<Desk>('engineering');
  const external = choice.includes('-');
  const follow = choice === 'revise' || choice === 'delegate';
  const optionalFeedback =
    learning && (choice === 'approve' || choice === 'reject');
  const repo = choice.endsWith('mobile') ? 'purrse' : 'purrse-backend';
  const engineering = !job.code && job.desk === 'engineering';
  const allowed = github && engineering && fullReport(job);
  const disabled =
    busy ||
    (external && !allowed) ||
    (follow && !feedback.trim()) ||
    (choice === 'delegate' && !!job.code);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled) return;
        submit({
          action: choice,
          id: job.id,
          ...((follow || optionalFeedback) && feedback.trim()
            ? { title: feedback.trim() }
            : {}),
          ...(choice === 'delegate' ? { desk } : {}),
        });
      }}
    >
      <label className="title-field">
        Review decision
        <select
          value={choice}
          onChange={(e) => {
            setChoice(e.target.value as keyof typeof choices);
            setFeedback('');
          }}
        >
          {Object.entries(choices).map(([id, name]) =>
            (id.includes('-') ? allowed : id !== 'delegate' || !job.code) ? (
              <option key={id} value={id}>
                {name}
              </option>
            ) : null,
          )}
        </select>
      </label>
      {choice === 'delegate' && (
        <label className="title-field">
          Next desk
          <select
            value={desk}
            onChange={(e) => setDesk(e.target.value as Desk)}
          >
            <DeskOptions />
          </select>
        </label>
      )}
      {(follow || optionalFeedback) && (
        <label className="title-field">
          {follow ? 'Instructions' : 'Feedback (optional)'}
          <input
            required={follow}
            maxLength={240}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder={
              follow
                ? 'What should the team change or do next?'
                : choice === 'approve'
                  ? 'What worked well?'
                  : 'What should the team avoid?'
            }
          />
        </label>
      )}
      {learning && (optionalFeedback || choice === 'revise') && (
        <small className="title-field">
          This decision can guide future drafts for up to 30 days. Leave out
          private details.
        </small>
      )}
      <p className="title-field">
        {external ? (
          <>
            Shares this title and full report with{' '}
            <strong>Staple-LLC/{repo}</strong>.{' '}
            {choice.startsWith('draft')
              ? 'Uses existing branch purrse-hq/' +
                job.id +
                ' into main. No code is written or merged.'
              : 'Creates one GitHub issue.'}
          </>
        ) : follow ? (
          'Creates a new numbered task for review. The original stays in Completed.'
        ) : choice === 'reject' ? (
          'Closes this proposal as rejected.'
        ) : (
          'Saves this report as approved in Completed. No GitHub action will run.'
        )}
      </p>
      {engineering && !allowed && (
        <small className="title-field">
          {fullReport(job)
            ? 'GitHub actions require an enabled schedule and a separate write key.'
            : 'Code changes and GitHub actions need a verified report.'}
        </small>
      )}
      <div className="title-field actions">
        <button type="submit" className="accent" disabled={disabled}>
          {external ? 'Approve & execute' : choices[choice]}
        </button>
      </div>
    </form>
  );
}

const queuedGitHub = 'GitHub action queued. Check delivery in Completed.';
const success = {
  'monitor-on': 'Monitoring turned on.',
  'monitor-off': 'Monitoring turned off.',
  'learning-on': 'Automatic learning turned on.',
  'learning-off': 'Automatic learning turned off.',
  'forget-lesson': 'Review lesson removed.',
  approve: 'Approved internally.',
  reject: 'Proposal rejected.',
  revise: 'Revision queued.',
  delegate: 'Follow-up assigned.',
  'issue-mobile': queuedGitHub,
  'issue-backend': queuedGitHub,
  'draft-mobile': queuedGitHub,
  'draft-backend': queuedGitHub,
  'code-mobile': 'Mobile code change queued.',
  'code-backend': 'Backend code change queued.',
  'code-draft': 'Draft PR queued. Check Completed once it opens.',
  'code-cancel': 'Queued request cancelled.',
  pause: 'New automated work paused.',
  resume: 'Automatic work resumed.',
  create: 'Task queued.',
  'create-team':
    'Team review queued. Watch the specialists in the office when work starts.',
  queue: 'Task queued.',
  complete: 'Task marked complete.',
};
type TaskDraft = WorkRequest & { specialists: boolean };
const emptyTask: TaskDraft = {
  specialists: false,
  title: '',
  desk: 'engineering',
  priority: 'normal',
  due: null,
};

export default function TeamBoard({
  workspace,
  children,
  team,
  monitoring,
  runs,
  refresh,
  viewRun,
}: Props) {
  const { enabled, available, budget, jobs, schedule } = team;
  const [desk, setDesk] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const detail = workspace?.page === 'task' ? selectedId : undefined;
  const reportRef = useRef<HTMLDetailsElement>(null);
  const queueRef = useRef<HTMLElement>(null);
  const [stage, setStage] = useState('open');
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const canAddTeam =
    team.dynamicTeams === true && draft?.desk === 'engineering';
  const teamUnavailable = draft?.specialists && !canAddTeam;
  const crossStack =
    draft &&
    /\b(app|mobile|screen|ui|ios|frontend)\b/i.test(draft.title) &&
    /\b(api|server|backend|database|sync|supabase)\b/i.test(draft.title);
  const capacity = Math.min(
    budget.limit - budget.used,
    budget.automatedLimit - budget.automatedUsed,
    budget.todayLimit - budget.todayUsed,
    (budget.deskLimits?.engineering ?? budget.automatedLimit) -
      (budget.desks.engineering ?? 0),
  );
  const [closing, setClosing] = useState<string | null>(null);
  const { mutate, isPending, error, isSuccess, variables } = useMutation({
    mutationFn: (action: WorkAction) => api.workforce(action),
    retry: false,
    onSuccess: (_, action) => {
      if (action.action === 'create' || action.action === 'create-team') {
        setDraft(null);
        setStage('open');
        setDesk('');
      }
      if (action.action.startsWith('code-')) setStage('open');
      setClosing(null);
    },
    onSettled: async () => {
      await refresh();
    },
  });
  const busy = isPending || !available;
  const learningChange =
    variables?.action === 'learning-off' ||
    variables?.action === 'learning-on' ||
    variables?.action === 'forget-lesson';
  const monitorChange =
    variables?.action === 'monitor-on' || variables?.action === 'monitor-off';
  const notice = error ? (
    <p role="alert">
      {monitorChange && !(error instanceof ApiError && error.status === 403)
        ? 'Couldn’t confirm the change. Check the monitoring status before trying again.'
        : issue(error)}
    </p>
  ) : (
    isSuccess && <p role="status">{success[variables.action]}</p>
  );
  const runIds = new Set(runs.map((run) => run.id));
  const visible = jobs.filter((job) => {
    if (detail) return job.id === detail;
    if (desk && job.desk !== desk) return false;
    if (stage === 'open') return job.state !== 'completed';
    if (stage === 'needs_owner' && job.state === 'completed') return false;
    return taskStage(job) === stage || job.investigation?.outcome === stage;
  });
  useLayoutEffect(() => {
    if (!detail) return;
    if (reportRef.current) reportRef.current.open = true;
    queueRef.current?.focus({ preventScroll: true });
  }, [detail]);
  const needsReview = jobs.filter(awaitingOwner).length;
  const exhausted =
    budget.used >= budget.limit ||
    budget.automatedUsed >= budget.automatedLimit ||
    budget.todayUsed >= budget.todayLimit;
  const state = !available
    ? 'Unavailable'
    : !enabled
      ? 'Paused'
      : exhausted
        ? 'Limit reached'
        : 'Enabled';
  return (
    <>
      {workspace && (
        <OfficeDashboard
          workspace={workspace}
          team={team}
          monitoring={monitoring}
          state={state}
          busy={busy}
          drafting={!!draft}
          open={(filter, job) => {
            setStage(job ? 'open' : filter);
            setSelectedId(job?.id);
            setDesk('');
            workspace.go(job ? 'task' : 'tasks');
          }}
          start={() => {
            setDraft(draft ?? emptyTask);
            workspace.go('tasks');
            const doc = workspace.doc;
            doc.defaultView?.requestAnimationFrame(() =>
              doc.querySelector<HTMLInputElement>('.queue form input')?.focus(),
            );
          }}
        />
      )}
      {monitoring && (
        <TeamMonitoring
          key={String(monitoring.enabled)}
          monitoring={monitoring}
          scheduled={enabled}
          jobs={jobs}
          busy={isPending}
          submit={mutate}
          notice={monitorChange && notice}
        />
      )}
      <section className="shift" aria-label="Autonomous work">
        <div className="row shift-head">
          <h2>
            <CalendarClock aria-hidden size={20} />
            Team schedule{' '}
            <span
              className="schedule-state"
              data-ready={available && enabled && !exhausted}
            >
              {state}
            </span>
          </h2>
          <button
            type="button"
            className="subtle"
            disabled={isPending || (!enabled && !available)}
            onClick={() => mutate({ action: enabled ? 'pause' : 'resume' })}
          >
            {enabled ? (
              <Pause size={14} aria-hidden />
            ) : (
              <Play size={14} aria-hidden />
            )}
            {enabled ? 'Pause' : 'Resume'}
          </button>
        </div>
        <p className="explain">
          {!available
            ? 'The worker is unavailable. New assignments are disabled.'
            : !enabled
              ? 'Queued tasks and any enabled WhatsApp alerts wait until you resume. First activation also queues a Chief of Staff priorities review.'
              : exhausted
                ? 'Budget limit reached. Requeue blocked tasks after the reset.'
                : 'Pause to hold new work. Reviews in progress can finish.'}
        </p>
        <div className="shift-grid">
          <div>
            <h3>Next reviews · MYT</h3>
            <ul className="schedule-list">
              {[...schedule]
                .sort((a, b) => a.nextAt - b.nextAt)
                .map(({ desk, title, nextAt }) => (
                  <li key={desk + title} data-desk={desk}>
                    <div>
                      <strong>{desks[desk]}</strong>
                      <p>{title}</p>
                    </div>
                    <time dateTime={new Date(nextAt).toISOString()}>
                      {time.format(nextAt)}
                    </time>
                  </li>
                ))}
              {!schedule.length && <li>No reviews scheduled.</li>}
            </ul>
          </div>
          <div>
            <h3>AI budget · USD reserved</h3>
            <Allowance
              name="All AI this month"
              used={budget.used}
              limit={budget.limit}
            />
            <Allowance
              name="Automation this month"
              used={budget.automatedUsed}
              limit={budget.automatedLimit}
            />
            <Allowance
              name="Automation today"
              used={budget.todayUsed}
              limit={budget.todayLimit}
            />
            <details>
              <summary>Monthly automation by desk</summary>
              {Object.entries(desks).map(([key, name]) => (
                <p className="row" key={key}>
                  {name}
                  <b>
                    {dollars(budget.desks[key as Desk] ?? 0)}
                    {budget.deskLimits?.[key as Desk] != null &&
                      ' / ' + dollars(budget.deskLimits[key as Desk]!)}
                  </b>
                </p>
              ))}
              <p>
                Reservations are conservative estimates. All AI includes chat
                and automated work.
              </p>
            </details>
          </div>
        </div>
        {(variables?.action === 'pause' || variables?.action === 'resume') &&
          notice}
      </section>
      {children}
      {typeof team.learning === 'boolean' && (
        <ReviewLearning
          learning={team.learning}
          lessons={team.lessons}
          busy={isPending}
          submit={mutate}
          notice={learningChange && notice}
        />
      )}
      <section
        className="queue"
        ref={queueRef}
        tabIndex={-1}
        aria-label="Task board"
      >
        {detail ? (
          <div className="row">
            <button className="link" onClick={() => workspace?.go('overview')}>
              ← Back to Today
            </button>
            <button className="subtle" onClick={() => workspace?.go('tasks')}>
              Open tasks
            </button>
          </div>
        ) : (
          <>
            <div className="row shift-head">
              <h2>Task board</h2>
              <button
                type="button"
                disabled={busy}
                className="accent"
                aria-expanded={!!draft}
                onClick={() => setDraft(draft ? null : emptyTask)}
              >
                {draft ? (
                  <>
                    <X size={15} aria-hidden />
                    Cancel
                  </>
                ) : (
                  <>
                    <Plus size={15} aria-hidden />
                    New task
                  </>
                )}
              </button>
            </div>
            <p className="explain">
              Open a report to review the team’s work. Completed tasks stay here
              for 30 days.
            </p>
            {draft && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (busy || teamUnavailable || !draft.title.trim()) return;
                  const { specialists, ...fields } = draft;
                  const task = { ...fields, title: fields.title.trim() };
                  mutate(
                    specialists
                      ? { ...task, action: 'create-team', desk: 'engineering' }
                      : { ...task, action: 'create' },
                  );
                }}
              >
                <label className="title-field">
                  Task
                  <input
                    required
                    maxLength={240}
                    value={draft.title}
                    disabled={isPending}
                    placeholder="Draft a launch checklist"
                    onChange={(e) =>
                      setDraft({ ...draft, title: e.target.value })
                    }
                  />
                </label>
                <label>
                  Assign to
                  <select
                    value={draft.desk}
                    disabled={isPending}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        desk: e.target.value as Desk,
                        specialists: false,
                      })
                    }
                  >
                    <DeskOptions />
                  </select>
                </label>
                <label>
                  Priority
                  <select
                    value={draft.priority}
                    disabled={isPending}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        priority: e.target.value as WorkRequest['priority'],
                      })
                    }
                  >
                    <option value="high">High</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low</option>
                  </select>
                </label>
                <label>
                  Due date (optional)
                  <input
                    type="date"
                    value={draft.due ?? ''}
                    disabled={isPending}
                    onChange={(e) =>
                      setDraft({ ...draft, due: e.target.value || null })
                    }
                  />
                </label>
                {canAddTeam && (
                  <label className="title-field team-option">
                    <input
                      type="checkbox"
                      aria-labelledby="team-option-name"
                      aria-describedby="team-option-detail"
                      checked={draft.specialists}
                      disabled={isPending}
                      onChange={(e) =>
                        setDraft({ ...draft, specialists: e.target.checked })
                      }
                    />
                    <span>
                      <strong id="team-option-name">
                        Bring in three specialists
                      </strong>
                      <span id="team-option-detail">
                        Backend, Frontend and QA review this task in parallel.
                        The Engineering lead combines their findings for the
                        Chief of Staff.
                        {draft.specialists && (
                          <span>
                            The first pass reserves $0.05. Retries count toward
                            the same AI budget. This review won’t change code.
                            You can get an approval alert if you’ve enabled
                            WhatsApp alerts.
                          </span>
                        )}
                      </span>
                    </span>
                  </label>
                )}
                {canAddTeam && draft.title.trim() && (
                  <div className="actions title-field">
                    <button
                      type="button"
                      className="subtle"
                      disabled={isPending}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          specialists: !!crossStack && capacity >= 5,
                        })
                      }
                    >
                      Choose team for me
                    </button>
                    <p>
                      {!crossStack
                        ? 'A single lead can start this review.'
                        : capacity < 5
                          ? 'Limited budget remaining. Start with one lead.'
                          : 'This touches both app and server. A parallel review can cover both and QA.'}
                    </p>
                  </div>
                )}
                {teamUnavailable && (
                  <p className="title-field" role="alert">
                    Team reviews are unavailable. Wait for access to return or
                    start a new task.
                  </p>
                )}
                <div className="row title-field">
                  <p>
                    Queue a read-only AI review. Keep private information out of
                    the task.
                  </p>
                  <button
                    type="submit"
                    className="accent"
                    disabled={busy || teamUnavailable || !draft.title.trim()}
                  >
                    {draft.specialists ? 'Queue team review' : 'Queue task'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
        {!learningChange &&
          !monitorChange &&
          variables?.action !== 'pause' &&
          variables?.action !== 'resume' &&
          notice}
        {!detail && (
          <div className="filters">
            <select
              aria-label="Filter task status"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="open">Open tasks</option>
              {(team.coding !== undefined || jobs.some((job) => job.code)) && (
                <option value="code">Code in progress</option>
              )}
              {Object.entries(stages).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
              {(jobs.some((job) => job.investigation) || stage in findings) && (
                <optgroup label="Investigation results">
                  {Object.entries(findings).map(([outcome, label]) => (
                    <option key={outcome} value={outcome}>
                      {label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <select
              aria-label="Filter task desk"
              value={desk}
              onChange={(e) => setDesk(e.target.value)}
            >
              <option value="">All desks</option>
              <DeskOptions />
            </select>
            {needsReview > 0 && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  setStage('approval');
                  setDesk('');
                }}
              >
                {needsReview} awaiting your review
              </button>
            )}
          </div>
        )}
        {!visible.length ? (
          <p className="empty">
            {detail
              ? 'This task is no longer on the board.'
              : jobs.length
                ? 'No matching tasks.'
                : 'New assignments and scheduled work will appear here.'}
          </p>
        ) : (
          <ul className="jobs">
            {visible.map((job) => {
              const runId = 'job-' + job.id;
              const current = taskStage(job);
              const { investigation } = job;
              const { topic, reason, result } = taskNotes(job);
              const apiCheck = investigation?.evidence[0]?.checkId === 'api';
              const review = awaitingOwner(job);
              const engineering =
                ownerProposal(job) &&
                job.desk === 'engineering' &&
                fullReport(job);
              const canQueue =
                job.source !== 'monitor' &&
                !job.code &&
                (job.state === 'backlog' || job.state === 'blocked');
              const canClose =
                job.source !== 'monitor' &&
                current !== 'code' &&
                current !== 'running' &&
                current !== 'completed' &&
                job.code?.status !== 'draft';
              const waiting = current === 'queued' || current === 'review';
              return (
                <li
                  key={job.id}
                  data-task-id={job.id}
                  tabIndex={-1}
                  data-desk={job.desk}
                >
                  <div className="task-heading">
                    <div className="row">
                      <strong>
                        {desks[job.desk]} <span>#{job.id}</span>
                      </strong>
                      <b
                        data-stage={current}
                        data-outcome={investigation?.outcome}
                      >
                        {current === 'code'
                          ? 'Code in progress'
                          : taskLabel(job)}
                      </b>
                    </div>
                    <h3>{job.title}</h3>
                    <p className="job-meta">
                      <span data-priority={job.priority}>
                        {job.priority} priority
                      </span>{' '}
                      ·{' '}
                      {job.source === 'owner'
                        ? 'Assigned by you'
                        : job.source === 'monitor'
                          ? 'Monitoring'
                          : 'Scheduled'}
                      {job.specialists && ' · Backend, Frontend & QA'}
                      {job.due && ' · Due ' + job.due} · Updated{' '}
                      {time.format(job.updatedAt)} MYT
                    </p>
                  </div>
                  {investigation && (
                    <div className="finding">
                      {topic && (
                        <p>
                          <b>{topic}</b>
                        </p>
                      )}
                      <p>{investigation.summary}</p>
                      {investigation.nextStep && (
                        <p>
                          <b>Next step</b> {investigation.nextStep}
                        </p>
                      )}
                    </div>
                  )}
                  {waiting && (
                    <p className="task-next">
                      {!available
                        ? 'Waiting for the team to reconnect.'
                        : !enabled
                          ? 'Resume the team schedule to continue.'
                          : exhausted
                            ? 'The AI budget has reached its limit.'
                            : current === 'review'
                              ? 'The Chief of Staff checks this report next.'
                              : 'Waiting for the assigned agent to start.'}
                    </p>
                  )}
                  {job.decision && (
                    <p className="job-meta">
                      {decisions[job.decision] ?? job.decision}
                      {job.followup && ' · Next task #' + job.followup}
                      {job.delivery && ' · GitHub ' + job.delivery}
                      {job.githubNumber && !job.code && (
                        <>
                          {' '}
                          <a
                            className="link"
                            href={
                              'https://github.com/Staple-LLC/' +
                              (job.decision.endsWith('-mobile')
                                ? 'purrse'
                                : 'purrse-backend') +
                              (job.decision.startsWith('draft-')
                                ? '/pull/'
                                : '/issues/') +
                              job.githubNumber
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            View #{job.githubNumber}
                          </a>
                        </>
                      )}
                      {['unconfirmed', 'failed', 'attempted'].includes(
                        job.delivery ?? '',
                      ) && ' · Check GitHub before taking further action.'}
                    </p>
                  )}
                  {reason && (
                    <p className="reason">
                      {reason ===
                      'Unverified claim withheld. Retry limit reached.'
                        ? 'The team could not verify a claim in the draft after two attempts. Check the source data or ask for a narrower review.'
                        : reason}
                    </p>
                  )}
                  {job.source === 'owner' && job.code && (
                    <CodeProgress
                      key={job.code.commitSha}
                      id={job.id}
                      team={team}
                      code={job.code}
                      review={engineering}
                      busy={isPending}
                      submit={mutate}
                    />
                  )}
                  {(result || investigation) && (
                    <details
                      ref={detail ? reportRef : undefined}
                      className="task-report"
                      data-review={review}
                    >
                      <summary>
                        {review
                          ? 'Read report & decide'
                          : investigation
                            ? 'What was checked'
                            : 'Read report'}
                      </summary>
                      {investigation && (
                        <Evidence
                          evidence={investigation.evidence}
                          summary={investigation.summary}
                        />
                      )}
                      {result && <p>{result}</p>}
                      {engineering && !job.code && (
                        <CodeRequest
                          id={job.id}
                          team={team}
                          busy={isPending}
                          submit={mutate}
                        />
                      )}
                      {review && (
                        <DecisionPanel
                          key={job.code?.status}
                          job={job}
                          github={!!team.github && enabled && available}
                          learning={team.learning}
                          busy={isPending}
                          submit={mutate}
                        />
                      )}
                    </details>
                  )}
                  <div className="actions">
                    {workspace &&
                      current === 'blocked' &&
                      investigation?.outcome === 'needs_owner' && (
                        <button
                          type="button"
                          className="link"
                          onClick={() =>
                            workspace.go(apiCheck ? 'health' : 'sources')
                          }
                        >
                          {apiCheck ? 'View monitoring' : 'View connections'}
                        </button>
                      )}
                    {runIds.has(runId) && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => viewRun(runId)}
                      >
                        <Radio size={15} aria-hidden />
                        View activity
                      </button>
                    )}
                    {canQueue && (
                      <button
                        type="button"
                        disabled={busy}
                        className="accent"
                        onClick={() => mutate({ action: 'queue', id: job.id })}
                      >
                        {job.state === 'blocked'
                          ? job.specialists
                            ? 'Retry team review'
                            : 'Retry'
                          : 'Queue review'}
                      </button>
                    )}
                    {canClose &&
                      (closing === job.id ? (
                        <>
                          <span>
                            {review
                              ? 'This archives the report without approving it.'
                              : 'This archives the task without taking external action.'}
                          </span>
                          <button
                            type="button"
                            disabled={isPending}
                            className="subtle"
                            onClick={() => setClosing(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            className="accent"
                            onClick={() =>
                              mutate({ action: 'complete', id: job.id })
                            }
                          >
                            Confirm completion
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="task-close"
                          disabled={isPending}
                          onClick={() => setClosing(job.id)}
                        >
                          Mark complete
                        </button>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <details className="task-help">
          <summary>WhatsApp shortcuts</summary>
          <p>
            Send <code>reports</code> for recent work. Replace 123 with the task
            number in <code>result 123</code> to read a report or{' '}
            <code>queue 123</code> to request a review.
          </p>
        </details>
      </section>
    </>
  );
}
