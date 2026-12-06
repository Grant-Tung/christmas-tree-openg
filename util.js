'use strict';
/* Shared helpers: seeded RNG (mirrors the numpy generators statistically),
   small math + array helpers used by the composition and the forest. */

const TAU = Math.PI * 2;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class RNG {
  constructor(seed) { this.next = mulberry32(seed); this._spare = null; }
  random() { return this.next(); }
  uniform(a, b) { return a + (b - a) * this.next(); }
  integers(n) { return Math.floor(this.next() * n); }
  choice(n, p) {
    if (!p) return this.integers(n);
    let r = this.next();
    for (let i = 0; i < n; i++) { r -= p[i]; if (r <= 0) return i; }
    return n - 1;
  }
  normal(mean, sigma) {
    // Box-Muller, one spare cached.
    if (this._spare !== null) {
      const v = this._spare;
      this._spare = null;
      return mean + sigma * v;
    }
    let u = 0, v = 0;
    while (u === 0) u = this.next();
    v = this.next();
    const r = Math.sqrt(-2 * Math.log(u));
    const t = TAU * v;
    this._spare = r * Math.sin(t);
    return mean + sigma * r * Math.cos(t);
  }
  normalVec(mean, sigma) {
    if (Array.isArray(sigma)) return [this.normal(mean, sigma[0]), this.normal(mean, sigma[1])];
    return this.normal(mean, sigma);
  }
}

function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function linspace(a, b, n) {
  if (n <= 1) return [a];
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = a + (b - a) * (i / (n - 1));
  return out;
}
function arange(start, stop, step) {
  const out = [];
  for (let v = start; v < stop; v += step) out.push(v);
  return out;
}

window.CXUtil = { TAU, mulberry32, RNG, clamp, linspace, arange };
