'use strict';
// Purrse HQ • the room, four desks, and message routes.
const root = document.getElementById('purrse-studio'),
  $ = (q) => root.querySelector(q);
const scene = $('.scene'),
  canvas = $('.stage'),
  ctx = canvas.getContext('2d');
const PI = Math.PI,
  sin = Math.sin,
  cos = Math.cos,
  clamp = (v) => Math.min(1, Math.max(0, v));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let c = ctx,
  last = 0,
  raf = 0;
const roles = [
  {
    name: 'Engineering',
    x: 216,
    y: 250,
    flip: 1,
    paint: '#82ccff',
    shade: '#397cc1',
    fur: '#444258',
    ear: '#393648',
    job: 'Timing',
  },
  {
    name: 'Marketing',
    x: 216,
    y: 516,
    flip: 1,
    paint: '#ffa496',
    shade: '#d65254',
    fur: '#f1a449',
    ear: '#e17d32',
    job: 'Creative',
  },
  {
    name: 'Operations',
    x: 784,
    y: 516,
    flip: -1,
    paint: '#70ddbc',
    shade: '#218977',
    fur: '#9faac3',
    ear: '#65728d',
    job: 'Checks',
  },
  {
    name: 'Chief of Staff',
    x: 784,
    y: 250,
    flip: -1,
    paint: '#ffd16a',
    shade: '#d9911e',
    fur: '#fff7e7',
    ear: '#3f2b31',
    job: 'Decision',
  },
  { name: 'HQ', x: 500, y: 370, paint: '#ff9a7b', shade: '#ec6654' },
  { name: 'Joel', x: 500, y: 684, paint: '#ffc185', shade: '#e57654' },
];
const controls = [];
const ink = '#170f25',
  cream = '#fff2c7',
  plum = '#372236',
  violet = '#46374d';
const round = Math.round;
function g(x = 0, y = 0, sx = 1, sy = sx) {
  c.save();
  c.translate(round(x), round(y));
  c.scale(sx, sy);
}
function end() {
  c.restore();
}
function pix(x, y, color, W = 1, H = 1) {
  c.fillStyle = color;
  c.fillRect(round(x), round(y), W, H);
}
function stroke(x1, y1, x2, y2, f) {
  const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
  for (let i = 0; i <= n; i++) {
    let p = i / n;
    pix(x1 + (x2 - x1) * p, y1 + (y2 - y1) * p, f);
  }
}
function axis(x, y, n, dx, dy, f) {
  for (let j = 0; j < n; j++)
    pix(x + (dx > 0 ? j : -j), y + dy * Math.floor(j / 2), f);
}
const grid = (u, v, z) => [u - v, Math.floor((u + v) / 2) - z];
function letter(x, y, color, stack = false) {
  g(x, y);
  if (stack) {
    pix(-9, -7, ink, 18, 14);
    pix(-8, -6, '#ffab6c', 16, 11);
    pix(-8, -3, ink, 17, 2);
    pix(-8, -2, '#7fc8f6', 16, 6);
  }
  pix(-8, -5, ink, 17, 11);
  pix(-7, -6, ink, 15, 13);
  pix(-7, -5, '#d18155', 15, 11);
  pix(-7, -5, cream, 15, 9);
  for (let a of [-1, 1]) {
    axis(-7 * a, -4, 8, a, 1, '#844854');
    axis(-7 * a, 4, 6, a, -1, '#e69e68');
  }
  pix(-2, -2, ink, 5, 5);
  pix(-1, -2, color, 3, 4);
  pix(-2, -1, color, 5, 2);
  pix(-1, -1, '#fff5bf');
  end();
}
// All positions are logical pixels. The middle corridor connects both rooms.
const desks = [
  [62, 116],
  [62, 232],
  [170, 232],
  [170, 116],
];
const labels = desks
  .map(([x, y]) => [x, y - 54])
  .concat([
    [314, 70],
    [314, 205],
  ]);
const routes = [...desks, [314, 137], [314, 247]];
const outline = '#231c33',
  wood = '#bd7752',
  light = '#f7bf7b';
