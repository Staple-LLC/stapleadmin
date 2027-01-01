import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, SlidersHorizontal, Timer } from 'lucide-react';
import { api, type TeamSwitch, type Desk } from '../lib/api';
import { desks, time } from './team-labels';

const options: [TeamSwitch, string, string][] = [
  [
    'conversation',
    'Natural replies',
    'Let the Chief acknowledge corrections directly. A message never grants access to publish or deploy.',
  ],
  [
    'knowledge',
    'Shared product notes',
    'Use relevant handoffs across desks. With natural replies on, selected product corrections persist until forgotten. Requires automatic learning.',
  ],
  [
    'investigations',
    'Investigate live signals',
    'Replace rotating assignments with checks based on recent evidence. Briefings include a priority when available.',
  ],
  [
    'escalation',
    'Blocked task alerts',
    'Get a WhatsApp alert if a task you assigned still needs help after a retry. Routine team checks stay in HQ. Requires urgent alerts. At most one blocked task alert every six hours. Messaging charges may apply.',
  ],
  [
    'evaluation',
    'Learn from team results',
    'Use recent reviews and measured outcomes to guide proposals. Requires automatic learning. Weekly suggestions never edit instructions.',
  ],
  [
    'tracing',
    'AI call history',
    'Keep timing, model, task number when available and token counts for up to 30 days. No prompts or answers.',
  ],
];
const key = ['purrse-controls'];
export default function TeamControls({
  history = false,
}: {
  history?: boolean;
}) {
  const client = useQueryClient();
  const [confirm, setConfirm] = useState<TeamSwitch | null>(null);
  const state = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.controls(signal),
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
  });
  const change = useMutation({
    mutationFn: api.changeSwitch,
    networkMode: 'always',
    retry: false,
    gcTime: 0,
    onSuccess: async (data) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, data);
      setConfirm(null);
      for (const name of [
        'purrse-office',
        'purrse-evaluations',
        'purrse-knowledge',
      ])
        void client.invalidateQueries({ queryKey: [name] });
    },
    onError: () => {
      setConfirm(null);
      void state.refetch();
    },
  });
  if (state.isError)
    return (
      <button className="subtle" onClick={() => state.refetch()}>
        Retry loading {history ? 'call history' : 'team controls'}
      </button>
    );
  if (!state.data) return <p role="status">Loading team settings…</p>;
  const { calls, switches } = state.data;
  if (history)
    return (
      <section className="hq-card control-list" aria-label="AI call history">
        <h2>
          <Timer size={18} aria-hidden /> AI call history
        </h2>
        {!switches.tracing ? (
          <p>
            Turn on AI call history under Settings → Team controls to see new
            requests.
          </p>
        ) : (
          <>
            <p>
              The latest 50 requests. A response can still be withheld during
              review. Token counts come from the provider. Budget reservations
              appear under Schedule &amp; budget.
            </p>
            {!calls.length ? (
              <p>No requests recorded yet.</p>
            ) : (
              calls.map((call, i) => (
                <div className="trace-line" key={i}>
                  <span>
                    <b>
                      {desks[call.desk as Desk] ?? call.desk} · {call.purpose}
                      {call.task ? ' #' + call.task : ''}
                    </b>
                    <small>
                      {time.format(call.at)} MYT · {call.model}
                    </small>
                  </span>
                  <span>
                    {call.success ? 'Received' : 'Failed'} ·{' '}
                    {(call.ms / 1000).toFixed(2)}s
                    <small>
                      {call.input ?? '—'} tokens in · {call.output ?? '—'} out
                    </small>
                  </span>
                </div>
              ))
            )}
          </>
        )}
      </section>
    );
  return (
    <section className="hq-card control-list" aria-label="Team controls">
      <h2>
        <SlidersHorizontal size={18} aria-hidden /> Team controls
      </h2>
      <p>
        Each change applies to future work. Turning a feature off keeps existing
        records and approval rules in place.
      </p>
      {options.map(([feature, title, help]) => {
        const on = switches[feature];
        return (
          <div className="control-item" key={feature}>
            <div>
              <strong>{title}</strong>
              <p>{help}</p>
            </div>
            {confirm === feature && !on ? (
              <div className="control-actions">
                <button
                  type="button"
                  disabled={change.isPending}
                  className="subtle"
                  onClick={() => setConfirm(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={change.isPending}
                  className="primary-task"
                  onClick={() => change.mutate({ feature, enabled: true })}
                >
                  Confirm <ArrowRight size={15} aria-hidden />
                </button>
              </div>
            ) : (
              <button
                className="team-toggle"
                role="switch"
                aria-label={title}
                aria-checked={on}
                disabled={change.isPending}
                onClick={() => {
                  change.reset();
                  if (on) change.mutate({ feature, enabled: false });
                  else setConfirm(feature);
                }}
              >
                {on ? 'On' : 'Off'}
              </button>
            )}
          </div>
        );
      })}
      {change.isError && (
        <p role="alert">
          Couldn’t confirm that change. Check the setting before retrying.
        </p>
      )}
      {change.isSuccess && <p role="status">Saved.</p>}
    </section>
  );
}
