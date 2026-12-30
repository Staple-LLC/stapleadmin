import type { Desk, TeamJob } from '../lib/api';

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
export const time = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kuala_Lumpur',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
