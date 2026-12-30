'use strict';
// Draw in whole logical pixels. Only the small moving layers are repainted each frame.
window.createPurrseStudio = function (canvas, roles, invalidate) {
  const { width: W, height: H } = canvas,
    ctx = canvas.getContext('2d');
  const { round, floor, sin, cos, PI, abs } = Math;
  let c = ctx;
  const ink = '#382937',
    shadow = '#512e3d4a',
    paper = '#fff6d9';
  const pix = (x, y, color, w = 1, h = 1) => {
    c.fillStyle = color;
    c.fillRect(round(x), round(y), w, h);
  };
  function box(x, y, w, h, color, edge = ink) {
    pix(x, y, edge, w, h);
    pix(x + 1, y + 1, color, w - 2, h - 2);
  }
  function dot(x, y, w, h, col) {
    for (let j = -h; j <= h; j++) {
      let r = round(w * Math.sqrt(1 - (j * j) / (h + 0.3) ** 2));
      pix(x - r, y + j, col, 2 * r + 1);
    }
  }
  function local(x, y, flip = 1) {
    c.save();
    c.translate(round(x), round(y));
    c.scale(flip, 1);
  }
  function end() {
    c.restore();
  }
  function line(x, y, u, v, col, w = 1) {
    let n = Math.max(abs(u - x), abs(v - y), 1);
    for (let i = 0; i <= n; i++)
      pix(x + ((u - x) * i) / n, y + ((v - y) * i) / n, col, w, w);
  }
  // Vertical slices give the desktops, mats and cabinets the same 2:1 projection.
  function tile(x, y, a, b, h, top, left, right, edge = ink) {
    for (let i = -a; i <= b; i++) {
      let start = y + floor(abs(i) / 2),
        finish = y + floor((a + b - abs(i + a - b)) / 2);
      pix(x + i, start, edge, 1, finish - start + h + 1);
      if (i === -a || i === b) continue;
      if (h > 1)
        pix(
          x + i,
          finish + 1,
          i < b - a ? left : i === b - a ? edge : right,
          1,
          h - 1,
        );
      pix(x + i, start + 1, top, 1, Math.max(0, finish - start - 1));
    }
  }
  const art = {};
  let dirty = true;
  for (const key of ['soda', 'plant', 'coffee', 'books', 'kaya', 'sofa']) {
    const pic = (art[key] = new Image());
    pic.onload = () => {
      dirty = true;
      invalidate();
    };
    pic.src = './art/' + key + '.png';
  }
  function prop(k, x, y, flip = 1, dy = 0) {
    const a = art[k];
    if (!a.naturalWidth) return;
    local(x, y, flip);
    c.drawImage(a, -a.naturalWidth / 2, -a.naturalHeight + dy);
    end();
  }
  function skyline() {
    // Layered skyline outside the wraparound windows.
    for (let i = 0; i < 166; i++)
      pix(
        0,
        i,
        ['#73ddfa', '#89e5fa', '#a4edff', '#baf2fb', '#d4f6ff'][
          Math.min(4, floor(i / 16))
        ],
        W,
      );
    for (let [x, y, k] of [
      [14, 38, 2],
      [70, 49, 1],
      [132, 14, 1],
      [370, 35, 2],
      [424, 10, 1],
    ]) {
      for (let [a, b, r] of [
        [-20, 0, 5],
        [-14, -2, 6],
        [-6, -5, 8],
        [2, -6, 10],
        [11, -3, 6],
        [18, 0, 4],
      ]) {
        dot(x + a * k, y + b * k, r * k, round(0.67 * k * r), '#f5ffff');
      }
      pix(x - 27 * k, y, '#e3faff', 54 * k, k * 3);
      pix(x + 29 * k, y + 1, '#fcffff', 5 * k, k);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let x = -4, j = 0; x < W; j++) {
        let w = 8 + ((j * 37 + pass * 11) % 16),
          y = 54 + pass * 20 + round(11 * cos(j * 3.62) + 5 * sin(j * 7));
        const col = pass ? '#6eb6cd' : '#94d7e7';
        pix(x, y, col, w, 125);
        pix(x + 3, y - 4, col, w - 6, 5);
        if (j % 5 === 1) pix(x + 4, y - 13, col, 1, 12);
        if (pass)
          for (let z = y + 4; z < 140; z += 5)
            for (let k = 2; k < w - 2; k += 4) pix(x + k, z, '#9fd6e3', 2, 3);
        x += w + 2;
      }
    }
  }
  function wall(side) {
    // x runs outward from the far corner. All glass, wood rails and moldings slope with the wall.
    local(216, 12, side);
    for (let x = 0; x <= 216; x++) {
      const y = floor(x / 2),
        lit = side === -1;
      let column = x % 64 < 7,
        edge = x % 64;
      const stripe = (a, h, f) => pix(x, y + a, f, 1, h);
      stripe(0, 95, '#514349');
      stripe(1, 7, lit ? '#fffced' : '#eee9d6');
      stripe(8, 1, '#ad9e89');
      stripe(9, 80, lit ? '#e8ddbe' : '#cbbda7');
      stripe(10, 3, '#51404d35');
      stripe(72, 15, lit ? '#d5c4a7' : '#b29d88');
      stripe(79, 9, '#947666');
      stripe(79, 2, '#fee1b1');
      stripe(83, 1, '#684e4a');
      stripe(88, 5, '#775549');
      stripe(88, 1, '#523840');
      stripe(90, 1, '#bc8a67');
      if (!column) {
        let pane = (x - 7) % 64;
        stripe(16, 55, '#81786f');
        stripe(18, 50, '#414452');
        if (pane > 1 && pane < 55 && pane !== 28 && pane !== 29) {
          stripe(20, 45, lit ? '#78cada' : '#8ad8e7');
          stripe(20, 3, '#65b6ca');
          const buildings = round(
            7 + 4 * sin(floor(x / 9) * 5.4) + 2 * cos(floor(x / 5)),
          );
          stripe(65 - buildings, buildings, '#6197ac');
          for (let z = 0; z < buildings - 3; z += 4)
            if (x % 5 < 2) stripe(62 - z, 2, '#afdbe0');
          for (let j = 0; j < 45; j++) {
            let g = (j + x * 1.4) % 47;
            if (g < 3 || g > 33) c.fillStyle = '#e9ffff50';
            else continue;
            c.fillRect(x, y + 20 + j, 1, 1);
          }
          stripe(21, 1, '#ddfafd');
          if (pane === 27 || pane === 54) stripe(20, 45, '#fffbe2');
        }
        stripe(65, 2, '#4f5963');
        stripe(67, 3, '#fffbdf');
        stripe(70, 1, '#e2caa2');
        stripe(72, 3, '#7b615249');
      } else {
        stripe(
          8,
          85,
          edge === 0
            ? '#998777'
            : edge < 3
              ? '#c9bca1'
              : edge === 3
                ? '#fff9de'
                : '#eee1c8',
        );
      }
    }
    end();
  }
  function chart() {
    // Planning board and pinned release notes.
    for (let x = 0; x < 69; x++) {
      const y = 38 + floor(x / 2);
      pix(222 + x, y + 3, '#3e344268', 1, 42);
      pix(222 + x, y, ink, 1, 42);
      if (x < 2 || x > 66) continue;
      pix(222 + x, y + 1, '#b5a79e', 1, 40);
      pix(222 + x, y + 3, '#fffcf1', 1, 35);
      if (x < 46 && x % 7 === 0) pix(222 + x, y + 10, '#d9e1dd', 1, 24);
      if (x > 4 && x < 45)
        for (let k = 0; k < 4; k++) pix(222 + x, y + 13 + 7 * k, '#d6ddd9');
      if (x > 4 && x < 31) pix(222 + x, y + 6, '#716578', 1, 2);
      if (x > 49 && x < 63)
        for (let k = 0; k < 3; k++)
          pix(
            222 + x,
            y + 6 + 10 * k,
            ['#ffbd69', '#bde38c', '#ff9284'][k],
            1,
            8,
          );
    }
    let prev = [228, 68];
    for (let xy of [
      [236, 68],
      [243, 65],
      [248, 70],
      [255, 68],
      [265, 63],
    ]) {
      line(...prev, ...xy, '#f05255', 2);
      prev = xy;
    }
    line(261, 63, 265, 62, '#f05255', 2);
    pix(265, 62, '#f05255', 2, 6);
  }
  function carpet() {
    // Honey floor tiles with a light stone lobby, small cast shadows and sun patches.
    for (let y = 93; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = y - 96 + (x - 216) / 2,
          v = y - 96 - (x - 216) / 2;
        if (u < 0 || v < 0) continue;
        const q = floor(u / 14),
          r = floor(v / 14),
          k = (q * 13 + r * 7) % 5;
        const stone = u > 328 || v > 328 || (u > 202 && v > 202);
        let fill = stone
          ? ['#ded2bf', '#f1e4cb'][(q + r) % 2]
          : ['#ba7e56', '#c6885c', '#bf8257', '#c2885b', '#c68759'][k];
        if ((u % 14 < 0.9 || v % 14 < 0.9) && !stone) fill = '#b97952';
        if (u % 14 < 4 && v % 14 < 4 && !stone) fill = '#cd9162';
        pix(x, y, fill);
        if (u < 12 || v < 12) pix(x, y, '#58344050');
        if (v > 15 && v < 126 && u > 15 && u < 260 && v % 34 < 24)
          pix(x, y, '#ffe29222');
      }
  }
  function rug(x, y, rx, ry) {
    dot(x, y + 2, rx + 1, ry, shadow);
    dot(x, y, rx, ry, '#924c3e');
    dot(x, y, rx - 1, ry - 1, '#ffe5a8');
    dot(x, y, rx - 3, ry - 2, '#dfa261');
    dot(x, y, rx - 5, ry - 3, '#ffda8b');
  }
  const room = document.createElement('canvas');
  room.width = W;
  room.height = H;
  function background() {
    c = room.getContext('2d');
    c.imageSmoothingEnabled = false;
    skyline();
    carpet();
    wall(1);
    wall(-1);
    chart();
    prop('plant', 209, 132);
    prop('soda', 23, 210, -1, 4);
    prop('books', 67, 174, -1, 6);
    prop('books', 363, 182, 1, 8);
    prop('plant', 149, 148, 1, 3);
    prop('plant', 397, 205, -1, 2);
    rug(216, 176, 37, 18);
    rug(24, 314, 54, 26);
    prop('sofa', 27, 319, 1, 4);
    prop('plant', 62, 345);
    prop('coffee', 407, 315, 1, 5);
    prop('plant', 375, 344, -1, 2);
    dirty = false;
    c = ctx;
  }

  // Characters have separate face, hair, sleeves, hands and legs so typing
  // never moves the keyboard or stretches a face.
  const looks = [
    [
      '#28304b',
      '#47496c',
      '#736a8e',
      '#ffd6a0',
      '#d98e68',
      '#4189e7',
      '#143e89',
    ],
    [
      '#7b3236',
      '#c65336',
      '#ff9560',
      '#ffe0aa',
      '#ee9b6a',
      '#fa6360',
      '#a03244',
    ],
    [
      '#3c2934',
      '#633b3c',
      '#92533f',
      '#ca794e',
      '#9d4938',
      '#39baa5',
      '#18665c',
    ],
    [
      '#493042',
      '#895044',
      '#bb7455',
      '#ffcb8b',
      '#db8455',
      '#f5ac35',
      '#af5431',
    ],
    null,
    null,
    [
      '#552e36',
      '#943949',
      '#db7060',
      '#f8b785',
      '#c57b54',
      '#8e78ce',
      '#4e428d',
    ],
    [
      '#252a3e',
      '#344365',
      '#506f99',
      '#ffe6b3',
      '#e09867',
      '#ed688e',
      '#ae3c65',
    ],
    [
      '#985a38',
      '#e29945',
      '#ffd470',
      '#e29d67',
      '#b96042',
      '#5abce7',
      '#256788',
    ],
  ];
  function head(i, t, typing) {
    const [dark, hair, shine, skin, tan, shirt] = looks[i];
    const hood = i === 0 || i === 6,
      bun = i === 1 || i === 3,
      long = i === 7;
    const blink = t > 0 && (t + 0.37 * i) % 3.7 < 0.145;
    const glance = !typing && sin(t * 0.92 + i) > 0.45;
    // Silhouette, oversized bangs and rim light.
    if (bun) {
      dot(-8, -9, 6, 5, ink);
      dot(-8, -9, 5, 4, hair);
      pix(-11, -12, shine, 4);
      pix(-10, -6, shirt, 4, 2);
      if (i === 1) {
        dot(-12, -1, 4, 7, ink);
        dot(-12, -1, 3, 6, hair);
        pix(-14, -3, shine, 1, 4);
      }
    }
    if (long) {
      box(-10, -2, 18, 16, dark);
      pix(-9, -2, hair, 6, 13);
      pix(-8, 2, shine, 1, 8);
    }
    dot(0, 0, 10, 10, ink);
    dot(0, -1, 9, 9, dark);
    dot(0, -3, 9, 6, hair);
    if (i === 2)
      for (let a = 0; a < 5; a++) {
        dot(-8 + 4 * a, -7 - (a % 2) * 2, 3, 3, ink);
        dot(-8 + 4 * a, -7 - (a % 2) * 2, 2, 2, hair);
      }
    if (i === 6 || i === 0) {
      line(-5, -6, -3, -12, ink, 2);
      line(-3, -11, 1, -8, hair, 2);
    }
    pix(-6, -7, shine, 5, 2);
    pix(-3, -8, shine, 5);
    pix(3, -7, shine, 2);
    pix(-8, -5, shine, 2);
    pix(-7, -3, shine);
    // Jaw, ear, fringe.
    const lean = glance ? -2 : 0;
    local(lean, 0);
    pix(-4, -2, ink, 14, 10);
    pix(-2, -3, ink, 12, 11);
    pix(-2, 7, ink, 10, 2);
    pix(-3, -2, tan, 12, 9);
    pix(-2, 6, tan, 9, 2);
    pix(-2, -2, skin, 11, 7);
    pix(0, 4, skin, 8, 3);
    box(-6, 1, 4, 5, skin, dark);
    pix(-4, 2, tan, 2, 2);
    for (let k = -4; k < 9; k++) {
      const fringe = long
        ? 2
        : i === 2
          ? (k + 6) % 3
          : i === 3
            ? 1 + floor((9 - k) / 4)
            : 1 + ((k + 5) % 5);
      pix(k, -5, dark, 1, fringe + 1);
      pix(k, -6, hair, 1, fringe);
    }
    if (i === 0 || i === 3) {
      pix(-5, 0, ink, 15);
      box(-2, 0, 6, 6, '#fff7cb');
      box(5, 0, 5, 6, '#fff7cb');
      pix(-1, 1, '#b0def2', 3);
      pix(6, 1, '#b0def2', 2);
    } else {
      pix(0, 4, tan, 3);
      pix(8, 4, tan);
    }
    for (let x of [1, 7]) {
      pix(x, 1, ink, 2, blink ? 1 : 4);
      if (!blink) pix(x, 1, '#fffced');
    }
    pix(4, 6, '#98433f', 2);
    if (!typing && i % 2) pix(5, 5, '#98433f', 2);
    end();
    if (hood) {
      pix(-9, -5, ink, 2, 8);
      line(-9, -5, -5, -10, ink, 2);
      pix(-5, -10, ink, 6, 2);
      box(-10, -1, 6, 8, '#6a718b');
      pix(-9, 0, shirt, 3, 5);
      pix(-8, 0, paper, 2, 2);
    }
    if (i === 7 || i === 1) {
      pix(-7, -4, ink, 6, 4);
      pix(-6, -3, '#ffdb4c', 4, 2);
      pix(-5, -4, '#fff0ac', 2);
    }
    if (i === 8) {
      dot(-1, -7, 10, 5, ink);
      dot(-1, -7, 9, 4, shirt);
      pix(-8, -6, ink, 20, 3);
      pix(-7, -5, '#347caa', 18);
      pix(2, -10, paper, 3, 3);
    }
  }
  function chair() {
    for (let m of [-1, 1]) {
      line(-24, -10, -24 + 10 * m, -6, ink, 2);
      line(-24, -11, -24 + 10 * m, -7, '#72707d');
      box(-26 + m * 10, -7, 5, 4, '#48444c');
      pix(-25 + m * 10, -6, '#a8aeb6');
    }
    box(-26, -23, 5, 15, '#58525a');
    tile(-21, -27, 14, 12, 4, '#636376', '#373644', '#504657');
    box(-38, -44, 10, 23, '#444354');
    box(-37, -45, 8, 18, '#595769');
    pix(-36, -44, '#9894a1', 5, 2);
    pix(-36, -41, '#7f7c84', 2, 10);
  }
  function seated(i, t, on) {
    const [, , , , , shirt, shade] = looks[i];
    for (let j = 0; j < 2; j++) {
      let x = -20 + 7 * j;
      line(x, -23, x + 4, -10, ink, 5);
      line(x + 1, -22, x + 5, -11, '#484c6a', 3);
      box(x + 3, -9, 9, 5, '#3f3843');
      pix(x + 4, -9, '#c8b8a3', 5);
    }
    const lean = on ? 1 : 0;
    box(-30, -40, 16, 18, shade);
    pix(-29, -39, shirt, 12, 13);
    pix(-28, -34, paper, 2, 6);
    pix(-21, -34, paper, 6, 3);
    pix(-20, -31, shade, 3, 6);
    pix(-18, -32, paper, 3, 3);
    local(
      -26 + lean,
      -48 + round(on ? sin(t * 10 + i) * 0.75 : sin(t * 2 + i) * 0.55),
    );
    head(i, t, on);
    end();
  }
  function hands(i, t, on) {
    const [, , , skin, tan, shirt, shade] = looks[i];
    for (let j = 1; j >= 0; j--) {
      const lift = on ? round((1 + sin(t * 21 + i + j * PI)) * 1.8) : 0;
      const x = (j ? -6 : -11) + (on ? round(cos(t * 11 + i + j)) : -3),
        y = (j ? -29 : -23) - lift;
      const a = j ? -14 : -25,
        b = j ? -28 : -26;
      line(a, b, a + 4, b + 5, ink, 7);
      line(a + 4, b + 5, x, y, ink, 6);
      line(a + 1, b + 1, a + 5, b + 6, shirt, 5);
      line(a + 5, b + 6, x + 1, y + 1, shade, 4);
      line(a + 5, b + 6, x, y + 1, shirt, 3);
      box(x, y, 6, 6, tan);
      pix(x + 1, y + 1, skin, 4, 3);
      pix(x + 1, y + 1, paper, 3);
      if (lift === 0 && on) pix(x + 6, y + 3, '#fff98e', 3, 2);
    }
  }
  function monitor(i, t, on, empty) {
    const tone = roles[i];
    tile(14, -32, 7, 9, 2, '#656676', '#454154', '#343440');
    box(13, -42, 5, 14, '#4b4b5d');
    const pulse = on && floor(t * 3) % 2 === 0;
    if (on) {
      dot(11, -37, 25, 15, '#84f7ff21');
      dot(10, -31, 20, 8, '#c0fcff29');
    }
    for (let x = 0; x < 26; x++) {
      let y = -57 + floor(x / 2);
      pix(3 + x, y, ink, 1, 23);
      if (x < 1 || x > 24) continue;
      pix(3 + x, y + 1, x < 22 ? '#63616e' : '#434152', 1, 21);
      pix(3 + x, y + 1, '#a0a0a9');
      if (x > 1 && x < 21) {
        pix(3 + x, y + 3, ink, 1, 16);
        pix(
          3 + x,
          y + 4,
          on ? '#163558' : empty ? '#434155' : '#627489',
          1,
          14,
        );
        if (on) {
          pix(3 + x, y + 4, tone.paint, 1, 2);
          if ((i === 2 || i === 3) && x > 3 && x < 20) {
            // Operations and the Chief track a changing bar chart.
            let bar = floor((x - 4) / 4);
            const h = 3 + bar * 2 + round(1.5 * sin(t * 4 + bar));
            if (x % 4 !== 3)
              pix(3 + x, y + 17 - h, bar % 2 ? tone.paint : '#a5fbe5', 1, h);
          } else if ((i === 7 || i === 1) && x > 3 && x < 11) {
            // A tiny layout preview beside the current edit.
            pix(3 + x, y + 7, paper, 1, 9);
            pix(3 + x, y + 8, tone.paint, 1, pulse ? 4 : 3);
            if (x > 4 && x < 10) pix(3 + x, y + 14, '#67508a');
          } else
            for (let row = 0; row < 4; row++) {
              let len = 4 + ((row * 5 + i + floor(t * 6)) % 12);
              const left = i === 1 || i === 7 ? 12 : i === 8 ? 7 : 3;
              if (i === 8 && x >= 4 && x <= 5)
                pix(
                  3 + x,
                  y + 7 + row * 3,
                  row <= floor(t * 4) % 5 ? '#80ff9e' : '#4c6b98',
                  1,
                  2,
                );
              if (x > left && x <= left + len)
                pix(
                  3 + x,
                  y + 7 + row * 3,
                  [paper, '#7df9cd', '#93d5ff', tone.paint][row],
                );
              if (x === left + 1 + len && row === 3 && pulse)
                pix(3 + x, y + 16, '#fffeb6', 1, 2);
            }
        } else if ((x > 13 && x < 16) || x === 12)
          pix(3 + x, y + 4, empty ? '#4d4b60' : '#74889e', 1, 14);
      }
    }
    pix(21, -28, on ? '#7cff8e' : '#ed967a', 2, 1);
    if (on) {
      pix(0, -50, '#fdf398', 1, 4);
      pix(-1, -49, paper, 3);
      pix(27, -51, tone.paint, 2, 3);
    }
  }
  function workstation(i, t, occupied, on) {
    const [x, y, flip] = roles[i].seat;
    local(x, y, flip);
    dot(0, -4, 42, 11, shadow);
    local(3, 5);
    chair();
    end();
    // Desk with a keyboard, drawer stack, colored desk mat and monitor.
    tile(1, -39, 16, 6, 23, '#93604e', '#7b4b3d', '#654039');
    tile(10, -34, 7, 29, 21, '#c28b63', '#995a42', '#6d4340');
    // The drawer face follows the underside of the worktop.
    for (let k = 0; k <= 23; k++) {
      const top = -17 - floor(k / 2);
      pix(18 + k, top, k === 0 || k === 23 ? ink : '#bb815a', 1, 28);
      pix(18 + k, top + 27, ink);
    }
    line(19, -15, 19, 9, '#eeb481');
    line(40, -23, 40, -2, '#db9668');
    line(21, 5, 37, -3, '#64413c');
    for (let j = 0; j < 2; j++) {
      line(18, -4 + j * 9, 40, -15 + j * 9, ink);
      line(19, -5 + j * 9, 39, -15 + j * 9, '#bf8a65');
      line(27, -13 + j * 9, 32, -15 + j * 9, ink, 2);
    }
    tile(2, -44, 19, 40, 4, '#fcd3a3', '#e6aa7d', '#d29466');
    tile(5, -40, 18, 27, 0, '#65946a', '', '', '#427555');
    tile(0, -33, 12, 10, 1, '#ddd2bc', '#827570', '#72655f');
    for (let n = 0; n < 3; n++)
      for (let a = 0; a < 6; a++)
        pix(-2 * a + 2 * n, -31 + n + a, '#4a4352', 2, 1);
    local(2, 0);
    monitor(i, t, on, !occupied);
    end();
    if (i !== 7) {
      box(36, -24, 4, 5, '#c6875a');
      box(30, -26, 8, 9, roles[i].shade);
      pix(31, -24, roles[i].paint, 5, 6);
      pix(31, -25, paper, 6, 2);
      pix(32, -25, '#693836', 4);
      pix(32, -23, paper, 1, 3);
    }
    if (occupied) {
      // Layer the face and hands in front of the worktop, legs underneath it.
      local(3, 5);
      seated(i, t, on);
      end();
      hands(i, t, on);
    }
    end();
  }
  function walker(i, x, y, t, dir) {
    const [, , , skin, , shirt, shade] = looks[i];
    local(x, y, dir);
    dot(0, -1, 10, 3, shadow);
    for (let k of [-1, 1]) {
      let step = round(sin(t * 19) * 3 * k);
      box(k * 4 - 3, -12, 6, 10 + step, '#4d4963');
      box(k * 4 - 3, -5 + step, 8, 4, '#3d3547');
      box(k * 8 - 3, -22, 6, 9 - step, shirt);
      box(k * 8 - 2, -15 - step, 5, 5, skin);
    }
    box(-7, -24, 15, 14, shade);
    pix(-6, -22, shirt, 12, 10);
    pix(-2, -23, paper, 5, 3);
    local(0, -32 + round(abs(sin(t * 19)) * 2));
    head(i, t, false);
    end();
    end();
  }
  function letter(x, y, col) {
    local(x, y);
    box(-8, -6, 17, 12, paper);
    for (let s of [-1, 1]) line(7 * s, -5, 0, 0, '#8b4f3c');
    pix(-2, -1, ink, 5, 4);
    pix(-1, -1, col, 3, 3);
    end();
  }
  function avatar(id, context) {
    c = context;
    c.imageSmoothingEnabled = false;
    pix(0, 0, roles[id].paint, 48, 48);
    local(24, 24);
    c.scale(2, 2);
    if (looks[id]) {
      pix(-8, 7, looks[id][5], 16, 6);
      head(id, 1, true);
    } else if (id === 4) letter(0, 0, '#ee684c');
    else {
      pix(-7, -8, ink, 15, 17);
      pix(2, -5, paper, 2, 10);
      pix(-3, 4, paper, 6, 2);
      pix(-4, 1, paper, 2, 4);
    }
    end();
    c = ctx;
  }
  function render(t, states, travel, flights) {
    if (dirty) background();
    c = ctx;
    c.imageSmoothingEnabled = false;
    c.drawImage(room, 0, 0);
    prop('kaya', 216, 187 + round(sin(t * 2) * 0.55));
    for (let j = 0; j < 2; j++) {
      const x = 231 + j * 5,
        y = 157 - j * 7 - round(sin(t * 2 + j) * 2);
      pix(x, y, paper, 4);
      pix(x + 2, y + 1, paper);
      pix(x + 1, y + 2, paper);
      pix(x, y + 3, paper, 4);
    }
    for (const i of [0, 3, 1, 2, 7, 6, 8]) {
      const walk = travel[i],
        seated = i < 4 || walk === 1;
      workstation(i, t, seated, states[i] === 'active' && seated);
    }
    for (const i of [6, 7, 8]) {
      const p = travel[i];
      if (!p || p === 1) continue;
      const [x, y, flip] = roles[i].seat,
        endX = x - 24 * flip;
      let startX = i === 6 ? 12 : i === 8 ? 420 : 176;
      walker(i, startX + (endX - startX) * p, 389 - (389 - y + 5) * p, t, flip);
    }
    for (const m of flights) {
      const [x, y] = roles[m.from].route,
        [a, b] = roles[m.to].route;
      letter(
        x + (a - x) * m.p,
        y + (b - y) * m.p - sin(m.p * PI) * 26,
        roles[m.from].paint,
      );
    }
  }
  function tester(context, time, on) {
    c = context;
    c.clearRect(0, 0, 108, 90);
    const [x, y] = roles[8].seat;
    local(54 - x, 86 - y);
    workstation(8, time, true, on);
    end();
    c = ctx;
  }
  return { render, avatar, tester };
};
