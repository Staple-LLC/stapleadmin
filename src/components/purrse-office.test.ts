// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';

const button = (selector: string) =>
  document.querySelector<HTMLButtonElement>(selector)!;
const content = (selector: string) =>
  document.querySelector(selector)?.textContent;
const studio = () =>
  window.eval(readFileSync('public/office/studio.js', 'utf8'));
const loadOffice = () =>
  window.eval(readFileSync('public/office/office.js', 'utf8'));
let controller: AbortController;
beforeEach(() => {
  controller = new AbortController();
  const listen = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation((kind, callback) => {
    listen(kind, callback, { signal: controller.signal });
  });
  const docListen = document.addEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation(
    (kind, callback) => {
      docListen(kind, callback, { signal: controller.signal });
    },
  );
  document.documentElement.innerHTML = readFileSync(
    'public/office/index.html',
    'utf8',
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
  }));
  const ctx = new Proxy(
    {},
    { get: () => () => undefined },
  ) as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
  studio();
});
afterEach(() => {
  controller.abort();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function update(value: unknown, origin = location.origin) {
  window.dispatchEvent(
    new MessageEvent('message', {
      source: window,
      origin,
      data: { type: 'office', feed: value },
    }),
  );
}

it('follows cloud handoffs, filters desks, replays, and clears private history on disconnect', () => {
  loadOffice();
  const at = Date.now();
  const events = [
    {
      id: '1',
      at,
      src: 5,
      dst: 4,
      kind: 'request',
      text: 'Marketing · <b>Kaya</b>',
    },
    { id: '2', at, src: 4, dst: 1, kind: 'assign', text: '' },
    { id: '3', at, src: 1, dst: 4, kind: 'report', text: 'Show a first meal' },
    { id: '4', at, src: 4, dst: 5, kind: 'brief', text: 'Kaya Reel' },
  ];
  const feed = {
    now: at,
    tasks: ['#1 Marketing · Kaya launch'],
    preferences: ['#2 Kaya <b>style</b>'],
    runs: [
      {
        id: '1',
        start: at,
        status: 'done',
        roles: [1],
        outcome: 'replied',
        events,
      },
    ],
  };
  update(feed, 'https://other.invalid');
  expect(document.querySelectorAll('article')).toHaveLength(0);
  update(feed);
  expect(document.querySelector('#tasks')?.textContent).toContain(
    'Kaya launch',
  );
  expect(document.querySelector('#preferences b')).toBeNull();
  expect(document.querySelectorAll('article')).toHaveLength(4);
  expect(document.querySelector('article b')).toBeNull();
  expect(document.querySelector('#log')?.textContent).toContain('<b>Kaya</b>');
  document.querySelectorAll<HTMLButtonElement>('.seat')[1].click();
  expect(document.querySelectorAll('article')).toHaveLength(2);
  document.querySelector<HTMLButtonElement>('#replay')!.click();
  expect(document.querySelector('#status')?.textContent).toContain('Replay');
  const work = {
    id: 'job-7',
    start: at,
    status: 'quiet',
    outcome: 'review',
    events: [
      { id: 'e1', at, src: 4, dst: 1, kind: 'assign', text: 'Write copy' },
      { id: 'e2', at, src: 1, dst: 4, kind: 'report', text: 'Draft headline' },
    ],
  };
  update({ ...feed, runs: [...feed.runs, work] });
  window.dispatchEvent(
    new MessageEvent('message', {
      source: window,
      origin: 'https://other.invalid',
      data: { type: 'office-run', id: 'job-7' },
    }),
  );
  expect(document.querySelector('#status')?.textContent).toContain('Replay');
  window.dispatchEvent(
    new MessageEvent('message', {
      source: window,
      origin: location.origin,
      data: { type: 'office-run', id: 'job-7' },
    }),
  );
  expect(document.querySelector('#log')?.textContent).toContain(
    'Draft headline',
  );
  expect(document.querySelector('#info')?.textContent).toContain(
    'Chief of Staff review',
  );
  update(null);
  expect(document.body.textContent).not.toContain('Kaya');
});

const at = Date.now();
function event(
  id: number,
  src: number,
  dst: number,
  kind = 'assign',
  text = '',
) {
  return { id: 'work-' + id, src, dst, at, kind, text };
}
const assigned = [
  event(1, 4, 0, 'assign', 'Expense review'),
  event(2, 0, 6),
  event(3, 0, 7),
  event(4, 0, 8),
];
function team(events: ReturnType<typeof event>[], status = 'active') {
  update({ now: at, runs: [{ id: 'job-86', status, start: at, events }] });
}
const busy = () =>
  Array.from(
    document.querySelectorAll('.seat:not([hidden])[data-work="active"]'),
    (el) => el.textContent,
  );
const visible = () => document.querySelectorAll('.seat:not([hidden])').length;

it('follows live parallel assignments and only seats the specialist whose work retries', () => {
  loadOffice();
  expect(visible()).toBe(4);
  team(assigned);
  expect(visible()).toBe(7);
  expect(busy()).toEqual(['Backend', 'Frontend', 'QA']);
  expect(button('#demo').disabled).toBe(true);
  button('.seat[aria-label^="Backend"]').click();
  const reports = [
    ...assigned,
    event(5, 6, 0, 'report', 'Deduplicate on save.'),
    event(6, 7, 0, 'stopped'),
  ];
  team(reports);
  expect(busy()).toEqual(['QA']);
  expect(content('#log')).toContain('Deduplicate on save.');
  expect(content('#log')).not.toContain('Frontend');
  expect(content('#hint')).toContain('Finished');
  reports.push(event(7, 8, 0, 'report'), event(8, 0, 4, 'stopped'));
  team(reports, 'quiet');
  expect(visible()).toBe(4);
  expect(button('.history-seat[aria-label^="Backend"]').hidden).toBe(false);
  reports.push(event(9, 4, 0), event(10, 0, 7));
  team(reports);
  expect(busy()).toEqual(['Frontend']);
  reports.push(
    event(11, 7, 0, 'report'),
    event(12, 0, 4, 'message'),
    event(13, 4, 0),
  );
  team(reports);
  expect(busy()).toEqual(['Engineering']);
  team([...reports, event(14, 0, 4, 'report'), event(15, 4, 3)]);
  expect(busy()).toEqual(['Chief of Staff']);
  update(null);
  expect(content('#log')).not.toContain('Deduplicate');
  expect(button('#filters').hidden).toBe(true);
  expect(busy()).toEqual([]);
});

it('groups simultaneous assignments in replay and replaces the sample with new live work', () => {
  vi.useFakeTimers();
  loadOffice();
  const all = [
    ...assigned,
    ...[6, 7, 8].map((i) => event(i, i, 0, 'report', 'Recorded report')),
  ];
  team(all, 'done');
  expect(visible()).toBe(4);
  button('#replay').click();
  vi.advanceTimersToNextTimer();
  expect(visible()).toBe(7);
  expect(busy()).toEqual(['Backend', 'Frontend', 'QA']);
  vi.advanceTimersToNextTimer();
  expect(busy()).toEqual(['Frontend', 'QA']);
  button('#replay').click();
  expect(visible()).toBe(4);
  const history = content('#log');
  button('#demo').click();
  expect(content('#status')).toContain('Sample');
  expect(content('#log')).not.toContain('Recorded report');
  team(all, 'done');
  vi.advanceTimersToNextTimer();
  expect(visible()).toBe(7);
  button('#demo').click();
  expect(content('#log')).toBe(history);
  button('#demo').click();
  team(assigned);
  expect(content('#status')).toBe('3 agents working');
  expect(content('#log')).toContain('Expense review');
  expect(content('#log')).not.toContain('duplicate expenses');
  expect(button('#runs').hidden).toBe(false);
  update(null);
  expect(visible()).toBe(4);
});

it('ignores unknown seats and suppresses stale, offline or interrupted work even on reduced motion', () => {
  const frames = vi.fn();
  vi.stubGlobal('requestAnimationFrame', frames);
  loadOffice();
  team([...assigned, event(5, 0, 99), event(6, 99, 0, 'report', 'Unknown')]);
  expect(content('#log')).not.toContain('Unknown');
  expect(visible()).toBe(7);
  team(assigned, 'stopped');
  expect(visible()).toBe(4);
  expect(busy()).toEqual([]);
  team(assigned, 'quiet');
  expect(busy()).toEqual([]);
  team(assigned);
  update(null);
  expect(visible()).toBe(4);
  expect(content('#log')).not.toContain('Expense review');
  expect(frames).not.toHaveBeenCalled();
});

it('moves fingers and terminal lines only during an active assignment', () => {
  let hands: string[] = [],
    lines: string[] = [],
    powered = 0;
  // Observe the working layers separately from the idle blink and breathing.
  const ctx = {
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    drawImage() {},
    fillRect(x: number, y: number, w: number, h: number) {
      if (this.fillStyle === '#ffd6a0' && w === 4 && h === 3)
        hands.push(x + ',' + y);
      if (this.fillStyle === '#7df9cd') lines.push(x + ',' + y);
      if (this.fillStyle === '#7cff8e') powered++;
    },
  };
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  const create = (
    window as unknown as {
      createPurrseStudio: (
        canvas: HTMLCanvasElement,
        roles: unknown[],
        invalidate: () => void,
      ) => {
        render: (
          t: number,
          states: string[],
          travel: number[],
          flights: unknown[],
        ) => void;
      };
    }
  ).createPurrseStudio;
  const roles = Array.from({ length: 9 }, () => ({
    seat: [100, 100, 1],
    paint: '#ccc',
    shade: '#aaa',
  }));
  const room = create(document.querySelector('.stage')!, roles, () => {});
  function frame(t: number, state: string) {
    hands = [];
    lines = [];
    powered = 0;
    room.render(t, [state], Array(9).fill(0), []);
    return { hands, lines, powered };
  }
  const idle = frame(0, 'idle');
  expect(idle.hands).toHaveLength(2);
  expect(idle.powered).toBe(0);
  expect(idle.lines).toHaveLength(0);
  expect(frame(0.21, 'idle')).toEqual(idle);
  const working = frame(0, 'active'),
    next = frame(0.21, 'active');
  expect(working.powered).toBe(1);
  expect(working.lines.length).toBeGreaterThan(0);
  expect(working.hands).not.toEqual(next.hands);
  expect(working.lines).not.toEqual(next.lines);
  expect(frame(0.21, 'done')).toEqual(idle);
});

it('removes expired messages from the picker and a replay even when the task stays open', () => {
  vi.useFakeTimers();
  loadOffice();
  const reports = [
    event(6, 6, 0, 'report', 'Retained proposal'),
    event(7, 7, 0, 'report'),
  ];
  team([...assigned, ...reports], 'quiet');
  expect(content('#runs')).toContain('Expense review');
  expect(content('#replay')).toBe('Replay team');
  button('#replay').click();
  team(reports, 'quiet');
  expect(document.body.textContent).not.toContain('Expense review');
  expect(content('#runs')).toContain('Retained proposal');
  expect(content('#log')).toContain('Retained proposal');
  expect(visible()).toBe(4);
});

it('shows the Mac tester independently and drops stale typing', () => {
  loadOffice();
  const send = (tester: unknown) =>
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: location.origin,
        source: window,
        data: { type: 'qa-status', tester },
      }),
    );
  const event = {
    id: 'run1',
    sequence: 1,
    state: 'running',
    phase: 'Checking Budget',
    updated: Date.now(),
  };
  send(event);
  expect(content('#qa-phase')).toBe('Checking Budget');
  send({ ...event, updated: Date.now() - 60000 });
  expect(content('#qa-phase')).toBe('Mac stopped reporting');
  send({
    ...event,
    state: 'passed',
    sequence: 2,
    review: '<script>ignored</script>',
    images: { home: '/9j/' },
  });
  expect(document.querySelectorAll('#qa-gallery img')).toHaveLength(1);
  expect(document.querySelector('#qa-review script')).toBeNull();
  send(null);
  expect(document.querySelectorAll('#qa-gallery img')).toHaveLength(0);
});

