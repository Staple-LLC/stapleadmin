import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Desk } from '../lib/api';
import { desks } from './team-labels';
import type { Page } from './office-dashboard';
const metrics = {
  activity: 'Weekly app openers',
  expenses: 'Weekly expense loggers',
  onboarding: 'Onboarding completion (%)',
  retention: 'Weekly return rate (%)',
};
const key = ['purrse-growth'];
export default function Growth({ go }: { go: (page: Page) => void }) {
  const client = useQueryClient();
  const [metric, choose] = useState('activity');
  const [confirm, setConfirm] = useState('');
  const { data, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.growth(signal),
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
  });
  const change = useMutation({
    mutationFn: api.changeGrowth,
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    onSuccess: async (next) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, next);
      setConfirm('');
      void client.invalidateQueries({ queryKey: ['purrse-office'] });
    },
  });
  if (isError)
    return <button onClick={() => refetch()}>Retry loading goals</button>;
  if (!data) return <p role="status">Loading goals…</p>;
  const rate = (m: string) => ['retention', 'onboarding'].includes(m);
  function action(path: string, label: string) {
    return confirm === path ? (
      <span className="control-actions">
        <button
          disabled={change.isPending}
          onClick={() => change.mutate({ path })}
        >
          Confirm {label.toLowerCase()}
        </button>
        <button disabled={change.isPending} onClick={() => setConfirm('')}>
          Cancel
        </button>
      </span>
    ) : (
      <button
        disabled={change.isPending}
        onClick={() => {
          change.reset();
          setConfirm(path);
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <div className="growth">
      <header>
        <h2>Goals &amp; projects</h2>
        <p>
          Marketing proposes an idea, Operations checks it and Engineering
          outlines the work. The Chief brings one recommendation to you.
        </p>
      </header>
      {(!data.scheduled || !data.monitoring) && (
        <p role="status">
          Projects need scheduling and monitoring turned on.{' '}
          <button onClick={() => go(!data.scheduled ? 'settings' : 'health')}>
            Check settings
          </button>
        </p>
      )}
      {change.isError && (
        <p role="alert">
          {change.error.message || 'Could not save. Check your connection.'}
        </p>
      )}
      {data.goals.map((g) => {
        const fmt = (v: number | null) =>
          v === null
            ? '—'
            : v.toLocaleString('en', { maximumFractionDigits: 2 }) +
              (rate(g.metric) ? '%' : '');
        return (
          <section className="hq-card" key={g.id}>
            <div className="growth-row">
              <h3>{g.label}</h3>
              <b>{g.status}</b>
            </div>
            <strong>
              {fmt(g.current)} / {fmt(g.target)}
            </strong>
            {g.current !== null && (
              <progress
                aria-label={g.label}
                value={Math.min(g.current, g.target)}
                max={g.target}
              />
            )}
            <p>
              Started at {fmt(g.baseline)} · Due {g.deadline} MYT
            </p>
            {g.steps.length > 0 && (
              <ol>
                {g.steps.map((s) => (
                  <li key={s.desk}>
                    {desks[s.desk]} {s.task ? '#' + s.task : ''} ·{' '}
                    {s.state === 'approval' ? 'Your review' : s.state}
                  </li>
                ))}
              </ol>
            )}
            <div className="growth-row">
              {g.steps.length > 0 && (
                <button onClick={() => go('tasks')}>Open task board</button>
              )}
              {action('/' + g.id + '/stop', 'End goal')}
            </div>
          </section>
        );
      })}
      <section className="hq-card">
        <h3>Set a target</h3>
        <p>
          Counts use distinct analytics IDs over seven days. Onboarding measures
          completion within 24 hours. Weekly returns compare consecutive weeks.
        </p>
        <form
          key={data.goals.length}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            change.mutate({
              path: '',
              body: {
                metric,
                target: Number(form.get('target')),
                deadline: String(form.get('deadline')),
              },
            });
          }}
        >
          <label>
            Metric
            <select value={metric} onChange={(e) => choose(e.target.value)}>
              {Object.entries(metrics).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Target{rate(metric) ? ' (%)' : ''}
            <input
              key={metric}
              required
              name="target"
              type="number"
              min="1"
              max={rate(metric) ? 100 : 100000000}
            />
          </label>
          <label>
            Deadline (MYT)
            <input required name="deadline" type="date" />
          </label>
          <p>
            Saving allows one new advisory project per goal every seven days
            when reliable data is below target. Uses the shared $30 monthly
            allowance. No releases or campaign launches.
          </p>
          <button
            disabled={
              change.isPending || data.goals.some((g) => g.metric === metric)
            }
            type="submit"
          >
            {data.goals.some((g) => g.metric === metric)
              ? 'Goal already set'
              : 'Set goal'}
          </button>
        </form>
      </section>
      <section className="hq-card">
        <h3>Coaching trials</h3>
        <p>
          Each trial needs four recent decisions including two revisions or
          rejections. The team replays two returned briefs within the AI budget.
          A writing checklist must improve before a trial begins. After four new
          decisions, guidance stays only while the approval rate beats its
          starting level. Small samples are directional.
        </p>
        <p>
          Weekly checks can start one trial per eligible desk. Each replay
          reserves up to $0.02. Turning checks off leaves existing trials
          running. Stopped or reverted trials require a manual restart.
        </p>
        {(data.learning || data.automatic) &&
          action(
            data.automatic ? '/automatic/off' : '/automatic/on',
            data.automatic ? 'Disable weekly checks' : 'Enable weekly checks',
          )}
        {!data.learning && (
          <p>
            Enable automatic learning and Learn from team results to run trials.
          </p>
        )}
        {(Object.keys(desks) as Desk[]).map((d) => {
          const r = data.rules.find((x) => x.desk === d);
          const running =
            r && ['trial', 'active', 'pending', 'checking'].includes(r.state);
          return (
            <article key={d}>
              <div className="growth-row">
                <b>{desks[d]}</b>
                {(running || data.learning) &&
                  action(
                    '/guidance/' + d + '/' + (running ? 'stop' : 'trial'),
                    running ? 'Stop ' + desks[d] : 'Try ' + desks[d],
                  )}
              </div>
              {r && (
                <p>
                  {data.learning ? r.state : 'Paused'} · Started at {r.baseline}
                  % ·{' '}
                  {r.measured === null
                    ? 'Awaiting decisions'
                    : r.measured + '% across ' + r.samples + ' decisions'}
                  <br />
                  {r.guidance}
                </p>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
