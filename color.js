export const REFERENCE_HEX = '#537F34';
export const DELTA_FACTOR = 2.5;
export const PASS_SCORE = 84;
export const PAPER_REFLECTANCE = 0.85; // 흰 A4 용지가 반사하는 빛의 비율

export const hexToRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

export const rgbToHex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();

const toLinear = v => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const fromLinear = l => Math.round(255 * Math.min(1, l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055));

export function rgbToLab(rgb) {
  const [r, g, b] = rgb.map(toLinear);
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = t => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

const rad = deg => (deg * Math.PI) / 180;
const hue = (a, b) => (a === 0 && b === 0 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360);
const pow7 = c => Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7));

export function deltaE2000([L1, a1, b1], [L2, a2, b2]) {
  const g = 0.5 * (1 - pow7((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2));
  const x1 = a1 * (1 + g);
  const x2 = a2 * (1 + g);
  const c1 = Math.hypot(x1, b1);
  const c2 = Math.hypot(x2, b2);
  const h1 = hue(x1, b1);
  const h2 = hue(x2, b2);

  let dh = 0;
  let hm = h1 + h2;
  if (c1 * c2 !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
    if (Math.abs(h1 - h2) <= 180) hm = (h1 + h2) / 2;
    else hm = (h1 + h2 < 360 ? h1 + h2 + 360 : h1 + h2 - 360) / 2;
  }
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin(rad(dh / 2));
  const lm = (L1 + L2) / 2;
  const cm = (c1 + c2) / 2;
  const t = 1 - 0.17 * Math.cos(rad(hm - 30)) + 0.24 * Math.cos(rad(2 * hm))
    + 0.32 * Math.cos(rad(3 * hm + 6)) - 0.2 * Math.cos(rad(4 * hm - 63));
  const sl = 1 + (0.015 * (lm - 50) ** 2) / Math.sqrt(20 + (lm - 50) ** 2);
  const sc = 1 + 0.045 * cm;
  const sh = 1 + 0.015 * cm * t;
  const rt = -2 * pow7(cm) * Math.sin(rad(60 * Math.exp(-(((hm - 275) / 25) ** 2))));
  const dl = (L2 - L1) / sl;
  const dc = (c2 - c1) / sc;
  const dhh = dH / sh;
  return Math.sqrt(dl * dl + dc * dc + dhh * dhh + rt * dc * dhh);
}

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
}

export function medianOfColors(colors) {
  if (!colors.length) return null;
  return [0, 1, 2].map(i => median(colors.map(c => c[i])));
}

export function medianColor(rgba) {
  const pixels = [];
  for (let i = 0; i + 3 < rgba.length; i += 4) pixels.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
  return medianOfColors(pixels);
}

// 흰 종이로 쓸 수 없는 이유: 'none'(흰 종이가 아님), 'bright'(하얗게 날아감), 없으면 null
export function paperProblem(white) {
  const max = Math.max(...white);
  const min = Math.min(...white);
  if (min >= 253) return 'bright';
  return max < 80 || min / max < 0.75 ? 'none' : null;
}

// 옷이 흰 종이에 비해 반사하는 빛의 비율로 바꾼다. 밝기와 조명 색이 함께 상쇄된다.
export function correctByPaper(cloth, white) {
  if (paperProblem(white)) return null;
  return cloth.map((v, i) => fromLinear((toLinear(v) / toLinear(white[i])) * PAPER_REFLECTANCE));
}

export function matchScore(rgb) {
  const delta = deltaE2000(rgbToLab(hexToRgb(REFERENCE_HEX)), rgbToLab(rgb));
  return Math.round(Math.min(100, Math.max(0, 100 - DELTA_FACTOR * delta)));
}

export const isPass = score => score >= PASS_SCORE;
