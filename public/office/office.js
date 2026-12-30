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
const reduced = matchMedia('(prefers-reduced-motion: reduce)'),
  theme = matchMedia('(prefers-color-scheme: dark)');
let dark = false,
  c = ctx,
  bg,
  w = 0,
  h = 0,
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
function tile(u, v, A, B, z, color) {
  const [x, y] = grid(u, v, z);
  for (let j = 0; j < (A + B) / 2; j++) {
    let start = j < B / 2 ? -2 * j : 2 * j - 2 * B + 1;
    let stop = j < A / 2 ? 2 * j : -2 * j + 2 * A - 1;
    pix(x + start - 1, y + j, color, Math.max(1, stop - start + 3));
  }
}
function cube(u, v, A, B, z, H, T, F, R, edge = ink) {
  let [x, y] = grid(u, v, z + H);
  for (let j = 0; j < B; j++)
    pix(
      x + A - 1 - j,
      y + A / 2 + Math.floor(j / 2),
      j === 0 || j === B - 1 ? edge : R,
      1,
      H + 1,
    );
  for (let j = 0; j < A; j++)
    pix(
      x - B + 1 + j,
      y + B / 2 + Math.floor(j / 2),
      j === 0 || j === A - 1 ? edge : F,
      1,
      H + 1,
    );
  tile(u, v, A, B, z + H, T);
  axis(x, y, A, 1, 1, edge);
  axis(x, y, B, -1, 1, edge);
  for (let k of [0, H]) {
    axis(x - B + 1, y + B / 2 + k, A, 1, 1, edge);
    axis(x + A - 1, y + A / 2 + k, B, -1, 1, edge);
  }
}
function halo(x, y, r, fg) {
  let a = c.createRadialGradient(x, y, 1, x, y, r);
  a.addColorStop(0, fg);
  a.addColorStop(1, fg.slice(0, 7) + '00');
  pix(x - r, y - r, a, r * 2, r * 2);
}
function spark(x, y, tint = cream) {
  pix(x, y - 2, tint, 1, 5);
  pix(x - 2, y, tint, 5, 1);
  pix(x, y, '#fffce9');
}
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
function tinyPaw(x, y, shade) {
  pix(x - 2, y, shade, 5, 2);
  pix(x - 1, y - 1, shade, 3);
  pix(x - 3, y - 2, shade, 1, 2);
  pix(x + 3, y - 2, shade, 1, 2);
  pix(x - 2, y - 4, shade, 1, 2);
  pix(x + 1, y - 4, shade, 1, 2);
}
function books(u, v, z, col) {
  for (let k = 0; k < 3; k++) {
    let f = ['#688ec2', '#c64a50', '#efab57'][(k + col) % 3];
    cube(
      u - (k % 2),
      v,
      6,
      10,
      z + k * 3,
      2,
      f,
      '#f1c995',
      '#f2bf83',
      '#513041',
    );
  }
}
function computer(id, t, active, sent) {
  const d = roles[id];
  // Laptop and tiny inset screen
  g(12, -19);
  for (let k = -1; k < 2; k++) axis(-9, k, 12, 1, 1, '#373143');
  pix(-1, -7, ink, 4, 11);
  pix(0, -5, '#81798c', 2, 8);
  for (let x = -11; x <= 11; x++) {
    let z = Math.floor(x / 2) - 13;
    pix(x, z - 2, ink, 1, 17);
    if (x > -11 && x < 11) pix(x, z - 1, '#535670', 1, 15);
    if (x > -10 && x < 10) pix(x, z, active ? '#1c2a42' : '#252438', 1, 12);
    if (x > -11 && x < 10) pix(x, z - 1, '#858194');
  }
  function led(x, y, f, a = 1) {
    for (let j = 0; j < a; j++)
      pix(x + j, -13 + Math.floor((x + j) / 2) + y, f);
  }
  if (id === 0) {
    for (let k = 0; k < 5; k++) {
      let a = -8 + (k % 3) * 2;
      led(a, k * 2 + 1, ['#ffc773', '#ee888b', '#6cb7f2'][k % 3], 3);
      led(
        a + 4,
        k * 2 + 1,
        k % 2 ? '#7fc3fa' : '#78d4b0',
        k === 4 && active ? 1 + (Math.floor(t * 6) % 6) : 5,
      );
    }
  } else if (id === 1) {
    for (let k = 1; k <= 10; k++) led(-7, k, '#db5b68', 11);
    tinyPaw(-2, -7, cream);
    for (let j = 0; j < 3; j++)
      led(6, 1 + j * 3, [cream, '#8adfda', '#ff927a'][j], 2);
  } else if (id === 2) {
    for (let k = -8; k < 9; k++) {
      let v = [5, 5, 5, 4, 5, 6, 7, 3, 1, 6, 6, 5, 4, 5, 7, 6, 5][
        (k + 8 + (active ? Math.floor(t * 4) : 0)) % 17
      ];
      led(k, 9, '#405472');
      led(k, v, d.paint);
      led(k, v + 1, '#3e967a');
    }
  } else {
    for (let i = 0; i < 3; i++) {
      led(
        -7,
        2 + 3 * i,
        sent || states[i] === 'done' ? '#91dfa0' : '#ab8281',
        2,
      );
      led(-3, 2 + 3 * i, i % 2 ? d.paint : '#f0eee8', 10 - i);
    }
  }
  led(9, 13, active ? '#81f4ae' : '#f78c73');
  if (active) halo(0, -6, 22, d.paint + '36');
  end();
}
function desk(id, t, working, sent) {
  const d = roles[id];
  // Dark stained oak pedestals, brass pulls
  for (let v of [-19, 8]) {
    cube(-3, v, 15 + 1, 12, 0, 15, '#b77347', '#704036', '#784539');
    for (let z of [4, 9, 14]) {
      axis(-13 - v, z - 20 + v / 2, 13, 1, 1, '#6e4139');
    }
    for (let j = 0; j < 2; j++) {
      let [x, y] = grid(13, v, 0);
      axis(x - 2, y - 5 - 6 * j, 8, -1, 1, '#512c31');
      axis(x - 4, y - 4 - 6 * j, 4, -1, 1, '#da9159');
    }
  }
  cube(-8, -22, 24, 44, 15, 4, '#ac684e', '#82503d', '#613738');
  tile(-6, -20, 20, 40, 19, '#c68256');
  for (let j = 0; j < 3; j++)
    axis(-2 + j * 7, -10 + j * 3, 14, -1, 1, '#91513a55');
  axis(-29, -12, 24, 1, 1, '#eca565');
  axis(-6, -1, 44, 1, -1, '#9f5f47');
  if (id === 3 || id === 1) {
    books(2, 11, 19, id);
  } else {
    // Mug
    g(-15, -13);
    pix(-4, -7, ink, 8, 8);
    pix(-3, -6, id === 2 ? '#f2c18b' : '#99cce6', 6, 6);
    pix(-2, -5, '#fff0c9', 1, 4);
    pix(4, -6, ink, 2, 5);
    pix(3, -5, '#ffdaa1', 2, 3);
    pix(-3, -7, cream, 6);
    pix(-2, -6, '#44243c', 4);
    let tick = Math.floor(t * 5) % 5;
    if (tick < 4) {
      pix(-2 + (tick % 2), -10 - tick, '#ffefd697', 1, 2);
      pix(tick % 2, -13 - tick, '#ffefd68a', 1, 2);
    }
    end();
  }
  let [x, y] = grid(-5, 1, 19);
  if (id === 1 || id === 3) {
    tile(-7, -4, 10, 14, 19, '#ffdcaa');
    tile(-7, -3, 10, 12, 19, '#fff1c7');
    for (let j = 0; j < 3; j++)
      axis(x + 1 + j * 2, y + 1 + j, 6, -1, 1, j === 1 ? d.shade : '#b48061');
  } else {
    tile(-6, -5, 8, 14, 19, ink);
    tile(-5, -4, 6, 12, 19, '#9393a2');
    for (let j = 0; j < 4; j++)
      axis(x + 4 - 2 * j, y - 1 + j, 6, 1, 1, '#4f4a61');
  }
  computer(id, t, working, sent);
}
function rug(i, x, y, flip) {
  let d = roles[i];
  g(x, y, flip, 1);
  let R = 22;
  tile(-R + 1, -R + 1, 2 * R, 2 * R, -1, '#0e0a16a8');
  tile(-R, -R, 2 * R, 2 * R, 0, '#191628');
  tile(
    -R + 2,
    -R + 2,
    2 * R - 4,
    2 * R - 4,
    0,
    ['#486684', '#985554', '#43786c', '#a08052'][i],
  );
  tile(-R + 4, -R + 4, 2 * R - 8, 2 * R - 8, 0, d.paint);
  tile(
    -R + 6,
    -R + 6,
    2 * R - 12,
    2 * R - 12,
    0,
    ['#3e586d', '#904851', '#376259', '#8d6e48'][i],
  );
  for (let k = 0; k < 6; k++) {
    axis(-37 + k * 6, 2 + k * 3, 3, 1, 1, '#ffffe543');
    axis(37 - k * 6, 2 + k * 3, 3, -1, 1, '#ffffe543');
  }
  tile(-20, -11, 38, 32, 0, '#100d254a');
  tile(-10, -20, 26, 38, 0, '#0e081d6b');
  end();
}
const officeArt = new Image(),
  cats = new Image();