function box(x, y, w, h, fill, edge = outline) {
  pix(x, y, edge, w, h);
  pix(x + 1, y + 1, fill, w - 2, h - 2);
}
function slab(x, y, w, h, top = light, side = wood) {
  pix(x + 2, y + 5, '#24183245', w, h + 2);
  box(x, y, w, h + 5, side);
  box(x, y, w, h, top);
  pix(x + 2, y + 1, '#fff2bd80', w - 4, 1);
  pix(x + 2, y + h - 3, '#5d324745', w - 4, 2);
}
function plant(x, y, s = 1) {
  g(x, y, s, s);
  pix(-9, -1, '#20193255', 19, 3);
  box(-7, -11, 14, 11, '#b45645');
  box(-8, -12, 16, 4, '#ffab69');
  pix(-5, -8, '#e58059', 6, 6);
  for (let [dx, dy] of [
    [-7, -21],
    [6, -25],
    [0, -30],
    [9, -17],
    [-9, -15],
    [1, -18],
  ]) {
    stroke(0, -11, dx, dy, '#253a43');
    box(dx - 4, dy - 3, 8, 7, '#297260', '#173444');
    pix(dx - 2, dy - 5, '#4fa36a', 5, 6);
    pix(dx - 2, dy - 4, '#a8d777', 3, 2);
  }
  end();
}
function shelf(x) {
  box(x, 15, 58, 30, '#503342');
  for (let y of [26, 39]) {
    for (let k = 0; k < 13; k++) {
      let h = 6 + ((k * 7 + x) % 5);
      pix(
        x + 4 + k * 4,
        y - h,
        ['#91b7ba', '#ed9a63', '#b95659', '#8e89b5', '#e8c89e'][
          (k + x + y) % 5
        ],
        3,
        h,
      );
      pix(x + 4 + k * 4, y - 3, '#f9da99', 3);
    }
    slab(x, y, 58, 3, '#d6905c', '#724250');
  }
}
function mug(x, y) {
  box(x + 4, y + 1, 5, 5, cream);
  box(x, y, 7, 8, '#ebdebe');
  pix(x + 1, y + 1, '#79473b', 5, 2);
}
function windowPane(x) {
  slab(x, 9, 60, 35, '#79525b', '#352842');
  box(x + 3, 12, 54, 29, '#877abe');
  for (let k = 0; k < 12; k++) {
    const h = 5 + ((k * 11 + x) % 14);
    pix(x + 4 + k * 4, 40 - h, '#494976', 5, h);
    for (let j = 1; j < h - 1; j += 4)
      pix(x + 5 + k * 4, 40 - h + j, (k + j) % 3 ? '#777fbe' : '#ffdb87', 2, 2);
  }
  pix(x + 29, 12, '#383048', 2, 29);
  pix(x + 3, 24, '#383048', 54, 2);
  slab(x - 1, 40, 62, 3, '#dda975', '#77515a');
}
function couch(x, y, w, h) {
  slab(x, y, w, h, '#af425a', '#622e50');
  for (let i = 0; i < w - 5; i += 19)
    box(x + i + 3, y + 6, 18, h - 8, '#e7716f', '#9d4258');
  slab(x, y, w, 6, '#f78778', '#c35565');
  for (let a of [x - 2, x + w - 5])
    slab(a, y + 5, 7, h - 6, '#f68a78', '#ae4860');
  box(x + 9, y + 7, 11, 10, '#ffce83', '#9c5049');
  pix(x + 11, y + 9, '#fff1ba', 6);
}
function room() {
  pix(0, 0, '#141525', 400, 298);
  box(5, 5, 390, 286, '#30354d');
  for (let y = 49; y < 287; y += 8) {
    for (let x = -20 - (y % 16 ? 18 : 0); x < 234; x += 37) {
      let a = Math.max(x, 10),
        b = Math.min(x + 36, 234);
      pix(a, y, '#764552', b - a + 1, 8);
      pix(
        a,
        y,
        ['#ac6951', '#bb7656', '#b67054', '#b06c53'][Math.abs(x + y) % 4],
        b - a,
        7,
      );
      pix(a, y, '#fbc18a50', b - a);
      if (b - a > 16) pix(a + 6, y + 4, '#79413655', 7);
    }
  }
  pix(234, 49, '#4b7080', 156, 237);
  for (let y = 220; y < 286; y += 11)
    for (let x = 236; x < 390; x += 11)
      pix(x, y, ((x - 236 + y - 220) / 11) % 2 ? '#e5bc91' : '#875966', 11, 11);
  for (let x of [10, 236]) {
    let w = x === 10 ? 218 : 154;
    box(x, 8, w, 42, '#3e4965');
    pix(x + 1, 9, '#566384', w - 2, 3);
    pix(x + 1, 44, '#222535', w - 2, 5);
    pix(x, 50, '#25183142', w, 5);
  }
  for (let [y, h] of [
    [6, 119],
    [177, 112],
  ]) {
    box(224, y, 13, h, '#2e3049');
    pix(226, y + 1, '#636681', 9, h - 4);
    pix(237, y + 2, '#23173944', 4, h);
  }
  shelf(20);
  shelf(155);
  windowPane(86);
  windowPane(283);
  plant(254, 69);
  plant(374, 69);
  plant(23, 272);
  plant(207, 273);
  for (let x of [258, 370]) {
    box(x - 9, 17, 18, 22, '#d49761');
    box(x - 7, 19, 14, 18, '#edba89');
    pix(x - 5, 21, '#517799', 10, 14);
    pix(x - 3, 25, '#fff2bc', 6, 6);
    pix(x - 4, 30, '#ed8670', 8, 4);
  }
  // Woven carpet and a coffee table at the hub.
  box(257, 86, 114, 102, '#293e61', '#39465c');
  box(260, 89, 108, 96, '#44628b', '#f3bb75');
  for (let j = 0; j < 13; j++)
    for (let y of [91, 181]) pix(265 + 8 * j, y, '#cfa06a', 4, 2);
  couch(284, 95, 62, 23);
  couch(284, 155, 62, 22);
  slab(291, 128, 46, 17);
  mug(296, 131);
  box(313, 130, 15, 11, '#f8dfaa');
  pix(315, 132, '#e27163', 10, 2);
  pix(315, 136, '#995660', 8);
  // Coffee bar, espresso machine, mail tray and a little fridge.
  slab(245, 251, 92, 25);
  box(251, 236, 23, 25, '#566783');
  box(253, 238, 19, 10, '#9cbbcb');
  pix(255, 250, ink, 15, 9);
  pix(254, 242, '#ff9a7b', 3, 3);
  mug(258, 252);
  mug(281, 254);
  letter(315, 258, '#ef725a', true);
  slab(350, 240, 30, 36, '#a8c4c3', '#566c87');
  box(352, 243, 26, 12, '#e6e8d6');
  pix(355, 259, '#555a70', 2, 9);
  pix(368, 247, '#ed6963', 5, 4);
  plant(363, 241, 0.7);
}
function station(i, t) {
  let [x, y] = desks[i],
    r = roles[i],
    active = states[i] === 'active';
  g(x, y);
  pix(-36, -10, '#34203660', 76, 19);
  for (let a of [-34, 28]) box(a, -11, 7, 18, '#7e4750');
  slab(-37, -23, 74, 23, '#e6a767', '#965548');
  box(-12, -16, 24, 5, '#62637d');
  box(-16, -35, 32, 23, '#a1b1be');
  box(-14, -33, 28, 17, '#212840');
  for (let a = 0; a < 4; a++)
    pix(
      -11,
      -30 + a * 3,
      active ? r.paint : '#647193',
      4 + ((a * 7 + i * 4 + (active ? Math.floor(t * 8) : 0)) % 18),
      1,
    );
  pix(11, -15, active ? '#b3ff97' : '#d7836c', 2);
  box(-11, -9, 22, 7, '#eedabe');
  for (let k = 0; k < 6; k++) pix(-9 + k * 3, -7, '#77687a', 2, 3);
  mug(21, -15);
  if (i % 2) plant(-26, -11, 0.55);
  else {
    box(-32, -18, 12, 13, '#fff0be');
    pix(-30, -16, r.shade, 8, 2);
    pix(-30, -12, wood, 6);
  }
  box(-10, 6, 20, 13, r.shade);
  box(-10, 4, 20, 12, r.paint);
  end();
}
function person(i, t, walking = false, back = false) {
  const r = roles[i],
    hair = ['#473246', '#af4738', '#252438', '#644147'][i],
    skin = ['#ffd195', '#ffcd9f', '#ac664d', '#f8bc87'][i];
  const step = walking ? round(sin(t * 16) * 2) : 0;
  pix(-9, 0, '#2b1e394b', 19, 3);
  for (let s of [-1, 1]) box(s * 4 - 2, -7, 6, 9 + s * step, '#464460');
  g(0, walking ? -Math.abs(step) : round(sin(t * 2 + i) * 0.6));
  box(-7, -15, 15, 11, r.shade);
  pix(-5, -14, r.paint, 11, 7);
  for (let s of [-1, 1]) {
    const y = back ? -16 + round(sin(19 * t) * s) : -11 - s * step;
    box(s * 8 - 2, y, 5, 7, r.paint);
    pix(s * 8 - 1, y + (back ? 0 : 5), skin, 3, 2);
  }
  box(-9, -28, 19, 15, hair);
  box(-7, -31, 15, 6, hair, hair);
  pix(-8, -28, hair, 17, 4);
  pix(-6, -29, ['#785368', '#e57b47', '#494660', '#956051'][i], 10, 2);
  if (i === 1) box(-12, -31, 7, 11, hair);
  if (i === 2)
    for (let j = 0; j < 4; j++) pix(-9 + 5 * j, -32 + (j % 2), hair, 5, 7);
  if (i === 3) box(-4, -35, 10, 6, hair);
  if (!back) {
    pix(-6, -23, skin, 13, 10);
    pix(-5, -13, skin, 11);
    pix(-6, -23, hair, 4, 3);
    pix(-3, -24, hair, 6, 2);
    const blink = (t + i) % 4 < 0.16;
    for (let x of [-4, 3]) {
      if (i === 0 || i === 3) box(x - 2, -21, 6, 5, skin);
      pix(x, -20, ink, 2, blink ? 1 : 3);
    }
    pix(-1, -15, '#923e44', 3);
  } else pix(-6, -15, hair, 13, 3);
  end();
}
function walk(path, d) {
  for (let j = 1; j < path.length; j++) {
    const [x, y] = path[j - 1],
      [a, b] = path[j],
      len = Math.hypot(a - x, b - y);
    if (d < len)
      return [round(x + ((a - x) * d) / len), round(y + ((b - y) * d) / len)];
    d -= len;
  }
  return path.at(-1);
}
// Idle walks are decorative. Retrace the corridor when a real task arrives.
const walks = desks.map(() => ({ distance: 0, at: 0 }));
function route(i, t) {
  const [x, y] = desks[i],
    home = [x, y + 14],
    trip = walks[i];
  const phase = (t + 16 * i) % 64;
  const available =
    online && !replay && current?.status !== 'active' && inspecting !== i;
  const target = available && phase < 15 ? Math.min(phase, 15 - phase) * 52 : 0;
  const step = Math.min(0.1, Math.max(0, t - trip.at)) * (available ? 65 : 320);
  trip.at = t;
  trip.distance = reduced.matches
    ? 0
    : trip.distance + Math.max(-step, Math.min(step, target - trip.distance));
  const aisle = x === 62 ? 116 : 119;
  const path = [
    home,
    [aisle, y + 14],
    [aisle, 157],
    [262, 157],
    [262, 200],
    [282, 200],
  ];
  return walk(path, trip.distance);
}
function kaya(t) {
  const x = round(342 + 26 * sin(t * 0.47)),
    y = 213;
  g(x, y, cos(t * 0.47) > 0 ? 1 : -1, 1);
  pix(-10, 0, '#382b4566', 21, 2);
  for (let j = 0; j < 9; j++)
    pix(
      -9 - j,
      -6 - round((j * j) / 12 + (sin(t * 3) * j) / 4),
      j % 5 < 2 ? ink : '#ed873b',
      3,
      3,
    );
  box(-10, -10, 16, 10, '#fff0cf');
  pix(-9, -9, '#e28747', 6, 5);
  for (let a of [-8, 1]) pix(a, -2 + round(sin(t * 9 + a)), '#fff4dc', 3, 3);
  box(0, -16, 13, 12, '#fff5df');
  pix(1, -18, ink, 4, 7);
  pix(8, -18, '#f58b47', 4, 7);
  pix(4, -11, ink, 2, 2);
  pix(10, -11, ink, 2, 2);
  pix(7, -8, '#f38579', 2);
  end();
}
const floor = document.createElement('canvas');
floor.width = 400;
floor.height = 298;
c = floor.getContext('2d');
room();
c = ctx;
function draw(now) {
  const t = reduced.matches ? 0 : now / 1000;
  c = ctx;
  c.imageSmoothingEnabled = false;
  c.drawImage(floor, 0, 0);
  for (let i = 0; i < 4; i++) station(i, t);
  for (let i = 0; i < 4; i++) {
    let [x, y] = route(i, t),
      [dx, dy] = desks[i],
      working = states[i] === 'active';
    g(x, y);
    const seated = x === dx && y === dy + 14;
    person(i, t, !seated, working && seated);
    if (working) {
      box(11, -39, 19, 12, cream);
      pix(14, -28, cream, 3, 3);
      for (let j = 0; j < 3; j++)
        pix(15 + 4 * j, -34 + round(sin(t * 6 - j)), ink, 2, 2);
    }
    end();
  }
  kaya(t);
  flights = flights.filter((m) => now - m.start < 1250);
  for (const m of flights) {
    const p = clamp((now - m.start) / 1250),
      [x, y] = routes[m.from],
      [a, b] = routes[m.to];
    letter(
      x + (a - x) * p,
      y + (b - y) * p - sin(p * PI) * 24,
      roles[m.from].paint,
    );
  }
}
function animate(e) {
  if (e.dst !== null && !reduced.matches && !document.hidden)
    flights.push({ from: e.src, to: e.dst, start: performance.now() });
}
let states = Array(4).fill('idle'),
  flights = [],
  inspecting = -1;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelReplay();
  else render();
});
let runs = [],
  selected = '',
  online = false,
  partial = false,
  current = null,
  replay = null;