it('distinguishes a sample, replay and filtered history from the live office', () => {
  vi.useFakeTimers();
  loadOffice();
  const open = vi.fn();
  document.addEventListener('office-activity', open);
  const when = Date.parse('2026-12-31T16:13:09Z');
  const run = {
    id: 'job-33',
    start: when,
    status: 'done',
    outcome: 'completed',
    events: [
      { ...event(1, 4, 0, 'assign', 'Check the login screen'), at: when },
      { ...event(2, 0, 4, 'report', 'Ready for review'), at: when + 6000 },
    ],
  };
  update({ now: when + 6000, runs: [run] });
  expect(content('.activity-mode')).toBe('Latest');
  expect(content('#now')).toBe('00:13:15 MYT');
  expect(content('#log article time')).toBe('1 Jan · 00:13:15 MYT');
  expect(content('#log article .event-action')).toBe('Report to HQ');
  expect(content('#runs')).toContain('Task #33');
  button('.seat[aria-label^="Engineering"]').click();
  expect(content('#scope')).toBe('Engineering');
  expect(open).toHaveBeenCalledTimes(1);
  const select = document.querySelector<HTMLSelectElement>('#runs')!;
  select.value = run.id;
  select.dispatchEvent(new Event('change'));
  expect(content('.activity-mode')).toBe('History');
  button('#replay').click();
  expect(content('.activity-mode')).toBe('Replay');
  expect(content('#log article .event-action')).toBe('Assigned by HQ');
  document.dispatchEvent(new CustomEvent('office-follow'));
  expect(content('.activity-mode')).toBe('Latest');
  expect(content('#scope')).toBe('Team activity');
  expect(select.value).toBe('');
  button('#demo').click();
  expect(content('.activity-mode')).toBe('Sample');
  expect(open).toHaveBeenCalledTimes(3);
  document.dispatchEvent(new CustomEvent('office-follow'));
  expect(content('#log')).toContain('Ready for review');
  update({
    now: when + 6000,
    runs: [{ ...run, status: 'active', events: run.events.slice(0, 1) }],
  });
  expect(content('.activity-mode')).toBe('Live');
  expect(content('#log')).not.toContain('Ready for review');
  update(null);
  expect(button('.activity-mode').hidden).toBe(true);
});

