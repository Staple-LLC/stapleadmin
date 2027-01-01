'use strict';
const root = document.getElementById('purrse-studio'),
  $ = (q) => root.querySelector(q),
  scene = $('.scene'),
  canvas = $('.stage'),
  reduced = matchMedia('(prefers-reduced-motion: reduce)');
const localTester =
  location.hostname === '127.0.0.1' &&
  location.hash === '#tester' &&
  parent === window;
const controls = [],
  filters = [];
// Seat indices are shared with the office event stream. HQ and Joel only relay messages.
const roles = [
  ['Engineering', '#82ccff', '#397cc1', [128, 184, 1]],
  ['Marketing', '#ffa496', '#d65254', [59, 250, 1]],
  ['Operations', '#70ddbc', '#218977', [373, 250, -1]],
  ['Chief of Staff', '#ffd16a', '#d9911e', [304, 184, -1]],
  ['HQ', '#ff9a7b', '#ec6654', null, [216, 150]],
  ['Joel', '#ffc185', '#e57654', null, [216, 340]],
  ['Backend', '#cda7ff', '#7753a0', [116, 306, 1]],
  ['Frontend', '#ff9ec8', '#bd497a', [216, 259, 1]],
  ['QA', '#96ecff', '#4392b9', [316, 306, -1]],
].map(([name, paint, shade, seat, route]) => ({
  name,
  paint,
  shade,
  seat,
  route: route || [seat[0], seat[1] - 35],
}));
const isGuest = (id) => id >= 6 && id < roles.length;
const travel = roles.map(() => 0);
let last = 0,
  raf = 0,
  moving = false;
const studio = window.createPurrseStudio(canvas, roles, paint);
function draw(now) {
  const dt = Math.max(0, Math.min(now - last, 150));
  last = now;
  moving = false;
  for (let i = 6; i < roles.length; i++) {
    const dest = states[i] === 'active' ? 1 : 0;
    if (travel[i] === dest) continue;
    const step = reduced.matches ? 1 : dt / 620;
    travel[i] = dest
      ? Math.min(1, travel[i] + step)
      : Math.max(0, travel[i] - step);
    moving ||= travel[i] !== dest;
  }
  flights = flights.filter((m) => now - m.start < 950);
  studio.render(
    reduced.matches ? 0 : now / 1000,
    states,
    travel,
    flights.map((m) => ({ ...m, p: Math.max(0, (now - m.start) / 950) })),
  );
}
function animate(e) {
  if (e.dst !== null && e.dst !== e.src && !reduced.matches && !document.hidden)
    flights.push({ from: e.src, to: e.dst, start: performance.now() });
}
let states = Array(roles.length).fill('idle'),
  flights = [],
  inspecting = -1;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (replay) clearTimeout(replay.timer);
    flights = [];
  } else {
    render();
    if (replay) replay.timer = setTimeout(advance, 1650);
  }
});
let runs = [],
  selected = '',
  online = false,
  partial = false,
  current = null,
  replay = null;
const runSelect = $('#runs'),
  log = $('#log'),
  demo = $('#demo'),
  play = $('#replay'),
  modeTag = node('span', '', 'activity-mode'),
  activityTitle = $('#scope');