const runSelect = $('#runs'),
  log = $('#log'),
  play = $('#replay');
const stamp = (ms) =>
  new Date(ms).toLocaleTimeString('en-GB', { hour12: false });
const runDate = (ms) =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) +
  ' · ' +
  stamp(ms);
const labelsByKind = {
  request: 'Team run started',
  start: 'Started work',
  assign: 'Assignment received',
  update: 'Progress update',
  check: 'Ran a local command',
  command: 'Local command ended',
  tool: 'Tool activity',
  message: 'Message received',
  finish: 'Finished work',
  stopped: 'Step interrupted',
  report: 'Report received',
  brief: 'Reply prepared',
};
const statusText = {
  idle: 'Idle',
  active: 'Working',
  done: 'Finished',
  quiet: 'No recent update',
  stopped: 'Stopped',
};
function tick(now) {
  raf = 0;
  if (document.hidden || reduced.matches) return;
  if (now - last >= (flights.length ? 31 : 83)) {
    last = now;
    draw(now);
  }
  raf = requestAnimationFrame(tick);
}
function paint() {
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
  c = av.getContext('2d');
  c.imageSmoothingEnabled = false;
  pix(0, 0, roles[id].paint, 48, 48);
  if (id < 4) {
    g(23, 62, 1.9);
    person(id, 1);
    end();
  } else if (id === 4) {
    g(24, 24, 2);
    letter(0, 0, '#ee684c');
    end();
  } else if (id === 5) {
    pix(6, 6, ink, 36, 36);
    c.font = 'bold 27px monospace';
    c.fillStyle = cream;
    c.fillText('J', 16, 33);
  }
  c = ctx;
  return av;
}
function filterBy(id) {
  inspecting = inspecting === id ? -1 : id;
  log.scrollTop = 0;
  render();
}
roles.forEach((r, j) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'seat' + (j === 4 ? ' relay' : j === 5 ? ' owner' : '');
  const [x, y] = labels[j];
  el.style.left = x / 4 + '%';
  el.style.top = y / 2.98 + '%';
  el.style.setProperty('--team', r.paint);
  const label = document.createElement('span');
  label.className = 'place';
  if (j < 4) label.append(document.createElement('b'));
  label.append(r.name);
  el.append(label);
  el.addEventListener('click', () => filterBy(j));
  scene.appendChild(el);
  controls.push(el);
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
  const role = e.kind === 'assign' ? e.dst : e.src;
  el.style.setProperty('--name', roles[role].paint);
  const route =
    roles[e.src].name + (e.dst === null ? '' : ' → ' + roles[e.dst].name);
  head.append(node('strong', route), node('time', stamp(e.at)));
  block.append(head, node('p', labelsByKind[e.kind]));
  if (e.text) {
    const note = node('p', e.text, 'note');
    block.append(note);
    if (e.text.length > 75) {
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
    const empty = !online
      ? 'Waiting for the office to reconnect.'
      : inspecting >= 0
        ? 'No activity here in this run.'
        : 'No saved team runs yet. Start a Purrse team briefing to watch it here.';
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
  const r = current,
    events = r ? r.events.slice(0, replay?.n) : [];
  const mode = replay ? 'replay' : !online ? 'offline' : r?.status || 'idle';
  states = Array(4).fill('idle');
  for (const e of events) {
    if (e.kind === 'assign' && e.dst < 4) states[e.dst] = 'active';
    if (e.src < 4 && !['message', 'assign'].includes(e.kind)) {
      states[e.src] = ['report', 'finish'].includes(e.kind)
        ? 'done'
        : e.kind === 'stopped'
          ? 'stopped'
          : 'active';
    }
  }
  states = states.map((s) =>
    s === 'active' && !['active', 'replay'].includes(mode)
      ? mode === 'stopped'
        ? 'stopped'
        : 'quiet'
      : s,
  );

  controls.forEach((el, i) => {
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
    offline: 'Connection lost',
    idle: 'Team idle',
    active: working,
    quiet:
      r?.outcome === 'queued'
        ? 'Task queued'
        : r?.outcome === 'review'
          ? 'Awaiting review'
          : 'No recent update',
    stopped: r?.outcome === 'blocked' ? 'Task blocked' : 'Run interrupted',
    done: selected ? 'Completed run' : 'Team idle',
    replay: 'Replay · ' + replay?.n + ' of ' + r?.events.length,
  };
  $('#status').textContent = titles[mode];
  const reports = events.filter(
    (e) => e.kind === 'report' && e.dst === 4,
  ).length;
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
      ? 'Reconnecting to the cloud office…'
      : !r
        ? 'Waiting for a Purrse team run'
        : mode === 'done'
          ? (selected ? 'Finished ' : 'Last run ended ') +
            stamp(events.at(-1).at) +
            ' · ' +
            meta
          : mode === 'replay'
            ? 'Recorded ' + runDate(r.start)
            : mode === 'quiet' || mode === 'stopped'
              ? 'Last event at ' + stamp(events.at(-1).at)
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
    const summary = interrupted
      ? reports
        ? 'Some steps interrupted · '
        : 'No reports · '
      : '';
    if (outcome)
      $('#info').textContent = runDate(r.start) + ' · ' + summary + outcome;
  }
  play.disabled = !r || !online || r.status === 'active' || r.events.length < 2;
  play.textContent = replay ? 'End replay' : 'Replay';
  $('#progress').hidden = !replay;
  if (replay)
    $('#progress div').style.width = (100 * replay.n) / r.events.length + '%';
  $('#scope').textContent =
    inspecting < 0 ? 'Conversation history' : roles[inspecting].name;
  $('#clear').hidden = inspecting < 0;
  $('#hint').textContent = partial
    ? 'Some session records are unavailable.'
    : inspecting < 0
      ? 'Select a desk to see its messages.'
      : inspecting < 4
        ? statusText[states[inspecting]] + ' · ' + roles[inspecting].name
        : 'Showing messages to and from ' + roles[inspecting].name + '.';
  showLog(events);
  paint();
}
function cancelReplay() {
  if (replay) clearTimeout(replay.timer);
  replay = null;
  flights = [];
}
function advance() {
  if (!replay) return;
  if (replay.n >= current.events.length) {
    cancelReplay();
    render();
    return;
  }
  animate(current.events[replay.n++]);
  render();
  replay.timer = setTimeout(advance, 1650);
}
play.onclick = () => {
  if (replay) {
    cancelReplay();
    render();
    return;
  }
  if (!current) return;
  inspecting = -1;
  log.scrollTop = 0;
  replay = { n: 0 };
  advance();
};
$('#clear').onclick = () => filterBy(-1);
function sync(data) {
  const first = !online,
    changed = partial !== data.partial;
  partial = data.partial;
  online = true;
  $('#now').textContent = stamp(data.now);
  $('#link').textContent = partial ? 'Partial feed' : 'Connected';
  $('#link').dataset.state = partial ? 'partial' : 'ok';
  const old = runs.map((r) => r.id + r.status).join();
  runs = data.runs;
  if (!runs.some((r) => r.id === selected)) selected = '';
  if (old !== runs.map((r) => r.id + r.status).join()) {
    const options = [new Option('Follow latest', '')];
    for (const r of runs) {
      const question = r.events[0]?.text || 'Team run';
      const title = question.slice(0, 38) + (question.length > 38 ? '…' : '');
      options.push(
        new Option(
          (r.status === 'active' ? 'Live · ' : '') +
            (String(r.id).startsWith('job-') ? 'Task · ' : '') +
            title +
            ' · ' +
            runDate(r.start),
          r.id,
        ),
      );
    }
    runSelect.replaceChildren(...options);
    runSelect.value = selected;
  }
  choose(first, changed);
}
function choose(first = false, force = false) {
  const next =
    runs.find((r) => r.id === selected) ||
    runs.find((r) => r.status === 'active') ||
    runs[0] ||
    null;
  const switched = next?.id !== current?.id;
  if (switched || first) {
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