const sprites = [
  [0, 0],
  [0, 96],
  [96, 96],
  [96, 0],
];
const places = [
  [145, 168],
  [120, 217],
  [280, 217],
  [255, 168],
  [200, 203],
  [200, 265],
];
const labels = [
  [126, 103],
  [108, 245],
  [292, 245],
  [274, 103],
  [200, 209],
  [200, 275],
];
function cat(i, x, y, S, t, work, cheer, bust = false) {
  const [u, v] = sprites[i];
  const X = x - S / 2,
    Y = y - S;
  const beat = work ? round(sin(t * 9 + i)) : sin(t * 2 + i) > 0.86 ? -1 : 0;
  const look = work ? round(Math.max(0, cos(t * 3 + i))) : 0;
  const blink =
    !bust &&
    ((t + 1.15 * i + 0.5) % 4.3 < 0.15 || (cheer && sin(t * 2 + i) > 0.85));
  const q = S / 96;
  // The torso moves at shoulder height. Keep the chair planted.
  if (!bust) {
    c.drawImage(cats, u, v + 46, 96, 50, X, Y + S / 2 - 1, S, S / 2 + 1);
    c.drawImage(cats, u, v, 96, 49, X + look, Y + beat, S, S / 2 + 2);
  } else c.drawImage(cats, u, v, 96, 96, X, Y, S, S);
  if (blink) {
    const skin = ['#29263b', '#ffd794', '#919eae', '#fff5ea'][i];
    for (let k = 0; k < 2; k++) {
      let ex = round(X + look + (k ? 63 : 50) * q),
        ey = round(Y + beat + (k ? 30 : 33) * q);
      let a = k ? 1 : 2;
      pix(ex - a, ey - 2, skin, 2 * a + 1, 4);
      pix(ex - a, ey, ink, 2 * a + 1);
      pix(ex - a + 1, ey - 1, ink, 2 * a - 1);
    }
  }
}
function worker(i, t, work, cheer) {
  const [x, y] = places[i],
    f = roles[i].flip;
  g(x, y, f, 1);
  cat(i, -22, 2, 56, t, work, cheer);
  desk(i, t, work, cheer);
  // One typing beat on each outstretched paw.
  const [u, v] = sprites[i],
    tap = work ? Math.round(sin(t * 11 + i)) : 0;
  c.drawImage(cats, u + 58, v + 42, 19, 12, -16, -28 + tap, 11, 7);
  if (work) {
    pix(-6, -19, dark ? '#ffe5a8' : '#fcfcdb', 2);
    pix(-2, -17, roles[i].paint, 2);
  }

  if (work || cheer) {
    g(0, -52 + round(sin(t * 4 + i)));
    pix(-8, -5, ink, 17, 11);
    pix(-9, -4, ink, 19, 9);
    pix(-7, -4, cream, 15, 9);
    pix(-8, -3, cream, 17, 7);
    pix(-5, 4, ink, 4, 3);
    pix(-4, 4, cream, 2, 2);
    if (work)
      for (let k = 0; k < 3; k++)
        pix(
          -5 + k * 4,
          -1 - round(Math.max(0, sin(t * 6 - k))),
          roles[i].shade,
          2,
          2,
        );
    else {
      g(0, 0, f, 1);
      axis(-4, 0, 5, 1, 1, '#156550');
      for (let k = 0; k < 5; k++) pix(k, 2 - k, '#156550', 2, 2);
      end();
    }
    end();
  }
  end();
}
function hub(i, t) {
  g(200, 201);
  let n = states.slice(0, 3).filter((s) => s === 'done').length;
  if (i === 1 || i === 6 || i === 8) halo(0, -5, 31, '#ffd97085');
  tile(-14, -14, 32, 32, 0, '#0e0b158a');
  cube(-12, -12, 24, 24, 0, 3, '#f1b861', '#794332', '#532d39');
  cube(-11, -11, 22, 22, 3, 11, '#dc7c51', '#bc4b38', '#903344');
  cube(-12, -12, 24, 24, 14, 3, '#ffd388', '#b45a3e', '#ae5b46');
  tile(-9, -9, 18, 18, 17, '#eb9049');
  tile(-7, -7, 14, 14, 17, '#74253b');
  tile(-5, -5, 10, 10, 17, ink);
  if (i > 0 && i !== 8)
    letter(
      0,
      -19 + round(sin(t * 3)),
      n && i < 7 ? roles[n - 1].shade : '#f7635a',
      n === 3 && i < 7,
    );
  else tinyPaw(0, -16, cream);
  for (let j = 0; j < 3; j++) {
    let a = roles[j];
    pix(-7 + j * 6, -7, ink, 4, 4);
    pix(-6 + j * 6, -6, states[j] === 'done' ? a.paint : '#a08371', 2, 2);
  }
  end();
}
const wires = [
  [
    [182, 180],
    [183, 164],
    [175, 154],
    [168, 149],
  ],
  [
    [176, 199],
    [161, 197],
    [153, 202],
    [143, 203],
  ],
  [
    [224, 199],
    [239, 197],
    [247, 202],
    [257, 203],
  ],
  [
    [218, 180],
    [217, 164],
    [225, 154],
    [232, 149],
  ],
  null,
  [
    [200, 220],
    [195, 229],
    [195, 235],
    [200, 241],
  ],
];
function loc(index, u) {
  let m = 1 - u;
  return [0, 1].map((j) => {
    let [a, b, d, e] = wires[index].map((p) => p[j]);
    return round(
      a * m * m * m + 3 * b * m * m * u + 3 * d * m * u * u + e * u * u * u,
    );
  });
}
function beam(k, m, t) {
  let active = m.fly.includes(k),
    out = m.backward ? -1 : 1,
    col = roles[k].paint;
  if (!active && m.i === 0 && k !== 5) return;
  const pts = wires[k],
    len = 40;
  for (let j = 0; j < len; j++) {
    let [x, y] = loc(k, j / len);
    if (active) {
      pix(x - 1, y - 1, '#140d25', 3, 3);
    } else if (!(j % 6)) {
      pix(x - 1, y, ink + 'af', 3, 2);
      pix(x, y, col + 'd2', 2, 1);
    }
  }
  if (!active) return;
  for (let j = 0; j < len; j++) {
    let [x, y] = loc(k, j / len);
    pix(
      x,
      y,
      (((j * 2 + 100 - out * round(t * 24)) % 15) + 15) % 15 < 7
        ? col
        : '#ffe8bb',
    );
  }
  let [px, py] = loc(k, m.backward ? 0.05 : 0.95),
    [rx, ry] = loc(k, m.backward ? 0.24 : 0.76);
  let dx = px - rx,
    dy = py - ry,
    dist = Math.hypot(dx, dy) || 1;
  for (let j = -1; j < 2; j += 2)
    for (let h = 0; h < 4; h++)
      pix(
        px + ((-dx - dy * j) * h) / dist - 1,
        py + ((-dy + dx * j) * h) / dist - 1,
        cream,
        2,
        2,
      );
}
function send(k, m, t) {
  let part = clamp((m.f - 0.02) * 1.29),
    s = sin(part * PI);
  let [px, py] = loc(k, m.backward ? 1 - part : part),
    lift = round(s * (k === 5 ? 4 : 10));
  if (part > 0.991) {
    if (m.f < 0.97) spark(px + 3, py - 6, cream);
    return;
  }
  pix(px - 5, py + 3, '#29132f6c', 10, 2);
  halo(px, py - lift, 17, roles[k].paint + '69');
  letter(px, py - lift, roles[k].shade, m.i === 6);
  if (s > 0.55) spark(px + 9, py - 7 - lift, roles[k].paint);
}
function logo() {
  const gridLetters = [
    ['11110', '11001', '11001', '11110', '11000', '11000', '11000'],
    ['00000', '00000', '11001', '11001', '11001', '11001', '01111'],
    ['00000', '00000', '11011', '11100', '11000', '11000', '11000'],
    ['00000', '00000', '11011', '11100', '11000', '11000', '11000'],
    ['00000', '00000', '01111', '11000', '01110', '00011', '11110'],
    ['00000', '00000', '01110', '11001', '11111', '11000', '01111'],
  ];
  g(9, 9);
  pix(3, 8, '#d64d4d', 12, 5);
  pix(5, 6, '#ff7963', 8, 6);
  pix(4, 8, '#ff7963', 10, 4);
  for (let [x, y] of [
    [1, 4],
    [5, 0],
    [10, 0],
    [14, 4],
  ]) {
    pix(x, y, '#ff8063', 3, 4);
    pix(x, y, '#ffba86', 2);
  }
  gridLetters.forEach((l, i) =>
    l.forEach((r, j) => {
      for (let k = 0; k < 5; k++)
        if (r[k] === '1')
          pix(23 + 12 * i + 2 * k, 2 * j, j < 4 ? '#fff2ca' : '#ffdbad', 2, 2);
    }),
  );
  end();
}
function prepare() {
  if (!cats.naturalWidth || !officeArt.naturalWidth) return;
  w = 400;
  h = 298;
  dark = theme.matches;
  canvas.width = w;
  canvas.height = h;
  bg = document.createElement('canvas');
  bg.width = w;
  bg.height = h;
  c = bg.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(officeArt, 0, 0, w, h);
  if (!dark) pix(0, 0, '#ffb8510b', 400, 298);
  logo();
  for (let i = 0; i < 4; i++) rug(i, ...places[i], roles[i].flip);
  beams();
  for (let a of [
    [16, 28],
    [103, 9],
    [278, 18],
    [365, 44],
    [313, 27],
    [354, 258],
    [27, 260],
    [360, 271],
    [146, 287],
    [288, 283],
  ]) {
    pix(...a, '#ffd8b699');
  }
  c = ctx;
  c.imageSmoothingEnabled = false;
}
function outbox(m, t) {
  g(200, 255);
  tile(-12, -12, 28, 28, -1, '#100b19a0');
  cube(-12, -12, 24, 24, 0, 5, '#ad6648', '#603844', '#572c37');
  tile(-10, -10, 20, 20, 5, '#71374a');
  tile(-8, -8, 16, 16, 5, '#2e1b2b');
  for (let j = 0; j < 4; j++)
    axis(-14 + j * 3, 0 + j * 1.5, 6, 1, 1, '#d78b5c');
  if (m.i === 8 && m.f >= 0.77) {
    halo(0, -9, 28, '#ffaf5a77');
    letter(
      0,
      -11 + round(sin(t * 2)),
      m.i === 8 ? '#5aca99' : '#ff9163',
      m.i === 8,
    );
  } else {
    tinyPaw(0, -4, '#ed9974');
  }
  end();
}
function beams() {
  g();
  c.globalCompositeOperation = 'screen';
  for (let s of [
    [52, 107, 146],
    [111, 76, 117],
  ]) {
    let [x, y, z] = s;
    const glow = c.createLinearGradient(x, y, x + 52, z + 68);
    glow.addColorStop(0, '#ffe59d1f');
    glow.addColorStop(0.5, '#ffcd7520');
    glow.addColorStop(1, '#ffd57100');
    c.fillStyle = glow;
    for (let a = 0; a < 4; a++) {
      c.beginPath();
      c.moveTo(x + 10 * a, y - 5 * a);
      c.lineTo(x + 10 * a + 8, y - 5 * a - 4);
      c.lineTo(x + 78 + a * 12, z + 68 - 5 * a - 4);
      c.lineTo(x + 64 + a * 12, z + 68 - 5 * a);
      c.fill();
    }
  }
  end();
}
function twinkle(t) {
  for (let [x, y] of [
    [44, 136],
    [105, 102],
    [255, 87],
    [300, 113],
    [355, 135],
  ]) {
    halo(x, y, 16, '#ffa04740');
    halo(
      x,
      y,
      8,
      '#fff567' + Math.round(90 + 28 * sin(t * 2 + x)).toString(16),
    );
  }
  for (let j = 0; j < 15; j++) {
    const x = 60 + ((j * 39) % 115) + 4 * sin(t * 0.87 + j * 3),
      y = 105 + ((j * 63) % 75) + 5 * sin(t * 0.71 + j * 5);
    if (sin(t * 1.91 + j * 19) > 0.45) pix(x, y, '#fff8bca0');
  }
  for (let [x, y] of [
    [55, 36],
    [304, 15],
    [373, 242],
    [32, 239],
    [132, 278],
  ])
    if (sin(t * 2 + x) > 0) spark(x, y, '#c5917285');
}
// All movement is driven by recorded deliveries. A desk can receive work while
// another is returning a report. No scripted loop runs while the team is idle.
let states = Array(4).fill('idle'),
  flights = [],
  inspecting = -1,
  delivered = false;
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
  stopped: 'Run interrupted',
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
function animate(e) {
  if (e.dst === null || reduced.matches || document.hidden) return;
  const start = performance.now();
  if (e.src !== 4 && e.dst !== 4) {
    flights.push({ peer: true, start, from: e.src, to: e.dst });
  } else {
    const backward = e.dst === 4,
      k = backward ? e.src : e.dst;
    flights.push({
      start,
      k,
      backward,
      i: k === 5 ? (backward ? 0 : 8) : k === 3 && !backward ? 6 : 1,
      fly: [k],
    });
  }
}
function draw(now) {
  if (!bg) return;
  const t = reduced.matches ? 0 : now / 1000;
  c = ctx;
  c.drawImage(bg, 0, 0);
  twinkle(t);
  flights = flights.filter((m) => now - m.start < 1250);
  for (let j of [0, 3, 1, 2]) {
    const [x, y] = places[j],
      active = states[j] === 'active';
    if (active || inspecting === j) halo(x, y - 23, 44, roles[j].paint + '42');
    worker(
      j,
      t,
      active,
      flights.some((m) => m.k === j && m.backward),
    );
  }
  hub(flights.length ? 1 : 0, t);
  const delivery = flights.find((m) => m.i === 8);
  outbox(
    { i: delivered ? 8 : 2, f: delivery ? (now - delivery.start) / 1250 : 1 },
    t,
  );
  for (const k of [0, 1, 2, 3, 5]) {
    const m = flights.find((f) => f.k === k);
    beam(k, m || { fly: [], i: 2 }, t);
  }
  for (const m of flights) {
    m.f = clamp((now - m.start) / 1250);
    if (m.peer) {
      const a = loc(m.from, 1),
        b = loc(m.to, 1);
      letter(
        a[0] * (1 - m.f) + b[0] * m.f,
        a[1] * (1 - m.f) + b[1] * m.f - 30 * sin(m.f * PI),
        roles[m.from].shade,
      );
    } else send(m.k, m, t);
  }
}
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
  if (id < 4 && cats.naturalWidth) {
    const [u, v] = sprites[id];
    g(24, 0, id === 3 ? -1 : 1, 1);
    c.drawImage(cats, u + 24, v, 52, 52, -24, 0, 48, 48);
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
  delivered = events.some((e) => e.kind === 'brief');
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
    quiet: 'No recent update',
    stopped: 'Run interrupted',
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
      replied: 'Accepted by Twilio',
      attempted: 'Delivery pending or unknown',
      'send unconfirmed': 'Send unconfirmed',
      cancelled: 'Cancelled',
      'daily limit': 'Daily limit reached',
      'review failed': 'Review failed',
    }[r.outcome];
    if (outcome) $('#info').textContent = runDate(r.start) + ' · ' + outcome;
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
      const question = r.events[0].text;
      const title = question.slice(0, 38) + (question.length > 38 ? '…' : '');
      options.push(
        new Option(
          (r.status === 'active' ? 'Live · ' : '') +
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
  const next = runs.find((r) => r.id === selected) || runs[0] || null;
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
  if (
    event.origin !== location.origin ||
    event.source !== parent ||
    event.data?.type !== 'office'
  )
    return;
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
theme.addEventListener('change', () => {
  prepare();
  paint();
});
reduced.addEventListener('change', paint);
officeArt.onload = cats.onload = () => {
  prepare();
  if (bg) {
    log.replaceChildren();
    render();
  }
};
officeArt.src = './room.png';
cats.src = './cats.png';
