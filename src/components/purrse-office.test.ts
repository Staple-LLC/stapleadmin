// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { it, expect, vi } from 'vitest';

it('follows cloud handoffs, filters desks, replays, and clears private history on disconnect', () => {
  document.documentElement.innerHTML = readFileSync(
    'public/office/index.html',
    'utf8',
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
  }));
  const ctx = new Proxy({}, { get: () => vi.fn() }) as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
  window.eval(readFileSync('public/office/office.js', 'utf8'));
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
  function update(value: unknown, origin = location.origin) {
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        origin,
        data: { type: 'office', feed: value },
      }),
    );
  }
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
