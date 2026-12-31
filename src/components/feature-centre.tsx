import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ExternalLink, GitBranch, Plus } from 'lucide-react';
import {
  api,
  ApiError,
  type FeatureAction,
  type FeatureScope,
  type TeamFeature,
} from '../lib/api';
import { time } from './team-labels';

const key = ['purrse-features'];
export function useFeatures(enabled: boolean, watching: boolean) {
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.features(signal),
    enabled,
    refetchInterval: watching ? 5000 : 30000,
    retry: false,
    gcTime: 0,
  });
}
type Feed = ReturnType<typeof useFeatures>;

const scopes = {
  mobile: 'Mobile app',
  backend: 'Backend',
  both: 'App and backend',
};
const stages = new Map([
  ['queued', 'Queued'],
  ['planning', 'Planning'],
  ['building', 'Writing code'],
  ['checking', 'Running checks'],
  ['testing', 'Testing'],
  ['review', 'Needs your review'],
  ['approved', 'Approved internally'],
  ['releasing', 'Opening drafts'],
  ['released', 'Drafts opened'],
  ['blocked', 'Blocked'],
  ['cancelled', 'Cancelled'],
]);
export function featureStatus({ data, isError }: Feed) {
  if (isError) return 'Unavailable';
  if (!data) return 'Loading…';
  if (!data.enabled) return 'Off';
  const pending = data.features.filter((f) =>
    ['review', 'approved', 'blocked'].includes(f.state),
  ).length;
  if (pending)
    return pending + ' need' + (pending === 1 ? 's' : '') + ' attention';
  const active = data.features.filter(
    (f) => !['released', 'cancelled'].includes(f.state),
  ).length;
  return active ? active + ' active' : 'View';
}

const choices = {
  approve: [
    'Approve internally',
    'Accept this version for handoff. Opening draft pull requests requires a separate confirmation.',
  ],
  release: [
    'Open draft PRs',
    'Create draft pull requests in GitHub. Repository watchers may be notified. Merging and deploying remain manual.',
  ],
  revise: [
    'Request changes',
    'Replace the complete brief and start another attempt.',
  ],
  retry: ['Retry build', 'Start another attempt using the same brief.'],
  cancel: [
    'Cancel build',
    'Stop future work on this build. Existing branches, checks and charges may remain.',
  ],
};
type Decision = keyof typeof choices;
function decisions(state: string): Decision[] {
  switch (state) {
    case 'review':
      return ['approve', 'revise', 'cancel'];
    case 'approved':
      return ['release', 'cancel'];
    case 'blocked':
      return ['retry', 'revise', 'cancel'];
    case 'queued':
    case 'planning':
    case 'building':
    case 'checking':
    case 'testing':
      return ['cancel'];
    default:
      return [];
  }
}

function Brief({
  value,
  set,
  disabled,
}: {
  value: string;
  set: (s: string) => void;
  disabled: boolean;
}) {
  return (
    <label className="title-field">
      Feature brief
      <textarea
        rows={4}
        required
        disabled={disabled}
        minLength={10}
        maxLength={500}
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder="Let users search transaction history by merchant. Clearing the search should restore the full list."
      />
      <span>
        Use at least 10 characters. Include a testable result. Leave out private
        data and credentials. {value.length}/500
      </span>
    </label>
  );
}

type Controls = { busy: boolean; submit: (action: FeatureAction) => void };

const costs =
  'Up to three attempts, including automatic retries, and $0.30 in AI reservations per feature. Test branches and QA may use paid GitHub minutes.';