activityTitle.after(modeTag);
log.setAttribute('tabindex', '0');
const timeZone = 'Asia/Kuala_Lumpur';
const activityDate = new Intl.DateTimeFormat('en-GB', {
  timeZone,
  day: 'numeric',
  month: 'short',
});
const activityTime = new Intl.DateTimeFormat('en-GB', {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});
const stamp = (ms) => activityTime.format(ms) + ' MYT';
const runDate = (ms) => activityDate.format(ms) + ' · ' + stamp(ms);
const labelsByKind = {
  request: 'Request',
  start: 'Started work',
  assign: 'Assignment received',
  update: 'Progress update',
  check: 'Ran a local command',
  command: 'Local command ended',
  tool: 'Tool activity',
  message: 'Message received',
  finish: 'Finished work',
  stopped: 'Step stopped',
  report: 'Report received',
  brief: 'Reply prepared',
};
const statusText = {
  idle: 'Idle',
  coordinating: 'Coordinating',
  active: 'Working',
  done: 'Finished',
  quiet: 'No recent update',
  stopped: 'Stopped',
};
function roomVisible() {
  return (
    !root.dataset.view || ['overview', 'activity'].includes(root.dataset.view)
  );
}
document.addEventListener('office-visibility', () => {
  if (roomVisible()) paint();
  else if (replay) {
    cancelReplay();
    render();
  }
});
function tick(now) {
  raf = 0;
  if (document.hidden || reduced.matches || !roomVisible()) return;
  if (
    now - last >=
    (moving || flights.length || states.includes('active') ? 37 : 110)
  ) {
    draw(now);
  }
  raf = requestAnimationFrame(tick);
}
function paint() {
  if (!roomVisible()) return;
  if (reduced.matches) flights = [];
  draw(performance.now());
  if (!raf && !reduced.matches && !document.hidden)
    raf = requestAnimationFrame(tick);
}
function avatar(id) {
  const av = document.createElement('canvas');
  av.className = 'avatar';
  av.width = av.height = 48;
  av.setAttribute('aria-hidden', 'true');
  studio.avatar(id, av.getContext('2d'));
  return av;
}
window.officeAvatar = avatar;
function openActivity() {
  document.dispatchEvent(new CustomEvent('office-activity'));
}
function filterBy(id) {
  inspecting = inspecting === id ? -1 : id;
  log.scrollTop = 0;
  render();
}
roles.forEach((r, j) => {
  if (r.seat) {
    const [x, y] = r.seat;
    const el = node('button', '', 'seat');
    el.type = 'button';
    const offset = j === 6 ? 13 : j === 8 ? -13 : 0;
    el.style.left = ((x + offset) / canvas.width) * 100 + '%';
    el.style.top = ((y - (j === 7 ? 68 : 71)) / canvas.height) * 100 + '%';
    el.style.setProperty('--team', r.paint);
    const label = node('span', '', 'place');
    label.append(document.createElement('b'), r.name);
    el.append(label);
    el.addEventListener('click', () => {
      // From the overview, an idle desk may have spoken in a different conversation.
      if (!replay && !selected && inspecting !== j) {
        const recent = runs.find((run) =>
          run.events.some((e) => e.src === j || e.dst === j),
        );
        if (recent && recent.id !== current?.id) {
          runSelect.value = recent.id;
          runSelect.onchange();
        }
      }
      filterBy(j);
      openActivity();
    });
    scene.appendChild(el);
    controls[j] = el;
  }
  const f = node('button', r.name, 'history-seat');
  f.type = 'button';
  f.style.setProperty('--team', r.paint);
  f.onclick = () => filterBy(j);
  $('#filters').append(f);
  filters[j] = f;
});
function node(tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function row(e) {
  const el = document.createElement('article'),
    block = document.createElement('div');
  el.dataset.id = e.id;
  const head = node('div', '', 'row');
  el.dataset.kind = e.kind;
  const role = e.kind === 'assign' ? e.dst : e.src;
  const when = node('time', runDate(e.at));
  when.dateTime = new Date(e.at).toISOString();
  head.append(node('strong', roles[role].name), when);
  const recipient = e.dst !== null && e.dst !== e.src && roles[e.dst].name;
  const actions = {
    request: 'Request for ',
    assign: 'Assigned by ',
    report: 'Report to ',
    message: 'Message to ',
    update: 'Update for ',
    brief: 'Reply prepared for ',
  };
  const action =
    recipient && actions[e.kind]
      ? actions[e.kind] + (e.kind === 'assign' ? roles[e.src].name : recipient)
      : (labelsByKind[e.kind] || 'Activity') +
        (recipient ? ' · ' + recipient : '');
  block.append(head, node('p', action, 'event-action'));
  if (e.text) {
    const note = node('p', e.text, 'note');
    block.append(note);
    if (e.text.length > 100 || e.text.split('\n').length > 3) {
      const more = node('button', 'Read more', 'more');
      more.type = 'button';
      more.setAttribute('aria-expanded', 'false');
      more.onclick = () => {
        const open = note.classList.toggle('expanded');
        more.textContent = open ? 'Show less' : 'Read more';
        more.setAttribute('aria-expanded', String(open));
      };
      block.append(more);
    } else note.classList.add('expanded');
  }
  el.append(avatar(role), block);
  return el;
}
function showLog(events) {
  const visible = events
    .filter(
      (e) => inspecting < 0 || e.src === inspecting || e.dst === inspecting,
    )
    .reverse();
  if (!visible.length) {
    const empty =
      standalone && !online && !replay
        ? 'Select Preview team to watch a sample review.'
        : !online && !replay
          ? localTester
            ? 'Open Staple OS for cloud conversations.'
            : 'Waiting for the office to reconnect.'
          : inspecting >= 0
            ? 'No messages for this agent in this conversation.'
            : 'No activity yet. Ask for a daily briefing on WhatsApp or preview the team.';
    if (log.textContent !== empty)
      log.replaceChildren(node('p', empty, 'intro'));
    return;
  }
  // Preserve expanded messages, keyboard focus and reading position on updates.
  const wanted = new Set(visible.map((e) => e.id));
  const keep = log.scrollTop > 5,
    height = log.scrollHeight,
    top = log.scrollTop;
  const existing = new Map();
  for (const el of [...log.children]) {
    if (!wanted.has(el.dataset.id)) el.remove();
    else existing.set(el.dataset.id, el);
  }
  visible.forEach((e, i) => {
    if (!existing.has(e.id)) log.insertBefore(row(e), log.children[i] || null);
  });
  if (keep) log.scrollTop = top + log.scrollHeight - height;
  else log.scrollTop = 0;
}
function render() {
  const sample = replay?.sample,
    r = sample || current,
    events = r ? r.events.slice(0, replay?.n) : [];
  const mode = replay ? 'replay' : !online ? 'offline' : r?.status || 'idle';
  states = Array(roles.length).fill('idle');
  for (const e of events) {
    if (e.kind === 'assign' && roles[e.dst]?.seat) states[e.dst] = 'active';
    if (e.kind === 'assign' && e.src === 0 && isGuest(e.dst))
      states[0] = 'coordinating';
    if (e.kind === 'message' && e.src === 0 && states[0] === 'coordinating')
      states[0] = 'quiet';
    if (roles[e.src].seat && !['message', 'assign'].includes(e.kind)) {
      states[e.src] = ['report', 'finish'].includes(e.kind)
        ? 'done'
        : e.kind === 'stopped'
          ? 'stopped'
          : 'active';
    }
  }
  states = states.map((s) =>
    ['active', 'coordinating'].includes(s) &&
    !['active', 'replay'].includes(mode)
      ? mode === 'stopped'
        ? 'stopped'
        : 'quiet'
      : s,
  );

  filters.forEach((el, i) => {
    el.hidden = !events.some((e) => e.src === i || e.dst === i);
    if (inspecting === i && el.hidden && isGuest(i)) inspecting = -1;
    el.dataset.work = states[i];
    el.setAttribute('aria-pressed', String(i === inspecting));
    el.setAttribute(
      'aria-label',
      roles[i].name +
        (isGuest(i) ? ' · Temporary · ' + statusText[states[i]] : '') +
        ' · Filter activity',
    );
  });
  $('#filters').hidden = !filters.some((f) => !f.hidden);
  controls.forEach((el, i) => {
    el.hidden = isGuest(i) && states[i] !== 'active';
    const st = states[i];
    el.dataset.work = st || 'idle';
    el.setAttribute('aria-pressed', String(i === inspecting));
    el.setAttribute(
      'aria-label',
      roles[i].name + (st ? ' · ' + statusText[st] : '') + ' · Filter activity',
    );
  });
  const active = states.filter((s) => s === 'active').length;
  const working =
    active === 1
      ? roles[states.indexOf('active')].name + ' is working'
      : active
        ? active + ' agents working'
        : 'HQ is coordinating';
  const titles = {
    offline: localTester
      ? 'Local office'
      : standalone
        ? 'Preview paused'
        : 'Connection lost',
    idle: 'Team idle',
    active: working,
    quiet:
      r?.outcome === 'queued'
        ? 'Task queued'
        : r?.outcome === 'review'
          ? 'Awaiting review'
          : 'No recent update',
    stopped: r?.outcome === 'blocked' ? 'Task blocked' : 'Run interrupted',
    done: selected ? 'Past activity' : 'Team idle',
    replay: sample
      ? 'Sample · ' + (active ? working : 'Team review')
      : 'Replay · ' + replay?.n + ' of ' + r?.events.length,
  };
  $('#status').textContent = titles[mode];
  const reports = events.filter((e) => e.kind === 'report').length;
  const meta = reports + ' report' + (reports === 1 ? '' : 's') + ' received';
  const latest = events
    .filter(
      (e) => inspecting < 0 || e.src === inspecting || e.dst === inspecting,
    )
    .at(-1);
  const latestLine = latest
    ? roles[latest.src].name +
      (latest.dst === null ? '' : ' → ' + roles[latest.dst].name) +
      ' · ' +
      (latest.text || labelsByKind[latest.kind])
    : 'No activity here in this run.';
  $('#latest').textContent = latestLine;
  $('#latest').hidden =
    !r ||
    mode === 'offline' ||
    (inspecting < 0 && !['replay', 'active'].includes(mode));
  $('#info').textContent =
    mode === 'offline'
      ? standalone
        ? 'Choose Preview team to start again.'
        : localTester
          ? 'Cloud desks are offline in this view.'
          : 'Reconnecting to the cloud office…'
      : !r
        ? 'Waiting for a Purrse team run'
        : mode === 'done'
          ? (selected ? 'Finished ' : 'Last run ended ') +
            stamp(events.at(-1)?.at ?? r.start) +
            ' · ' +
            meta
          : mode === 'replay'
            ? 'Recorded ' + runDate(r.start)
            : mode === 'quiet' || mode === 'stopped'
              ? 'Last event at ' + stamp(events.at(-1)?.at ?? r.start)
              : 'Started ' + stamp(r.start) + ' · ' + meta;
  if (r && !replay && online) {
    const outcome = {
      queued: 'Queued',
      review: 'Awaiting Chief of Staff review',
      approval: 'Ready for your review',
      completed: 'Completed',
      blocked: 'Blocked',
      replied: 'Accepted by Twilio',
      attempted: 'Delivery pending or unknown',
      'send unconfirmed': 'Send unconfirmed',
      cancelled: 'Cancelled',
      'daily limit': 'Daily limit reached',
      'review failed': 'Review failed',
    }[r.outcome];
    const interrupted = events.some((e) => e.kind === 'stopped');
    const summary =
      interrupted && !r.finding
        ? reports
          ? 'Some steps interrupted · '
          : 'No reports · '
        : '';
    const label = r.finding || outcome;
    if (label && mode !== 'active')
      $('#info').textContent =
        summary + label + ' · ' + runDate(events.at(-1)?.at ?? r.start);
  }
  if (sample) $('#info').textContent = 'Local preview · No AI calls';
  runSelect.disabled = !!sample;
  runSelect.hidden = !!sample || (standalone && !online);
  play.hidden = !!sample || (standalone && !online);
  demo.hidden = !!replay && !sample;
  demo.textContent = sample ? 'Exit preview' : 'Preview team';
  demo.disabled = runs.some((run) => run.status === 'active');
  play.disabled = !r || !online || r.status === 'active' || r.events.length < 2;
  play.textContent = replay
    ? 'End replay'
    : events.some((e) => isGuest(e.dst))
      ? 'Replay team'
      : 'Replay';
  $('#progress').hidden = !replay;
  if (replay)
    $('#progress div').style.width = (100 * replay.n) / r.events.length + '%';
  const historyMode = sample
    ? 'Sample'
    : replay
      ? 'Replay'
      : mode === 'active'
        ? 'Live'
        : selected
          ? 'History'
          : r
            ? 'Latest'
            : '';
  activityTitle.textContent =
    inspecting < 0 ? 'Team activity' : roles[inspecting].name;
  modeTag.textContent = historyMode;
  modeTag.dataset.mode = historyMode;
  modeTag.hidden = !historyMode;
  $('#clear').hidden = inspecting < 0;
  $('#hint').textContent =
    partial && !sample
      ? 'Some session records are unavailable.'
      : inspecting < 0
        ? sample
          ? 'Example only. No tasks are sent to your team.'
          : replay
            ? 'Playing a recorded conversation. End replay to return.'
            : selected
              ? 'Choose “Follow latest” to return to the newest activity.'
              : 'Newest first · Select an agent to filter messages.'
        : roles[inspecting].seat
          ? (isGuest(inspecting) ? 'Temporary · ' : '') +
            statusText[states[inspecting]] +
            ' · ' +
            roles[inspecting].name
          : 'Showing messages to and from ' + roles[inspecting].name + '.';
  showLog(events);
  paint();
}
// Owner preview is local, separated from the feed and never posted to HQ.
function example() {
  const start = Date.now() - 19000;
  const events = [
    [4, 0, 'assign', 'Review duplicate expenses when a save is retried.'],
    [0, 6, 'assign', 'Check how the server handles two saves.'],
    [0, 7, 'assign', 'Review the Save button and retry flow.'],
    [0, 8, 'assign', 'Plan a test for a lost connection.'],
    [
      6,
      0,
      'report',
      'Give each expense a unique reference. Reuse it for every retry.',
    ],
    [
      7,
      0,
      'report',
      'Show Saving… and keep the draft intact if the connection drops.',
    ],
    [
      8,
      0,
      'report',
      'Disconnect after saving, tap Retry and check for a single expense.',
    ],
    [0, 4, 'message', 'Three recommendations ready for Engineering.'],
    [4, 0, 'assign', 'Combine the three recommendations.'],
    [
      0,
      4,
      'report',
      'Keep one reference through every retry. Show the saved entry when the server confirms it.',
    ],
    [4, 3, 'assign', 'Review Engineering’s proposal.'],
    [
      3,
      4,
      'report',
      'Ready for owner review. Include the offline retry test before shipping.',
    ],
  ].map(([src, dst, kind, text], i) => ({
    id: 'sample-' + i,
    at: start + 1500 * i,
    src,
    dst,
    kind,
    text,
  }));
  return { start, events };
}
const standalone = window.parent === window && location.hash === '#preview';
function cancelReplay() {
  if (replay) clearTimeout(replay.timer);
  if (replay?.sample) inspecting = -1;
  replay = null;
  flights = [];
  travel.fill(0);
}
function advance() {
  if (!replay) return;
  const events = (replay.sample || current).events;
  if (replay.n >= events.length) {
    if (standalone && replay.sample && !online) {
      replay.n = 0;
      inspecting = -1;
    } else {
      cancelReplay();
      render();
      return;
    }
  }
  const e = events[replay.n++];
  animate(e);
  // The server assigns all pending specialists in one transaction.
  const parallel = e.kind === 'assign' && isGuest(e.dst);
  if (parallel) {
    while (events[replay.n]?.kind === 'assign' && isGuest(events[replay.n].dst))
      animate(events[replay.n++]);
  }
  render();
  replay.timer = setTimeout(
    advance,
    parallel ? 4000 : replay.n === events.length ? 2600 : 1650,
  );
}
function startPlayback(sample) {
  const stop = !!replay;
  cancelReplay();
  inspecting = -1;
  log.scrollTop = 0;
  if (stop || (!sample && !current)) {
    render();
    return;
  }
  replay = { n: 0, sample };
  advance();
}
play.onclick = () => {
  startPlayback(null);
  openActivity();
};
demo.onclick = () => {
  startPlayback(example());
  openActivity();
};
$('#clear').onclick = () => filterBy(-1);
// The first event of a long-running task can age out of the 30-day window.
function pickerKey(list) {
  return JSON.stringify(
    list.map((r) => [
      r.id,
      r.status,
      r.start,
      r.events[0]?.id,
      r.events[0]?.text,
    ]),
  );
}
function sync(data) {
  const first = !online,
    wasActive = runs.some((run) => run.status === 'active'),
    changed = partial !== data.partial;
  partial = data.partial;
  online = true;
  $('#now').textContent = stamp(data.now);
  $('#link').textContent = partial ? 'Partial feed' : 'Connected';
  $('#link').dataset.state = partial ? 'partial' : 'ok';
  const old = pickerKey(runs);
  runs = data.runs
    .map((run) => ({
      ...run,
      events: run.events.filter(
        (e) =>
          Number.isInteger(e.src) &&
          roles[e.src] &&
          (e.dst === null || (Number.isInteger(e.dst) && roles[e.dst])) &&
          (e.kind !== 'assign' || e.dst !== null),
      ),
    }))
    .filter((r) => r.events.length);
  if (replay?.sample && runs.some((run) => run.status === 'active')) {
    cancelReplay();
    selected = '';
    current = null;
  }
  if (!runs.some((r) => r.id === selected)) selected = '';
  if (old !== pickerKey(runs)) {
    const latest = runs.find((r) => r.status === 'active') || runs[0];
    const follow = new Option('Follow latest', '');
    const options = [follow];
    for (const r of runs) {
      const question = r.events[0]?.text || 'Team run';
      const title = question.slice(0, 38) + (question.length > 38 ? '…' : '');
      const topic =
        (String(r.id).startsWith('job-')
          ? 'Task #' + r.id.slice(4) + ' · '
          : '') + title;
      if (r === latest) follow.text = 'Follow latest · ' + topic;
      options.push(
        new Option(
          (r.status === 'active' ? 'Live · ' : '') +
            topic +
            ' · ' +
            runDate(r.start),
          r.id,
        ),
      );
    }
    runSelect.replaceChildren(...options);
    runSelect.value = selected;
  }
  choose(
    first,
    changed || wasActive !== runs.some((run) => run.status === 'active'),
  );
}
function choose(first = false, force = false) {
  const next =
    runs.find((r) => r.id === selected) ||
    runs.find((r) => r.status === 'active') ||
    runs[0] ||
    null;
  const switched =
    next?.id !== current?.id || next?.events[0].id !== current?.events[0].id;
  if (replay?.sample) {
    current = next;
    return;
  }
  if (switched || first || (replay && next?.status === 'active')) {
    inspecting = -1;
    cancelReplay();
    log.scrollTop = 0;
  }
  if (
    !first &&
    !force &&
    !switched &&
    JSON.stringify(current) === JSON.stringify(next)
  )
    return;
  if (!first && next && !replay) {
    const old = new Set(switched ? [] : current.events.map((e) => e.id));
    for (const e of next.events) {
      if (!old.has(e.id) && (!switched || Date.now() - e.at < 5500)) animate(e);
    }
  }
  current = next;
  render();
}
runSelect.onchange = () => {
  selected = runSelect.value;
  inspecting = -1;
  cancelReplay();
  choose(true);
};
document.addEventListener('office-follow', () => {
  if (!selected && !replay && inspecting < 0) return;
  runSelect.value = '';
  runSelect.onchange();
});

window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.source !== parent) return;
  if (
    event.data?.type === 'office-run' &&
    runs.some((run) => run.id === event.data.id)
  ) {
    runSelect.value = event.data.id;
    runSelect.onchange();
    runSelect.focus({ preventScroll: true });
    scene.scrollIntoView?.({ block: 'start' });
    return;
  }
  if (event.data?.type !== 'office') return;
  for (const field of ['tasks', 'preferences']) {
    const el = $('#' + field);
    const items = event.data.feed?.[field] ?? [];
    const lines = items.length
      ? items
      : [event.data.feed ? 'None yet' : 'Offline'];
    if (
      JSON.stringify([...el.children].map((li) => li.textContent)) !==
      JSON.stringify(lines)
    )
      el.replaceChildren(...lines.map((line) => node('li', line)));
  }
  if (event.data.feed) {
    sync(event.data.feed);
    return;
  }
  online = false;
  partial = false;
  inspecting = -1;
  cancelReplay();
  runs = [];
  current = null;
  selected = '';
  runSelect.replaceChildren(new Option('Follow latest', ''));
  $('#link').textContent = 'Reconnecting';
  $('#link').dataset.state = 'offline';
  $('#now').textContent = '';
  render();
});
reduced.addEventListener('change', paint);
render();

