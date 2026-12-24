#!/usr/bin/env node
// Desenha a xilogravura do Mapinguari (arte própria do projeto) e grava app/src/mapinguari.svg.
// Duas cores: a tinta é `currentColor`; o papel (os talhos) é a variável CSS --papel. Sorteio com semente fixa.
//
//   node tools/site/xilo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let seed = 7;
const rand = (a, b) => { seed = (seed * 48271) % 2147483647; return a + (b - a) * (seed / 2147483647); };
const f = (n) => Math.round(n * 10) / 10;

// Curva fechada suave (Catmull-Rom) pelos pontos, devolvida como lista densa de pontos.
function smooth(points, step = 6) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [points[(i + n - 1) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]];
    const length = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    for (let k = 0; k < length / step; k++) {
      const t = k / (length / step);
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t
        + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)));
    }
  }
  return out;
}

// Contorno peludo: tufos para fora, caindo um pouco.
function shaggy(line, size) {
  const out = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[i], b = line[(i + 1) % line.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const normal = [(b[1] - a[1]) / d, -(b[0] - a[0]) / d];
    const tuft = rand(size * 0.4, size);
    out.push(a, [(a[0] + b[0]) / 2 + normal[0] * tuft, (a[1] + b[1]) / 2 + normal[1] * tuft + tuft * 0.55]);
  }
  return out;
}

const poly = (pts) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + 'Z';
const inside = (p, shape) => {
  let hit = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [a, b] = [shape[i], shape[j]];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};
// Um talho de goiva: fino na entrada, largo no meio, fino na saída.
function gouge(x, y, angle, length, width) {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const [mx, my] = [x + (dx * length) / 2, y + (dy * length) / 2];
  return `M${f(x)} ${f(y)}Q${f(mx - dy * width)} ${f(my + dx * width)} ${f(x + dx * length)} ${f(y + dy * length)}`
    + `Q${f(mx - dy * width * 0.15)} ${f(my + dx * width * 0.15)} ${f(x)} ${f(y)}Z`;
}

// Corpo: corcunda de preguiça gigante, cabeça sem pescoço, braços compridos.
const body = smooth([
  [196, 52], [240, 62], [266, 92], [276, 130], [310, 154], [340, 204], [354, 262], [356, 318], [368, 356], [346, 374],
  [318, 356], [306, 304], [296, 268], [290, 318], [296, 372], [284, 398], [236, 398], [232, 366], [212, 348], [188, 350],
  [172, 372], [166, 402], [118, 402], [112, 388], [116, 352], [110, 312], [104, 268], [90, 310], [82, 354], [62, 378],
  [40, 360], [48, 312], [52, 250], [70, 192], [100, 148], [126, 122], [130, 88], [156, 62],
]);
const fur = shaggy(body, 9);

const eye = { x: 210, y: 116, w: 40, h: 25 };
const mouth = 'M136 236Q200 214 266 232Q258 306 201 314Q146 308 136 236Z';
const mouthArea = [[130, 230], [200, 208], [272, 226], [262, 312], [201, 322], [140, 312]];

// Talhos do pelo: seguem a queda do corpo; a luz vem da lua, à direita e de cima.
const cuts = [];
for (let y = 66; y < 396; y += 13) {
  for (let x = 44; x < 370; x += 12) {
    const p = [x + rand(-5, 5), y + rand(-5, 5)];
    if (!inside(p, body) || !inside([p[0], p[1] + 14], body)) continue;
    if (((p[0] - eye.x) / (eye.w + 22)) ** 2 + ((p[1] - eye.y) / (eye.h + 22)) ** 2 < 1 || inside(p, mouthArea)) continue;
    const light = Math.max(0, Math.min(1, (p[0] - 90) / 300 + (220 - p[1]) / 520));
    if (rand(0, 1) > 0.25 + light * 0.75) continue;
    const angle = Math.PI / 2 - (p[0] - 200) / 330 + rand(-0.18, 0.18);
    cuts.push(gouge(p[0], p[1], angle, rand(9, 16) + light * 8, 2.2 + light * 2.6));
  }
}

