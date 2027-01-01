import { type ReactNode, useState } from 'react';
import {
  ChevronDown,
  CircleCheck,
  CircleHelp,
  Eye,
  Radar,
  TriangleAlert,
} from 'lucide-react';
import type { OfficeMonitoring, TeamJob, WorkAction } from '../lib/api';
import { desks, taskLabel, taskNotes, time } from './team-labels';

const levels = {
  alert: { order: 0, label: 'Alert', Icon: TriangleAlert },
  watch: { order: 1, label: 'Watching', Icon: Eye },
  unknown: { order: 2, label: 'Unknown', Icon: CircleHelp },
  healthy: { order: 3, label: 'Healthy', Icon: CircleCheck },
};

type Check = OfficeMonitoring['checks'][number];

function Reading({ check, job }: { check: Check; job?: TeamJob }) {
  const { Icon, label } = levels[check.status];
  const notes = job && taskNotes(job);
  return (
    <details data-health={check.status} data-desk={check.desk}>
      <summary>
        <Icon size={18} aria-hidden />
        <span>
          {check.label}
          <small>
            {desks[check.desk]}
            {check.taskId && (
              <>
                {' '}
                · Task #{check.taskId}
                {job && ' · ' + taskLabel(job)}
              </>
            )}
          </small>
        </span>
        <b>{label}</b>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <div>
        {check.checkedAt != null && (
          <time dateTime={new Date(check.checkedAt).toISOString()}>
            Checked {time.format(check.checkedAt)} MYT
          </time>
        )}
        {check.detail !== job?.investigation?.summary && <p>{check.detail}</p>}
        {check.status === 'alert' && !check.taskId && (
          <p>Review deferred by the daily limit or 24-hour cooldown.</p>
        )}
        {job ? (
          <div className="monitor-report">
            <h3>{job.title}</h3>
            {notes?.reason && <p className="reason">{notes.reason}</p>}
            {notes?.topic && (
              <p>
                <b>{notes.topic}</b>
              </p>
            )}
            {job.investigation && (
              <p>
                {job.investigation.summary} {job.investigation.nextStep}
              </p>
            )}
            {notes?.result && <p>{notes.result}</p>}
          </div>
        ) : (
          check.taskId && <p>This task is no longer on the board.</p>
        )}
      </div>
    </details>
  );
}

type Props = {
  monitoring: OfficeMonitoring;
  scheduled: boolean;
  jobs: TeamJob[];
  busy: boolean;
  submit: (action: WorkAction) => void;
  notice: ReactNode;
};

export default function TeamMonitoring({
  monitoring,
  scheduled,
  jobs,
  busy,
  submit,
  notice,
}: Props) {
  const { enabled, available, checkedAt, checks } = monitoring;
  const [confirm, setConfirm] = useState(false);
  const active = enabled && available && scheduled;
  const state = !enabled
    ? 'Off'
    : !available
      ? 'Unavailable'
      : !scheduled
        ? 'Paused'
        : 'On';
  const status = !available
    ? 'Monitoring is unavailable while the cloud worker is offline.'
    : !scheduled
      ? 'Checks and reviews are paused until you resume the team schedule.'
      : enabled && !checks.length
        ? 'Waiting for the first scan.'
        : null;
  const latest = [...checks].sort(
    (a, b) => levels[a.status].order - levels[b.status].order,
  );
  const reports = new Map(
    jobs.filter((job) => job.source === 'monitor').map((job) => [job.id, job]),
  );
  const alerts = checks.filter((check) => check.status === 'alert').length;
  const button = enabled ? 'Turn off monitoring' : 'Turn on monitoring';
  return (
    <section className="monitoring" aria-label="Automatic monitoring">
      <div className="row shift-head">
        <h2>
          <Radar size={20} aria-hidden />
          Automatic monitoring
          <span className="schedule-state" data-ready={active}>
            {state}
          </span>
        </h2>
        {!confirm && (
          <button
            className="subtle"
            type="button"
            disabled={busy || (!available && !enabled)}
            onClick={() => setConfirm(true)}
          >
            {button}
          </button>
        )}
      </div>
      <p>
        When active, agents check API health and pending reviews every 5
        minutes, GitHub every 15 minutes, and PostHog and Sentry hourly.
      </p>
      {status && <p className="monitor-message">{status}</p>}
      {confirm && (
        <div className="actions learning-confirm">
          <p>
            {enabled
              ? 'Stop pending monitoring reviews and clear the latest readings? Existing tasks stay in your history.'
              : 'Agents read aggregate data and check Purrse’s public health endpoint. They can start up to 4 internal reviews a day using your existing AI budget. Monitoring leaves GitHub unchanged. Urgent alerts can reach you on WhatsApp if you enable them separately.'}
          </p>
          <button
            type="button"
            className="subtle"
            onClick={() => setConfirm(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="accent"
            disabled={busy || (!available && !enabled)}
            onClick={() => {
              setConfirm(false);
              submit({ action: enabled ? 'monitor-off' : 'monitor-on' });
            }}
          >
            {enabled ? 'Stop monitoring' : 'Start monitoring'}
          </button>
        </div>
      )}
      {notice}
      {enabled && latest.length > 0 && (
        <>
          <div className="row monitor-scan">
            <span>
              {alerts} {alerts === 1 ? 'alert' : 'alerts'} across{' '}
              {latest.length} {latest.length === 1 ? 'check' : 'checks'}
            </span>
            {checkedAt != null && (
              <time dateTime={new Date(checkedAt).toISOString()}>
                Last scan · {time.format(checkedAt)} MYT
              </time>
            )}
          </div>
          <div className="source-grid">
            {latest.map((check) => (
              <Reading
                key={check.id}
                check={check}
                job={check.taskId ? reports.get(check.taskId) : undefined}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
