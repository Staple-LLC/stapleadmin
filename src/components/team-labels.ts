import type { Desk, Investigation, TeamJob } from '../lib/api';

export const desks: Record<Desk, string> = {
  engineering: 'Engineering',
  marketing: 'Marketing',
  operations: 'Operations',
  chief: 'Chief of Staff',
};
export const stages: Record<TeamJob['state'], string> = {
  backlog: 'Backlog',
  queued: 'Queued',
  running: 'In progress',
  review: 'Chief review',
  approval: 'Needs your review',
  completed: 'Completed',
  blocked: 'Blocked',
};
export const findings: Record<Investigation['outcome'], string> = {
  verified: 'Verified',
  partial: 'Partly verified',
  monitoring: 'Monitoring',
  inconclusive: 'Inconclusive',
  needs_owner: 'Needs your input',
};

export function fullReport(job: TeamJob) {
  return (
    !!job.result &&
    !/^Partial review · /m.test(job.result) &&
    (!job.investigation || job.investigation.outcome === 'verified')
  );
}

export function ownerProposal(job: TeamJob) {
  return (
    job.state === 'approval' &&
    job.source === 'owner' &&
    !job.decision &&
    !!job.result &&
    (!job.investigation ||
      ['verified', 'partial'].includes(job.investigation.outcome))
  );
}

// The WhatsApp version of a finding can also be in the legacy reason or
// report fields. Keep any distinct advice and the Chief's briefing topic.
export function taskNotes({ investigation, reason, result, title }: TeamJob) {
  let topic: string | undefined;
  if (investigation) {
    const { summary, nextStep } = investigation;
    const message = (summary + ' ' + nextStep).trim();
    if (reason === summary || reason === message) reason = null;
    if (result === summary || result === message) result = null;
    else if (result?.endsWith('\n' + message)) {
      const intro = result.slice(0, -message.length - 1).trim();
      if (intro.includes('\n')) result = intro;
      else {
        if (intro !== title) topic = intro;
        result = null;
      }
    }
  }
  return { topic, reason, result };
}

export function findingLabel(job: TeamJob) {
  if (!job.investigation) return;
  if (job.state === 'completed' && job.investigation.outcome === 'needs_owner')
    return 'Closed';
  return findings[job.investigation.outcome];
}

export function taskLabel(job: TeamJob) {
  const finding = findingLabel(job);
  if (!finding) return stages[job.state];
  return job.state === 'completed'
    ? finding
    : stages[job.state] + ' · ' + finding;
}

export const time = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