// Garras curvas: três por mão e três por pé. Os pés apontam para a esquerda: para trás de quem olha para a direita.
const claw = (x, y, angle, length) => {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const tip = [x + dx * length, y + dy * length];
  return `M${f(x - dy * 6)} ${f(y + dx * 6)}Q${f(x + dx * length * 0.7 - dy * 10)} ${f(y + dy * length * 0.7 + dx * 10)} ${f(tip[0])} ${f(tip[1])}`
    + `Q${f(x + dx * length * 0.5 + dy * 1)} ${f(y + dy * length * 0.5 - dx * 1)} ${f(x + dy * 6)} ${f(y - dx * 6)}Z`;
};
const claws = [
  claw(46, 362, 2.05, 34), claw(60, 372, 1.75, 38), claw(74, 366, 1.45, 34),
  claw(336, 368, 1.75, 34), claw(350, 366, 1.45, 38), claw(362, 352, 1.15, 34),
  claw(122, 388, 3.35, 36), claw(122, 398, 3.15, 40), claw(130, 404, 2.9, 34),
  claw(240, 386, 3.35, 36), claw(240, 396, 3.15, 40), claw(248, 402, 2.9, 34),
];

const teeth = [];
for (let i = 0; i < 9; i++) {
  const t = (i + 0.5) / 9;
  const x = 141 + t * 120, top = 237 - Math.sin(t * Math.PI) * 11;
  teeth.push(`M${f(x - 7)} ${f(top - 1)}L${f(x + 7)} ${f(top - 1)}L${f(x + rand(-2, 2))} ${f(top + rand(17, 27) * (0.6 + Math.sin(t * Math.PI) * 0.5))}Z`);
}
for (let i = 0; i < 7; i++) {
  const t = (i + 0.5) / 7;
  const x = 156 + t * 90, bottom = 282 + Math.sin(t * Math.PI) * 27;
  teeth.push(`M${f(x - 7)} ${f(bottom)}L${f(x + 7)} ${f(bottom)}L${f(x + rand(-2, 2))} ${f(bottom - rand(14, 22))}Z`);
}

// Lua talhada atrás da cabeça e chão riscado.
const rays = [];
for (let i = 0; i < 44; i++) {
  const a = (i / 44) * Math.PI * 2 + rand(-0.03, 0.03);
  const r = 82 + rand(-3, 5);
  rays.push(gouge(300 + Math.cos(a) * r, 92 + Math.sin(a) * r, a, rand(10, 26), 4));
}
const ground = [];
for (let i = 0; i < 46; i++) {
  const x = rand(10, 370), y = rand(412, 438);
  ground.push(gouge(x, y, rand(-0.04, 0.04), rand(16, 52), rand(1.6, 3.4)));
}
const brow = [0, 1, 2].map((k) => {
  const r = eye.w + 9 + k * 9;
  return `M${f(eye.x - r)} ${f(eye.y - 4 - k)}Q${eye.x} ${f(eye.y - eye.h - 16 - k * 10)} ${f(eye.x + r)} ${f(eye.y - 4 - k)}`;
});

const paper = 'var(--papel,#fff)';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 446" fill="currentColor">
<circle cx="300" cy="92" r="72"/>
<circle cx="300" cy="92" r="62" fill="${paper}"/>
<path class="sol" d="${rays.join('')}"/>
<path d="${ground.join('')}"/>
<path d="${poly(fur)}" stroke="${paper}" stroke-width="7" paint-order="stroke" stroke-linejoin="round"/>
<path d="${cuts.join('')}" fill="${paper}"/>
<g fill="none" stroke="${paper}" stroke-width="4" stroke-linecap="round">${brow.map((d) => `<path d="${d}"/>`).join('')}</g>
<g class="palpebra"><path d="M${eye.x - eye.w} ${eye.y}Q${eye.x} ${eye.y - eye.h * 1.55} ${eye.x + eye.w} ${eye.y}Q${eye.x} ${eye.y + eye.h * 1.35} ${eye.x - eye.w} ${eye.y}Z" fill="${paper}"/>
<g class="olho"><circle cx="${eye.x + 7}" cy="${eye.y}" r="15"/><circle cx="${eye.x + 12}" cy="${eye.y - 5}" r="4.5" fill="${paper}"/></g></g>
<g class="boca"><path d="${mouth}" stroke="${paper}" stroke-width="9" paint-order="stroke"/>
<path d="${teeth.join('')}" fill="${paper}"/></g>
<path d="${claws.join('')}" stroke="${paper}" stroke-width="5" paint-order="stroke" stroke-linejoin="round"/>
</svg>
`;
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../app/src/mapinguari.svg');
fs.writeFileSync(out, svg.replace(/\n/g, ''));
console.log(`${out}: ${svg.length} bytes, ${cuts.length} talhos`);
