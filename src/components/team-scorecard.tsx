import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesColumn,
  Lightbulb,
  NotebookPen,
} from 'lucide-react';
import {
  api,
  type Desk,
  type DeskScore,
  type TeamEvaluations,
} from '../lib/api';
import { desks } from './team-labels';

type Filter = 'all' | Desk;
type Metric = Exclude<keyof DeskScore, 'desk'>;

const highlights = [
  ['reports', 'Final reports'],
  ['reviewed', 'Reviewed by Chief'],
  ['withheld', 'Replies withheld'],
  ['blocked', 'Retries exhausted'],
] as const;

const otherMetrics = [
  ['approved', 'Approved by you'],
  ['rejected', 'Rejected by you'],
  ['revised', 'Changes requested'],
  ['improved', 'Improved outcomes'],
  ['worsened', 'Worse outcomes'],
  ['needsNextStep', 'Check for a next step'],
] as const;

// weekStart is the first day of the current Kuala Lumpur week. Proposals are
// based on the preceding full week. Keep these calendar dates stable abroad.
function proposalPeriod(weekStart: string) {
  const date = new Date(weekStart + 'T00:00:00Z');
  const format = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  date.setUTCDate(date.getUTCDate() - 1);
  const end = format.format(date);
  date.setUTCDate(date.getUTCDate() - 6);
  return format.format(date) + ' – ' + end + ' MYT';
}

function change(current: number, previous: number) {
  const delta = current - previous;
  const Arrow = delta > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="score-trend">
      {delta !== 0 && <Arrow size={14} aria-hidden />}
      {delta === 0
        ? 'Same as before'
        : Math.abs(delta) + (delta > 0 ? ' more' : ' fewer')}
      <span> · was {previous}</span>
    </span>
  );
}

const sampleLabels: Record<string, string> = {
  rework: 'returned',
  screening: 'screened',
  blocked: 'stopped',
  actionability: 'flagged',
  improved: 'improved',
  worsened: 'worsened',
};

function Snapshot({ data }: { data: TeamEvaluations }) {
  const [filter, setFilter] = useState<Filter>('all');
  const include = (entry: { desk: Desk }) =>
    filter === 'all' || entry.desk === filter;
  const current = data.desks.filter(include);
  const previous = data.previousDesks.filter(include);
  const total = (scores: DeskScore[], key: Metric) =>
    scores.reduce((sum, entry) => sum + entry[key], 0);
  const lessons = data.lessons.filter(include);
  const proposals = data.proposals.filter(include);
  const activity = [...highlights, ...otherMetrics].some(
    ([key]) => total(current, key) > 0,
  );

  return (
    <>
      <div className="score-heading">
        <p>Last 7 days compared with the 7 days before.</p>
        <select
          aria-label="Filter scorecard by team member"
          value={filter}
          onChange={(event) => setFilter(event.target.value as Filter)}
        >
          <option value="all">Whole team</option>
          {data.desks.map(({ desk }) => (
            <option key={desk} value={desk}>
              {desks[desk]}
            </option>
          ))}
        </select>
      </div>
      <div className="score-metrics" aria-live="polite">
        {highlights.map(([key, label]) => {
          const value = total(current, key);
          const prior = total(previous, key);
          return (
            <div
              className="score-metric"
              key={key}
              data-alert={key === 'blocked' && value > 0}
            >
              <span>{label}</span>
              <b>{value}</b>
              {change(value, prior)}
            </div>
          );
        })}
      </div>
      {!activity && (
        <p>
          No advisory activity recorded for this selection in the last 7 days.
        </p>
      )}
      <details className="score-details">
        <summary>Decisions, outcomes and how to read the numbers</summary>
        <div className="score-secondary">
          {otherMetrics.map(([key, label]) => (
            <div key={key}>
              <span>{label}</span>
              <b>{total(current, key)}</b>
              {change(total(current, key), total(previous, key))}
            </div>
          ))}
        </div>
        <p>
          Each task counts once per measure. The Chief reviews other members’
          reports. A withheld reply can succeed on retry, so these counts can
          overlap.
        </p>
        <p>
          Decisions and outcomes use retained review records. Results can change
          for many reasons. An English wording check flags reports that may need
          a clearer next step.
        </p>
      </details>
      <div className="score-guidance">
        <div>
          <h3>
            <NotebookPen size={17} aria-hidden />
            What the team is learning
          </h3>
          <p>Guidance for upcoming work from the last 7 days.</p>
          {lessons.length ? (
            <ul>
              {lessons.map(({ desk, kind, count, lesson }) => (
                <li data-desk={desk} key={desk + kind}>
                  <strong>{desks[desk]}</strong>
                  <small>
                    {count} {sampleLabels[kind] ?? 'observed'}
                  </small>
                  <p>{lesson}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="score-empty">No new lessons yet.</p>
          )}
        </div>
        <div>
          <h3>
            <Lightbulb size={17} aria-hidden />
            Improvements to consider
          </h3>
          <p>{proposalPeriod(data.weekStart)} · Suggestions only</p>
          {proposals.length ? (
            <ul>
              {proposals.map(({ desk, kind, count, proposal }) => (
                <li data-desk={desk} key={desk + kind}>
                  <strong>{desks[desk]}</strong>
                  <small>
                    {count} {sampleLabels[kind] ?? 'observed'}
                  </small>
                  <p>{proposal}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="score-empty">No proposals from last week.</p>
          )}
        </div>
      </div>
    </>
  );
}

export default function TeamScorecard() {
  const query = useQuery({
    queryKey: ['purrse-evaluations'],
    queryFn: ({ signal }) => api.evaluations(signal),
    refetchInterval: 60000,
    gcTime: 0,
    retry: false,
  });
  return (
    <section className="team-scorecard" aria-label="Weekly scorecard">
      <h2>
        <ChartNoAxesColumn size={20} aria-hidden />
        Weekly scorecard
      </h2>
      {query.isError ? (
        <div className="actions">
          <p role="alert">Couldn’t load the team scorecard.</p>
          <button
            className="subtle"
            type="button"
            disabled={query.isFetching}
            onClick={() => query.refetch()}
          >
            Retry scorecard
          </button>
        </div>
      ) : !query.data ? (
        <p role="status">Loading the weekly scorecard…</p>
      ) : !query.data.enabled ? (
        <p>
          The scorecard is off. Turn on Learn from team results in Settings →
          Team controls and enable learning in Knowledge.
        </p>
      ) : (
        <Snapshot data={query.data} />
      )}
    </section>
  );
}
