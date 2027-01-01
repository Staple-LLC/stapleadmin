import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ChartNoAxesCombined } from 'lucide-react';
import {
  api,
  type Desk,
  type OfficeMonitoring,
  type OutcomeReport,
  type OutcomeRequest,
  type ReviewLesson,
  type TeamOutcome,
  type Workforce,
} from '../lib/api';
import { desks, fullReport, time } from './team-labels';

const labels: Record<TeamOutcome['status'], string> = {
  improved: 'Improved',
  worsened: 'Worsened',
  unchanged: 'No material change',
  inconclusive: 'Inconclusive',
  pending: 'Waiting for follow-up',
};

type Props = { team: Workforce; monitoring?: OfficeMonitoring };

function DeskResults({
  team,
  monitoring,
  outcomes,
}: Props & { outcomes?: TeamOutcome[] }) {
  const repeats = new Map<string, number>();
  for (const job of team.jobs) {
    if (job.source === 'monitor' && job.monitorId)
      repeats.set(job.monitorId, (repeats.get(job.monitorId) ?? 0) + 1);
  }
  const reviewed = Array.from(repeats).sort((a, b) => b[1] - a[1]);
  const recurring = reviewed.filter(([, count]) => count > 1);
  const recovered = monitoring?.checks.filter(
    (check) => repeats.has(check.id) && check.status === 'healthy',
  );
  return (
    <>
      <ul className="desk-results">
        {(Object.keys(desks) as Desk[]).map((desk) => {
          const jobs = team.jobs.filter((job) => job.desk === desk);
          const finished = jobs.filter((job) => job.state === 'completed');
          const reports = finished.filter(
            (job) =>
              fullReport(job) && !job.reason && job.decision !== 'complete',
          );
          const approved = finished.filter(
            (job) => job.decision === 'approve',
          ).length;
          const rejected = finished.filter(
            (job) => job.decision === 'reject',
          ).length;
          const revisions = finished.filter(
            (job) => job.decision === 'revise',
          ).length;
          const results = outcomes?.filter((row) => row.desk === desk);
          const improved = results?.filter(
            (row) => row.status === 'improved',
          ).length;
          const worsened = results?.filter(
            (row) => row.status === 'worsened',
          ).length;
          return (
            <li key={desk} data-desk={desk}>
              <strong>{desks[desk]}</strong>
              <dl>
                <div>
                  <dt>Reports finished</dt>
                  <dd>{reports.length}</dd>
                </div>
                <div>
                  <dt>Approved / rejected</dt>
                  <dd>
                    {approved} / {rejected}
                  </dd>
                </div>
                <div>
                  <dt>Revisions requested</dt>
                  <dd>{revisions}</dd>
                </div>
                <div>
                  <dt>Improved / worsened</dt>
                  <dd>{results ? improved + ' / ' + worsened : '—'}</dd>
                </div>
                <div>
                  <dt>Open now</dt>
                  <dd>{jobs.length - finished.length}</dd>
                </div>
                <div>
                  <dt>Reserved this month</dt>
                  <dd>${((team.budget.desks[desk] ?? 0) / 100).toFixed(2)}</dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
      {reviewed.length > 0 && (
        <details>
          <summary>
            Monitoring reviews · {reviewed.length}{' '}
            {reviewed.length === 1 ? 'check' : 'checks'} · {recurring.length}{' '}
            repeated
            {recovered?.length ? ' · ' + recovered.length + ' now healthy' : ''}
          </summary>
          <ul>
            {reviewed.map(([id, count]) => {
              const check = monitoring?.checks.find((item) => item.id === id);
              return (
                <li key={id}>
                  {check?.label ?? id} · {count}{' '}
                  {count === 1 ? 'review' : 'reviews'} · Latest status{' '}
                  {check?.status ?? 'unknown'}
                </li>
              );
            })}
          </ul>
          <p>
            One issue can prompt multiple reviews. A healthy check alone cannot
            verify a fix.
          </p>
        </details>
      )}
    </>
  );
}

function OutcomeForm({
  report,
  lessons,
  refresh,
}: {
  report: OutcomeReport;
  lessons: ReviewLesson[];
  refresh: () => Promise<unknown>;
}) {
  const [taskId, setTaskId] = useState('');
  const [metric, setMetric] = useState('');
  const record = useMutation({
    mutationFn: (entry: OutcomeRequest) => api.startOutcome(entry),
    gcTime: 0,
    retry: false,
    onSuccess: () => {
      setTaskId('');
      setMetric('');
    },
    onSettled: async () => {
      await refresh();
    },
  });
  const choices = lessons.filter(
    (l) => l.decision === 'approve' && report.eligible.includes(l.id),
  );
  const task = choices.find((l) => l.id === taskId);
  const measure = report.metrics.find(
    (m) => m.id === metric && m.baseline != null,
  );
  const ready = report.metrics.some((m) => m.baseline != null);
  return (
    <>
      {!report.enabled ? (
        <p>
          Comparisons are paused. Turn on the team schedule, learning and
          monitoring to measure results.
        </p>
      ) : !choices.length ? (
        !record.isSuccess && (
          <p>
            After approving a recommendation, come back within 21 days to track
            the change when it goes live.
          </p>
        )
      ) : !ready ? (
        <p>
          Waiting for enough recent data from PostHog or Sentry to start a
          comparison.
        </p>
      ) : (
        <form
          aria-label="Track an implemented change"
          onSubmit={(event) => {
            event.preventDefault();
            if (task && measure && !record.isPending)
              record.mutate({ taskId: task.id, metric: measure.id });
          }}
        >
          <label className="title-field">
            Approved recommendation
            <select
              required
              value={task?.id ?? ''}
              disabled={record.isPending}
              onChange={(e) => {
                setTaskId(e.target.value);
                setMetric('');
                record.reset();
              }}
            >
              <option value="">Choose a change you’ve put live</option>
              {choices.map((l) => (
                <option value={l.id} key={l.id}>
                  #{l.id} · {desks[l.desk]} · {l.title}
                </option>
              ))}
            </select>
          </label>
          {task && (
            <>
              <p className="title-field">
                #{task.id} · {task.title}
              </p>
              <label className="title-field">
                Metric to compare
                <select
                  required
                  value={measure?.id ?? ''}
                  disabled={record.isPending}
                  onChange={(e) => {
                    setMetric(e.target.value);
                    record.reset();
                  }}
                >
                  <option value="">Choose one metric</option>
                  {report.metrics.map((m) => (
                    <option
                      key={m.id}
                      value={m.id}
                      disabled={m.baseline == null}
                    >
                      {m.source} · {m.label}
                      {m.baseline == null && ' · Unavailable'}
                    </option>
                  ))}
                </select>
              </label>
              {measure && (
                <p className="title-field">
                  <b>
                    {measure.source} · {measure.label}
                  </b>
                  <br />
                  Latest reading <b>{measure.baseline}</b>. We’ll check again in{' '}
                  {measure.days} days. Confirm only when the change goes live so
                  today’s reading is a useful starting point.
                </p>
              )}
              <div className="actions title-field">
                <button
                  className="accent"
                  disabled={record.isPending || !measure}
                  type="submit"
                >
                  Confirm live and track
                </button>
              </div>
            </>
          )}
        </form>
      )}
      {record.isError && (
        <p role="alert">
          Couldn’t confirm tracking. Check the results and available metrics
          before trying again.
        </p>
      )}
      {record.isSuccess && (
        <p role="status">
          Tracking started for task #{record.variables.taskId}.
        </p>
      )}
    </>
  );
}

function FollowUps({ report }: { report: OutcomeReport }) {
  if (!report.outcomes.length) return null;
  return (
    <ul className="outcomes">
      {report.outcomes.map((item) => {
        const measure = report.metrics.find((m) => m.id === item.metric);
        return (
          <li key={item.taskId} data-desk={item.desk}>
            <div className="actions">
              <strong>
                {desks[item.desk]} #{item.taskId}
              </strong>
              <b data-outcome={item.status}>{labels[item.status]}</b>
            </div>
            <h4>{item.title}</h4>
            <p>
              {measure ? measure.source + ' · ' + measure.label : item.metric}
            </p>
            <p>
              Started {time.format(item.startedAt)} MYT · <b>{item.baseline}</b>
            </p>
            {item.measuredAt == null ? (
              <p>Follow-up due {time.format(item.dueAt)} MYT</p>
            ) : (
              <p>
                Checked {time.format(item.measuredAt)} MYT ·{' '}
                <b>{item.followup ?? 'No reliable reading'}</b>
              </p>
            )}
            <p>{item.detail}</p>
          </li>
        );
      })}
    </ul>
  );
}

export default function TeamPerformance({ team, monitoring }: Props) {
  const lessons = team.lessons ?? [];
  // Refresh immediately on approval, forgetting, or pause, including changes made on WhatsApp.
  const query = useQuery({
    queryKey: [
      'purrse-outcomes',
      team.available,
      team.enabled,
      team.learning,
      monitoring?.enabled,
      lessons.filter((l) => l.decision === 'approve').map((l) => l.id),
    ],
    queryFn: ({ signal }) => api.getOutcomes(signal),
    refetchInterval: 60000,
    gcTime: 0,
    retry: false,
  });
  const report = query.isError ? undefined : query.data;
  return (
    <section className="performance" aria-label="Team performance">
      <h2>
        <ChartNoAxesCombined size={20} aria-hidden />
        Team performance
      </h2>
      <p>
        Closed reports and decisions from the last 30 days. Monthly amounts are
        estimated AI reservations for automated work.
      </p>
      <DeskResults
        team={team}
        monitoring={monitoring}
        outcomes={report?.outcomes}
      />
      <h3>What changed after launch?</h3>
      <p>
        Track one metric per implemented change. Other factors can affect the
        results. Comparisons expire with the review lesson after 30 days.
        Forgetting the lesson also removes its comparison.
      </p>
      {report ? (
        <>
          <OutcomeForm
            report={report}
            lessons={lessons}
            refresh={query.refetch}
          />
          <FollowUps report={report} />
        </>
      ) : query.isError ? (
        <div className="actions">
          <p role="alert">Couldn’t load comparisons.</p>
          <button
            className="subtle"
            type="button"
            onClick={() => query.refetch()}
          >
            Retry comparisons
          </button>
        </div>
      ) : (
        <p>Loading comparisons…</p>
      )}
    </section>
  );
}