function CreateFeature({
  busy,
  submit,
  close,
}: Controls & { close: () => void }) {
  const [scope, setScope] = useState<FeatureScope>('mobile');
  const [brief, setBrief] = useState('');
  const [consent, setConsent] = useState(false);
  return (
    <form
      aria-label="New feature"
      onSubmit={(e) => {
        e.preventDefault();
        if (consent && !busy && brief.trim().length >= 10)
          submit({ action: 'create', scope, brief: brief.trim() });
      }}
    >
      <label className="title-field">
        Where should it change?
        <select
          disabled={busy}
          value={scope}
          onChange={(e) => {
            setScope(e.target.value as FeatureScope);
            setConsent(false);
          }}
        >
          {Object.entries(scopes).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <Brief value={brief} set={setBrief} disabled={busy} />
      <label className="team-option">
        <input
          type="checkbox"
          required
          disabled={busy}
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>
          I agree to start work on {scopes[scope]}. {costs}
        </span>
      </label>
      <div className="actions title-field">
        <button
          className="accent"
          disabled={busy || brief.trim().length < 10 || !consent}
        >
          Queue feature
        </button>
        <button
          type="button"
          className="subtle"
          disabled={busy}
          onClick={close}
        >
          Discard
        </button>
      </div>
    </form>
  );
}

function Actions({
  feature,
  enabled,
  busy,
  submit,
}: Controls & { feature: TeamFeature; enabled: boolean }) {
  const [choice, setChoice] = useState<Decision>();
  const [brief, setBrief] = useState(feature.brief);
  const available = decisions(feature.state).filter(
    (action) =>
      action === 'cancel' ||
      (enabled &&
        ((feature.attempt < 3 && feature.reservedCents < 30) ||
          (action !== 'retry' && action !== 'revise'))),
  );
  if (!available.length) return null;
  if (!choice || !available.includes(choice))
    return (
      <div className="actions">
        {available.map((action) => (
          <button
            type="button"
            key={action}
            className={action === 'cancel' ? 'link' : 'subtle'}
            disabled={busy}
            onClick={() => setChoice(action)}
          >
            {choices[action][0]}
          </button>
        ))}
      </div>
    );
  return (
    <form
      aria-label={choices[choice][0]}
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        const ref = { id: feature.id, version: feature.version };
        if (choice === 'revise') {
          if (brief.trim().length < 10 || brief.trim() === feature.brief)
            return;
          submit({ ...ref, action: 'revise', brief: brief.trim() });
        } else submit({ ...ref, action: choice });
      }}
    >
      <p className="title-field">
        {choices[choice][1]} {['retry', 'revise'].includes(choice) && costs}
      </p>
      {choice === 'revise' && (
        <Brief value={brief} set={setBrief} disabled={busy} />
      )}
      <div className="actions title-field">
        <button
          className="accent"
          disabled={
            busy ||
            (choice === 'revise' &&
              (brief.trim().length < 10 || brief.trim() === feature.brief))
          }
        >
          Confirm · {choices[choice][0]}
        </button>
        <button
          type="button"
          className="subtle"
          disabled={busy}
          onClick={() => setChoice(undefined)}
        >
          Go back
        </button>
      </div>
    </form>
  );
}

// Never turn free-form agent output into arbitrary links.
const githubEvidence =
  /^https:\/\/github\.com\/Staple-LLC\/purrse(?:-backend)?\/(?:actions\/runs|pull|compare|commit|tree)\/[A-Za-z0-9./_-]+$/i;
