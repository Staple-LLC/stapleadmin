import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, ScanLine } from 'lucide-react';
import { api, type UsageDay, type UsageReport } from '../lib/api';
import './ai-usage.css';

const key = ['purrse-ai-usage'];
const usd = (nano: number) =>
  '$' +
  (nano / 1e9).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: nano > 0 && nano < 10000000 ? 7 : 4,
  });
const count = (n: number) => n.toLocaleString('en-US');
const pct = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + '%' : '—';
function sums(days: UsageDay[]) {
  const sum = (k: Exclude<keyof UsageDay, 'day'>) =>
    days.reduce((s, r) => s + r[k], 0);
  return {
    spent: sum('spent'),
    held: sum('held'),
    inputs: sum('inputs'),
    outputs: sum('outputs'),
    cached: sum('cached'),
    attempts: sum('attempts'),
    accepted: sum('accepted'),
    rejected: sum('rejected'),
    scans: sum('scans'),
    assisted: sum('assisted'),
  };
}

function Budget({ report }: { report: UsageReport }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<{ value: string; version: number } | null>(
    null,
  );
  const update = useMutation({
    mutationFn: api.changeAiBudget,
    onSuccess: async () => {
      setEdit(null);
      await qc.invalidateQueries({ queryKey: key });
    },
  });
  const cents = edit ? Math.round(Number(edit.value) * 100) : 0;
  return edit ? (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!update.isPending && cents >= 0 && cents <= report.ceilingCents)
          update.mutate({ cents, version: edit.version });
      }}
    >
      <label>
        Monthly limit (USD){' '}
        <input
          type="number"
          min="0"
          max={report.ceilingCents / 100}
          step="0.01"
          required
          value={edit.value}
          onChange={(e) => setEdit({ ...edit, value: e.target.value })}
        />
      </label>
      <button disabled={update.isPending} type="submit">
        {cents === 0 ? 'Pause AI' : 'Save limit'}
      </button>
      <button
        disabled={update.isPending}
        type="button"
        onClick={() => setEdit(null)}
      >
        Cancel
      </button>
      <small>
        Up to {usd(report.ceilingCents * 1e7)}. Zero pauses new calls. Changes
        apply now and to future months.
      </small>
      {update.isError && (
        <p role="alert">Could not save. Refresh and reopen the editor.</p>
      )}
    </form>
  ) : (
    <button
      onClick={() => {
        update.reset();
        setEdit({
          value: (report.budgetCents / 100).toFixed(2),
          version: report.version,
        });
      }}
    >
      Edit budget
    </button>
  );
}

