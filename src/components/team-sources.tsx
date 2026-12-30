import { useMutation } from '@tanstack/react-query';
import {
  Activity,
  ChartColumn,
  ChevronDown,
  Database,
  RefreshCw,
  Server,
  Smartphone,
} from 'lucide-react';
import { api, ApiError, type OfficeSource } from '../lib/api';

const providers = {
  posthog: { name: 'PostHog', Icon: ChartColumn },
  sentry: { name: 'Sentry', Icon: Activity },
  mobile: { name: 'GitHub · Mobile', Icon: Smartphone },
  backend: { name: 'GitHub · Backend', Icon: Server },
};
const states = {
  disconnected: [
    'Not connected',
    'Configure read access on the server to connect this source.',
  ],
  pending: ['Pending', 'Waiting for the first check.'],
  refreshing: ['Checking', 'A source check is in progress.'],
  ready: ['Verified', 'The check returned no details.'],
  stale: ['Outdated', 'The last snapshot is too old to use.'],
  error: ['Unavailable', 'Couldn’t reach this source or verify its response.'],
  denied: [
    'Access denied',
    'Check the read permissions for this source on the server.',
  ],
  limited: [
    'Rate limited',
    'The provider has temporarily limited requests. Try again later.',
  ],
};
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function Source({ source }: { source: OfficeSource }) {
  const { status, checkedAt, updatedAt, facts } = source;
  const { name, Icon } = providers[source.id];
  const [label, description] = states[status];
  return (
    <details data-source={status}>
      <summary>
        <Icon aria-hidden size={18} />
        <span>
          {name}
          {checkedAt != null && (
            <time>Checked {clock.format(checkedAt)} MYT</time>
          )}
        </span>
        <b>{label}</b>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <div>
        {updatedAt != null && (
          <time>Last snapshot · {clock.format(updatedAt)} MYT</time>
        )}
        {status === 'ready' && facts.length > 0 ? (
          <ul>
            {facts.map((fact, i) => (
              <li key={i}>{fact}</li>
            ))}
          </ul>
        ) : (
          <p>{description}</p>
        )}
      </div>
    </details>
  );
}

type Props = {
  sources: OfficeSource[];
  now: number;
  refresh: () => Promise<unknown>;
};
export default function TeamSources({ sources, now, refresh }: Props) {
  const { mutate, isPending, error, isSuccess, variables } = useMutation({
    mutationFn: (_at: number) => api.refreshSources(),
    retry: false,
    onSettled: async () => {
      await refresh();
    },
  });
  const ready = sources.filter((s) => s.status === 'ready').length;
  const configured = sources.filter((s) => s.status !== 'disconnected');
  const checking =
    isPending || configured.some((s) => s.status === 'refreshing');
  const eligible = configured.some(
    (s) => s.checkedAt == null || now - s.checkedAt >= 300000,
  );
  return (
    <section className="sources" aria-label="Agent sources">
      <div className="row shift-head">
        <h2>
          <Database size={20} aria-hidden /> Agent sources
          <span>
            {ready} of {sources.length} verified
          </span>
        </h2>
        <button
          type="button"
          className="subtle"
          disabled={checking || !eligible}
          onClick={() => mutate(now)}
        >
          <RefreshCw size={15} aria-hidden />
          {checking ? 'Checking…' : 'Refresh sources'}
        </button>
      </div>
      <p className="explain">
        {configured.length === 0
          ? 'Connect read-only sources on the server to give agents current information.'
          : 'Checks run hourly while the team schedule is on. You can refresh each source once every five minutes.'}
      </p>
      <div className="source-grid">
        {sources.map((s) => (
          <Source key={s.id} source={s} />
        ))}
      </div>
      {error ? (
        <p role="alert">
          {error instanceof ApiError && error.status === 403
            ? 'Only owners can refresh sources.'
            : 'Couldn’t confirm the refresh. Check the source times before trying again.'}
        </p>
      ) : (
        isSuccess &&
        now - variables < 10000 && (
          <p role="status">
            Refresh requested. The results update here automatically.
          </p>
        )
      )}
      <p className="source-help">
        On WhatsApp, try <code>sources</code> or <code>refresh sources</code>.
      </p>
    </section>
  );
}