function FeatureScreens({ feature }: { feature: TeamFeature }) {
  const qa = useQuery({
    queryKey: [...key, 'qa', feature.id, feature.version],
    queryFn: ({ signal }) => api.featureQA(feature.id, signal),
    gcTime: 0,
    retry: false,
  });
  if (qa.isPending) return <p role="status">Loading test screenshots…</p>;
  if (
    qa.isError ||
    !qa.data ||
    qa.data.id !== feature.id ||
    !qa.data.images ||
    !Object.keys(qa.data.images).length
  )
    return <p>No test screenshots available for this build.</p>;
  return (
    <div className="build-gallery">
      {Object.entries(qa.data.images).map(([name, jpeg]) => (
        <figure key={name}>
          <img
            loading="lazy"
            src={'data:image/jpeg;base64,' + jpeg}
            alt={name}
          />
          <figcaption>{name}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function Build({
  feature,
  enabled,
  ...controls
}: Controls & { feature: TeamFeature; enabled: boolean }) {
  const { state, scope, updatedAt, brief, attempt, steps, note } = feature;
  const [open, setOpen] = useState(false);
  return (
    <details className="build" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <div>
          <small>
            {Object.entries(scopes).find(([id]) => id === scope)?.[1] ?? scope}{' '}
            · {time.format(updatedAt)} MYT
            {attempt > 0 ? ' · Attempt ' + attempt + '/3' : ''} · $
            {(feature.reservedCents / 100).toFixed(2)} reserved
          </small>
          <strong>{brief}</strong>
        </div>
        <span data-state={state}>{stages.get(state) ?? 'Check status'}</span>
        <ChevronDown size={16} aria-hidden />
      </summary>
      {open && (
        <>
          {note && (
            <p className={state === 'blocked' ? 'reason' : ''}>{note}</p>
          )}
          {steps.length > 0 && (
            <ol aria-label="Build evidence">
              {steps.map(({ role, status, summary, url }, index) => (
                <li key={index}>
                  <b>{role}</b> · {status}
                  <p>{summary}</p>
                  {url &&
                    githubEvidence.test(url) &&
                    !url
                      .split('/')
                      .some((part) => part === '..' || part === '.') && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link"
                      >
                        View on GitHub <ExternalLink size={13} aria-hidden />
                      </a>
                    )}
                </li>
              ))}
            </ol>
          )}
          {['review', 'approved', 'released', 'blocked'].includes(state) && (
            <FeatureScreens feature={feature} />
          )}
          {state === 'blocked' &&
            attempt < 3 &&
            feature.reservedCents >= 30 && (
              <p className="reason">
                AI reservation limit reached. No more attempts are available.
              </p>
            )}
          {state === 'blocked' && attempt >= 3 && (
            <p className="reason">
              All three attempts used. Inspect the results before starting new
              work.
            </p>
          )}
          {state === 'released' && (
            <p>
              Review the drafts in GitHub. Check merge and deployment status
              separately.
            </p>
          )}
          <Actions
            key={feature.version}
            enabled={enabled}
            feature={feature}
            {...controls}
          />
        </>
      )}
    </details>
  );
}

export default function FeatureCentre({ feed }: { feed: Feed }) {
  const [creating, setCreating] = useState(false);
  const client = useQueryClient();
  const { data, isError, refetch } = feed;
  const change = useMutation({
    mutationFn: (command: FeatureAction) => api.featureAction(command),
    networkMode: 'always',
    retry: false,
    gcTime: 0,
    onSuccess: (_, command) => {
      if (command.action === 'create') setCreating(false);
    },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: key });
    },
  });
  const controls = { busy: change.isPending, submit: change.mutate };
  const features =
    !isError && data
      ? [...data.features].sort((a, b) => b.updatedAt - a.updatedAt)
      : [];
  return (
    <section aria-label="Feature review centre" className="feature-centre">
      <div className="row shift-head">
        <h2>
          <GitBranch size={19} aria-hidden />
          Feature review centre
        </h2>
        {!isError && data?.enabled && !creating && (
          <button
            className="accent"
            disabled={change.isPending}
            onClick={() => {
              change.reset();
              setCreating(true);
            }}
          >
            <Plus size={16} aria-hidden />
            New feature
          </button>
        )}
      </div>
      <p className="explain">
        Each build can make one small edit per file in up to four supported
        existing files. You decide when to open draft pull requests. Merge and
        deployment stay manual.
      </p>
      {isError ? (
        <div className="actions">
          <p role="alert">Couldn’t load feature builds.</p>
          <button className="subtle" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <p role="status">Loading builds…</p>
      ) : (
        <>
          {!data.enabled ? (
            <p role="status">
              Feature builds are off. You may still inspect or cancel work.
            </p>
          ) : (
            creating && (
              <CreateFeature
                {...controls}
                close={() => {
                  change.reset();
                  setCreating(false);
                }}
              />
            )
          )}
          {change.isError && (
            <p role="alert">
              {change.error instanceof ApiError && change.error.status === 409
                ? 'Check the latest version, team status and limits before trying again.'
                : change.error instanceof ApiError &&
                    change.error.status === 400
                  ? 'Use 10–500 characters without private details or commands.'
                  : 'Couldn’t confirm your request. Check the list before trying again.'}
            </p>
          )}
          {change.isPending && <p role="status">Saving your request…</p>}
          {change.isSuccess && (
            <p role="status">Request saved. The list updates automatically.</p>
          )}
          {!features.length && !creating && (
            <p className="empty">No features requested yet.</p>
          )}
          {features.map((feature) => (
            <Build
              key={feature.id}
              enabled={data.enabled}
              feature={feature}
              {...controls}
            />
          ))}
        </>
      )}
    </section>
  );
}