it('describes a closed investigation by its outcome in the conversation history', () => {
  loadOffice();
  const now = Date.now();
  const run = {
    id: 'job-20',
    start: now,
    status: 'done',
    outcome: 'completed',
    finding: 'Inconclusive',
    events: [
      { ...event(1, 4, 0, 'assign', 'Check the latest build'), at: now },
    ],
  };
  update({ now, runs: [run] });
  expect(content('#info')).toContain('Inconclusive');
  expect(content('#info')).not.toContain('Completed');
});

it('can filter the current conversation without the canvas and expand multi-line notes', () => {
  loadOffice();
  const detail = 'Line one\nLine two\nLine three\nLine four';
  team([...assigned, event(6, 6, 0, 'report', detail)]);
  button('.history-seat[aria-label^="Engineering"]').click();
  expect(content('#scope')).toBe('Engineering');
  expect(button('.more').getAttribute('aria-expanded')).toBe('false');
  button('.more').click();
  team([
    ...assigned,
    event(6, 6, 0, 'report', detail),
    event(7, 7, 0, 'report', 'Other details'),
  ]);
  expect(button('.more').getAttribute('aria-expanded')).toBe('true');
  expect(content('#log')).toContain(detail);
  button('#clear').click();
  expect(content('#scope')).toBe('Team activity');
});

it('opens the latest relevant conversation for an idle desk from overview', () => {
  loadOffice();
  update({
    now: at,
    runs: [
      {
        id: 'job-02',
        status: 'done',
        start: at,
        events: [event(2, 4, 0, 'assign', 'Development task')],
      },
      {
        id: 'job-01',
        status: 'done',
        start: at,
        events: [event(1, 4, 1, 'assign', 'Launch ideas')],
      },
    ],
  });
  button('.seat[aria-label^="Marketing"]').click();
  expect(content('.activity-mode')).toBe('History');
  expect(content('#log')).toContain('Launch ideas');
  document.dispatchEvent(new CustomEvent('office-follow'));
  expect(content('#log')).toContain('Development task');
  expect(content('.activity-mode')).toBe('Latest');
});