if (standalone) {
  $('#link').textContent = 'Local preview';
  $('#board').hidden = true;
  $('#privacy').textContent = 'Sample data only';
  demo.click();
}

const qaBox = $('#mac-qa'),
  qaCtx = qaBox.querySelector('canvas').getContext('2d');
let heartbeat, qaKey;
function showTester(t) {
  qaBox.hidden = false;
  clearInterval(heartbeat);
  const key = t?.id + '-' + t?.sequence;
  const images = Object.entries(t?.images || {});
  if (key !== qaKey) {
    qaKey = key;
    $('#qa-gallery').replaceChildren(
      ...images.map(([name, jpeg]) => {
        const label = document.createElement('div'),
          img = new Image();
        label.textContent = name;
        img.src = 'data:image/jpeg;base64,' + jpeg;
        img.alt = name;
        label.append(document.createElement('br'), img);
        return label;
      }),
    );
    qaBox.querySelector('details').hidden = !images.length && !t?.review;
    $('#qa-review').textContent =
      t?.review ||
      'No AI findings attached. Screenshots are available for manual review.';
  }
  function tick() {
    const stale = t?.state === 'running' && Date.now() - t.updated > 45000;
    const active = t?.state === 'running' && !stale;
    const text = !t
      ? 'Waiting for a Mac report'
      : stale
        ? 'Mac stopped reporting'
        : t.state === 'failed'
          ? 'Failed during ' + t.phase
          : t.phase;
    const count = t?.review?.match(
      /^Automated visual checks · ([1-9]\d*) review signals?\b/,
    )?.[1];
    const phase =
      count && t.state === 'passed'
        ? text +
          ' · ' +
          count +
          (count === '1' ? ' visual check needs' : ' visual checks need') +
          ' review'
        : text;
    if ($('#qa-phase').textContent !== phase)
      $('#qa-phase').textContent = phase;
    studio.tester(
      qaCtx,
      reduced.matches ? 0 : performance.now() / 1000,
      active,
    );
    if (!active) clearInterval(heartbeat);
  }
  $('#qa-time').textContent = t ? t.profile + ' · ' + runDate(t.updated) : '';
  if (t?.state === 'running')
    heartbeat = setInterval(tick, reduced.matches ? 5000 : 120);
  tick();
}
window.addEventListener('message', (e) => {
  if (
    e.origin === location.origin &&
    e.source === parent &&
    e.data?.type === 'qa-status'
  )
    showTester(e.data.tester);
});
if (localTester) {
  $('#link').textContent = 'Mac only';
  $('#privacy').textContent = 'Local tester · Cloud activity unavailable';
  const refresh = async () => {
    try {
      const response = await fetch('/qa.json', { cache: 'no-store' });
      if (!response.ok) throw Error();
      showTester(await response.json());
    } catch {
      showTester(null);
    }
  };
  refresh();
  setInterval(refresh, 4000);
}
