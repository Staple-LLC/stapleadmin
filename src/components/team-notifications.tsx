import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import {
  api,
  type WhatsAppAlerts,
  type WhatsAppAlertSettings,
} from '../lib/api';
import { time } from './team-labels';

const queryKey = ['purrse-notifications'];
const topics = [
  [
    'morning',
    'Morning briefing',
    'At 09:00, see your priorities and a separate count of recent team checks that still need attention.',
  ],
  [
    'urgent',
    'Urgent alerts',
    'Repeated service check failures or fatal app errors detected by monitoring. For alerts about tasks you assigned, also enable Blocked task alerts in Team controls.',
  ],
  ['approvals', 'Review requests', 'New reports that need your approval'],
  ['evening', 'Evening recap', 'Today’s progress at 18:00 daily'],
  ['weekly', 'Weekly summary', 'Last week’s results on Mondays at 09:00'],
] as const;

function settings({
  enabled,
  morning,
  urgent,
  approvals,
  evening,
  weekly,
}: WhatsAppAlerts): WhatsAppAlertSettings {
  return { enabled, morning, urgent, approvals, evening, weekly };
}

function delivery(data: WhatsAppAlerts, scheduled: boolean) {
  if (!scheduled) return 'Alerts pause while the team schedule is paused.';
  if (!data.available)
    return 'WhatsApp sending is unavailable. You can still save your preferences.';
  if (data.attemptsToday >= 10 || data.alertsToday >= 6)
    return 'Daily limit reached. Attempt counts reset at midnight MYT.';
  if (!data.templateReady && !data.windowOpen)
    return 'Message the team to open a 24-hour reply window. Sending outside that window needs an approved template.';
  return null;
}

function AlertEditor({
  initial,
  busy,
  save,
  cancel,
}: {
  initial: WhatsAppAlertSettings;
  busy: boolean;
  save: (settings: WhatsAppAlertSettings) => void;
  cancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [consent, setConsent] = useState(false);
  const selected = topics.some(([key]) => draft[key]);
  return (
    <form
      aria-label="Choose WhatsApp alerts"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && consent && selected) save({ ...draft, enabled: true });
      }}
    >
      <p className="title-field">
        Only the linked owner receives alerts. All times are in Kuala Lumpur
        (MYT).
      </p>
      {topics.map(([key, label, hint]) => (
        <label className="team-option" key={key}>
          <input
            type="checkbox"
            checked={draft[key]}
            disabled={busy}
            onChange={(event) =>
              setDraft({ ...draft, [key]: event.target.checked })
            }
          />
          <span>
            <strong>{label}</strong>
            <span>{hint}</span>
          </span>
        </label>
      ))}
      <label className="team-option">
        <input
          type="checkbox"
          required
          disabled={busy}
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
        />
        <span>
          <strong>I agree to messaging charges</strong>
          <span>
            Twilio and applicable Meta fees are separate from the AI budget.
          </span>
        </span>
      </label>
      {!selected && (
        <p className="title-field" role="alert">
          Choose at least one alert.
        </p>
      )}
      <div className="actions title-field">
        <button
          type="button"
          className="subtle"
          disabled={busy}
          onClick={cancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="accent"
          disabled={busy || !consent || !selected}
        >
          {busy
            ? 'Saving…'
            : initial.enabled
              ? 'Save changes'
              : 'Turn on paid alerts'}
        </button>
      </div>
    </form>
  );
}

export default function TeamNotifications({
  scheduled = true,
}: {
  scheduled?: boolean;
}) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey,
    queryFn: ({ signal }) => api.getWhatsAppAlerts(signal),
    refetchInterval: 60000,
    gcTime: 0,
    retry: false,
  });
  const update = useMutation({
    mutationFn: (next: WhatsAppAlertSettings) => api.updateWhatsAppAlerts(next),
    // Never queue a paid opt-in to run when a disconnected device comes online.
    networkMode: 'always',
    retry: false,
    gcTime: 0,
    onSuccess: async (saved) => {
      // A poll started during the save can still return the old preferences.
      await client.cancelQueries({ queryKey });
      client.setQueriesData({ queryKey }, saved);
      setEditing(false);
    },
    onError: () => refetch(),
  });
  const paused = data && delivery(data, scheduled);

  return (
    <section className="learning notifications" aria-label="WhatsApp alerts">
      <div className="row shift-head">
        <h2>
          <Bell size={20} aria-hidden />
          WhatsApp alerts
          {data && !isError && (
            <span
              className="schedule-state"
              data-ready={data.enabled && !paused}
            >
              {!data.enabled ? 'Off' : paused ? 'Paused' : 'On'}
            </span>
          )}
        </h2>
        {data && !isError && !editing && (
          <div className="actions">
            {data.enabled && (
              <button
                type="button"
                className="subtle"
                disabled={update.isPending}
                onClick={() =>
                  update.mutate({ ...settings(data), enabled: false })
                }
              >
                Turn off alerts
              </button>
            )}
            <button
              type="button"
              className="subtle"
              disabled={update.isPending}
              onClick={() => {
                update.reset();
                setEditing(true);
              }}
            >
              {data.enabled ? 'Edit alerts' : 'Set up alerts'}
            </button>
          </div>
        )}
      </div>
      {isError ? (
        <div className="actions">
          <p role="alert">Couldn’t load your WhatsApp settings.</p>
          <button className="subtle" type="button" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      ) : !data ? (
        <p>Loading alert settings…</p>
      ) : (
        <>
          <p>
            {data.enabled
              ? topics
                  .filter(([key]) => data[key])
                  .map(([, label]) => label)
                  .join(' · ')
              : 'Get team updates and review requests on your linked WhatsApp number.'}
          </p>
          <p>
            {data.attemptsToday} of 10 outgoing attempts today, including{' '}
            {data.alertsToday} of 6 alert attempts. Replies and failed sends
            count toward the total.
          </p>
          {(data.enabled || editing) && (
            <>
              {paused && <p className="reason">{paused}</p>}
              {!data.templateReady && data.windowOpen && (
                <p>
                  Alerts can only be sent within 24 hours of your latest message
                  until an approved template is configured.
                </p>
              )}
              {data.enabled && (
                <p>
                  Text <code>STOP ALERTS</code> to turn off alerts. Replies stay
                  on.
                </p>
              )}
            </>
          )}
          {editing && (
            <AlertEditor
              key={JSON.stringify(settings(data))}
              initial={settings(data)}
              busy={update.isPending}
              save={update.mutate}
              cancel={() => {
                setEditing(false);
                update.reset();
              }}
            />
          )}
          {update.isError && (
            <p role="alert">
              Couldn’t confirm the change. Check the current settings before
              trying again.
            </p>
          )}
          {update.isSuccess && <p role="status">WhatsApp settings saved.</p>}
          {data.history.length > 0 && (
            <details>
              <summary>Recent alert attempts ({data.history.length})</summary>
              <ul>
                {data.history.map(({ kind, status, at }, index) => (
                  <li key={at + '-' + index} className="actions">
                    <strong>
                      {kind === 'blocked'
                        ? 'Blocked task'
                        : (topics.find(([key]) => kind === key)?.[1] ??
                          'Alert')}
                    </strong>
                    <time dateTime={new Date(at).toISOString()}>
                      {time.format(at)} MYT
                    </time>
                    {status === 'sent'
                      ? 'Accepted by Twilio'
                      : status === 'failed'
                        ? 'Failed'
                        : 'Reserved'}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