export function Report({ report: r }: { report: UsageReport }) {
  const month = r.today.slice(0, 7);
  const days = r.days.filter((d) => d.day.startsWith(month));
  const previous = r.days.filter((d) => !d.day.startsWith(month));
  const m = sums(days),
    prior = sums(previous);
  const budget = r.budgetCents * 1e7,
    used = m.held + m.spent,
    left = Math.max(0, budget - used);
  const threshold = budget
    ? [100, 80, 50].find((n) => used * 100 >= budget * n)
    : null;
  const now = new Date(r.today + 'T00:00:00Z');
  const length = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const peak = Math.max(1, ...r.days.map((d) => d.spent));
  const settled = m.accepted + m.rejected;
  const active = r.configured && left >= 1e7;
  return (
    <>
      <div className="acu-line">
        <strong>
          <ScanLine size={19} /> Receipt scanning
        </strong>
        <span>
          {now.toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
          })}{' '}
          · UTC
        </span>
      </div>
      <section className="acu-hero">
        <div className="acu-line">
          <div>
            <small>Estimated spend · USD</small>
            <h2>
              {usd(m.spent)} <span>of {usd(budget)}</span>
            </h2>
          </div>
          <Budget report={r} />
        </div>
        <div
          className="acu-track"
          aria-label="Monthly budget used"
          role="meter"
          aria-valuenow={budget ? Math.min(100, (100 * used) / budget) : 0}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i
            style={{
              width: budget
                ? Math.min(100, (100 * m.spent) / budget) + '%'
                : '0%',
            }}
          />
          <i style={{ width: budget ? (100 * m.held) / budget + '%' : '0%' }} />
        </div>
        <div className="acu-line">
          <span>
            {usd(left)} remaining · {usd(m.held)} reserved
          </span>
          <span>
            {active
              ? 'Enabled'
              : !r.configured
                ? 'Provider not configured'
                : !budget
                  ? 'Paused'
                  : 'Insufficient balance for a new hold'}
          </span>
        </div>
      </section>
      {threshold && (
        <p className="acu-alert" role="alert">
          {threshold}% budget threshold reached, including reservations.
        </p>
      )}
      <div className="acu-grid">
        {[
          [
            'AI attempts',
            count(m.attempts),
            count(m.attempts - settled) + ' unresolved',
          ],
          [
            'Verified suggestions',
            pct(m.accepted, settled),
            count(m.accepted) + ' of ' + count(settled) + ' settled calls',
          ],
          [
            'Average cost',
            settled ? usd(m.spent / settled) : '—',
            'Per settled call',
          ],
          [
            'Projected spend',
            settled ? usd((m.spent * length) / now.getUTCDate()) : '—',
            'At current pace, before cap',
          ],
        ].map(([name, value, detail]) => (
          <article key={name}>
            <small>{name}</small>
            <b>{value}</b>
            <small>{detail}</small>
          </article>
        ))}
      </div>
      <section>
        <div className="acu-line">
          <strong>Daily cost</strong>
          <small>Peak {usd(peak === 1 ? 0 : peak)}</small>
        </div>
        <div className="acu-key">
          This month · {usd(m.spent)}{' '}
          <span>Previous month · {usd(prior.spent)}</span>
        </div>
        <div className="acu-chart">
          {Array.from({ length: Math.max(length, previous.length) }, (_, i) => (
            <div
              key={i}
              title={[
                'Day ' + (i + 1),
                days[i] ? 'This month ' + usd(days[i].spent) : '',
                previous[i] ? 'Previous month ' + usd(previous[i].spent) : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              <i
                style={{ height: (100 * (days[i]?.spent ?? 0)) / peak + '%' }}
              />
              <i
                style={{
                  height: (100 * (previous[i]?.spent ?? 0)) / peak + '%',
                }}
              />
              {i % 7 === 0 && <small>{i + 1}</small>}
            </div>
          ))}
        </div>
        {!m.attempts && <small>No AI calls recorded this month.</small>}
        <details>
          <summary>Daily breakdown</summary>
          <div className="acu-table">
            <table>
              <thead>
                <tr>
                  {[
                    'Date',
                    'Calls',
                    'Input',
                    'Cached',
                    'Output',
                    'Cost',
                    'Held',
                  ].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...r.days].reverse().map((d) => (
                  <tr key={d.day}>
                    <td>{d.day}</td>
                    <td>{d.attempts}</td>
                    <td>{count(d.inputs)}</td>
                    <td>{count(d.cached)}</td>
                    <td>{count(d.outputs)}</td>
                    <td>{usd(d.spent)}</td>
                    <td>{usd(d.held)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
      <div className="acu-pair">
        <section>
          <strong>Token usage</strong>
          <small>{r.model}</small>
          <p>
            Input <b>{count(m.inputs)}</b>
          </p>
          <p>
            Of which cached <b>{count(m.cached)}</b>
          </p>
          <p>
            Output <b>{count(m.outputs)}</b>
          </p>
        </section>
        <section>
          <strong>Receipt scans</strong>
          <small>Opt-in devices only · {count(m.scans)} reported</small>
          <p>
            Local only <b>{count(m.scans - m.assisted)}</b>
          </p>
          <p>
            AI requested <b>{count(m.assisted)}</b>
          </p>
          <p>
            Local share <b>{pct(m.scans - m.assisted, m.scans)}</b>
          </p>
        </section>
      </div>
      <small>
        Costs use provider token counts and configured rates. Each request holds
        $0.01 until usage is known. The separate Purrse agent budget is
        excluded.
      </small>
    </>
  );
}

export default function AiUsage() {
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.aiUsage(signal),
    retry: false,
    refetchInterval: 60000,
    gcTime: 0,
  });
  return (
    <div className="acu">
      <div className="acu-line">
        <div>
          <small>PURRSE / OPERATIONS</small>
          <h1>AI Usage &amp; Costs</h1>
        </div>
        <button
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {query.isPending ? (
        <p role="status">Loading usage…</p>
      ) : query.isError ? (
        <p role="alert">
          Usage is unavailable. Check the Purrse connection and refresh.
        </p>
      ) : (
        <Report report={query.data} />
      )}
    </div>
  );
}
