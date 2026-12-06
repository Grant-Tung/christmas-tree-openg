(function () {
'use strict';
/* Port of animations/christmas_tree.py — a rotating fir drawn with printable
   ASCII glyphs, rendered as OpenGL points with a glyph atlas. The GLSL
   choreography is adapted verbatim from the original #version 330 source
   to GLSL ES 3.00 (WebGL2). */

const { TAU, RNG, clamp, linspace, arange } = window.CXUtil;

const BLACK = 0, FOREST = 1, MINIMAL = 2;
const GROUND = 0, NEEDLE = 1, METAL = 2, LIGHT = 3, STAR = 4, SNOW = 5,
  PARCEL = 6, TRUNK = 7, WIRE = 8, RIBBON = 9, BOW = 10, SEED = 11,
  EMBER = 12, GLINT = 13, TRAIL = 14;
const FINALE = 16.0;
const STILL = [0, 1, 0];
const ORIGIN = [0, 0, 0];
const GLYPHS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/\\|:;.,*+@#%&=-'^`<>~";
const CELL = 64;
const GOLD = [1.0, 0.72, 0.31];
const RUBY = [0.85, 0.16, 0.23];
const SILVER = [0.74, 0.86, 0.91];

function mul3(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scale3(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }

/* ---------------- Composition (static point clouds) ---------------- */

class Composition {
  constructor() {
    this.rng = new RNG(251225);
    this.motion_rng = new RNG(161225);
    this.points = [];
    this.halos = [];
    this.gift_count = 0;
    this.footprints = [];
  }

  add(position, color, size, alphabet, kind, phase, normal, cue, anchor) {
    const char = alphabet[this.rng.integers(alphabet.length)];
    if (phase === undefined) phase = this.rng.uniform(0, TAU);
    normal = normal || [0, 1, 0];
    cue = cue || STILL;
    anchor = anchor || ORIGIN;
    this.points.push([...position, ...color, size, GLYPHS.indexOf(char), kind, phase,
      ...normal, ...cue, ...anchor]);
  }

  halo(position, color, size, kind, phase, cue, anchor) {
    cue = cue || STILL;
    anchor = anchor || ORIGIN;
    this.halos.push([...position, ...color, size, 0, kind, phase, 0, 1, 0, ...cue, ...anchor]);
  }

  fir() {
    const rng = this.rng;
    for (const y of arange(0.06, 5.79, 0.045)) {
      for (let i = 0; i < 7; i++) {
        const a = i * TAU / 7;
        const radius = 0.1 * (1 - y / 6);
        this.add([radius * Math.cos(a), y, radius * Math.sin(a)],
          [0.32, 0.20, 0.11], 0.12, 'Il1|', TRUNK, undefined, undefined,
          [2 + y * 0.53, 0.32, 0]);
      }
    }
    for (let tier = 0; tier < 15; tier++) {
      const h = 1 - Math.pow(1 - tier / 14.8, 1.33);
      const y = 1.12 + h * 4.65;
      const count = Math.round(15 - 9 * h);
      for (let branch = 0; branch < count; branch++) {
        const angle = TAU * (branch + rng.uniform(-0.15, 0.15)) / count + tier * 2.4;
        const outward = [Math.cos(angle), 0, Math.sin(angle)];
        const side = [-outward[2], 0, outward[0]];
        const length = 1.94 * Math.pow(1 - h, 0.82) * rng.uniform(0.88, 1.10);
        const root = [0, y + rng.uniform(-0.09, 0.09), 0];
        const bend = rng.uniform(-0.12, 0.12);
        const tint = rng.uniform(0.79, 1.12);
        const pairs = Math.max(4, Math.round(length * 7.5));
        const spine = (t) => {
          const p = [
            root[0] + length * (outward[0] * t + side[0] * bend * t * t),
            root[1] + length * (outward[1] * t + side[1] * bend * t * t),
            root[2] + length * (outward[2] * t + side[2] * bend * t * t),
          ];
          p[1] += length * (0.30 * Math.pow(t, 4) - 0.44 * t + 0.10 * Math.sin(t * Math.PI));
          return p;
        };
        for (let k = 0; k < pairs; k++) {
          const t = (k + 0.7) / pairs;
          const base = spine(t);
          for (const sign of [-1, 1]) {
            let span = length * (0.09 + 0.23 * Math.sin(Math.PI * t)) * (1 - 0.65 * t);
            span *= rng.uniform(0.75, 1.18);
            const sprig = [
              span * (sign * side[0] + 0.81 * outward[0]), 0,
              span * (sign * side[2] + 0.81 * outward[2]),
            ];
            const steps = Math.max(3, Math.round(span * 20));
            for (let m = 0; m < steps; m++) {
              const u = (m + rng.random() * 0.55) / steps;
              const p = [
                base[0] + sprig[0] * u + rng.normal(0, 0.019),
                base[1] + sprig[1] * u + rng.normal(0, 0.019),
                base[2] + sprig[2] * u + rng.normal(0, 0.019),
              ];
              p[1] += span * (0.52 * u * u - 0.64 * Math.sin(u * Math.PI));
              p[1] += 0.066 * Math.sin(u * 2.2) * (1 - t);
              const fresh = (0.26 * t + 0.65 * u * u) * rng.uniform(0.75, 1.1);
              const color = scale3(
                [0.055 + 0.36 * fresh, 0.34 + 0.49 * fresh, 0.205 + 0.37 * fresh], tint);
              this.add(p, color, rng.uniform(0.094, 0.142), 'vYrkfj71xil/\\|<>', NEEDLE,
                undefined,
                [outward[0] * 0.8 + sign * side[0] * 0.2, 0, outward[2] * 0.8 + sign * side[2] * 0.2],
                [2.47 + 2.46 * h + 0.41 * t + 0.10 * u, 0.51 + 0.10 * t, this.motion_rng.random()],
                root);
            }
          }
        }
        if ((branch + tier) % 3 === 0 && h < 0.915) {
          const tip = spine(rng.uniform(0.94, 1.06));
          this.bauble(tip, rng.uniform(0.093, 0.145) * (1 - h * 0.42),
            [RUBY, GOLD, SILVER][rng.choice(3, [0.49, 0.32, 0.19])]);
        }
      }
    }
    for (const y of arange(5.43, 5.90, 0.024)) {
      const a = y * 62;
      const r = (5.91 - y) * 0.28;
      this.add([r * Math.cos(a), y, r * Math.sin(a)], [0.28, 0.6, 0.38],
        0.1, 'v1Y', NEEDLE, undefined, undefined,
        [5.23 + (y - 5.43) * 0.45, 0.49, 0.5], [0, 5.4, 0]);
    }
  }

  bauble(tip, radius, tint) {
    const start = 9.0 + this.motion_rng.uniform(0, 1.68);
    const duration = this.motion_rng.uniform(0.82, 1.21);
    const cue = [start, duration, this.motion_rng.uniform(0, TAU)];
    const center = [tip[0], tip[1] - radius - 0.065, tip[2]];
    for (const d of [0.01, 0.038, 0.065]) {
      this.add([tip[0], tip[1] - d, tip[2]], mul3(GOLD, 0.94), 0.048, '|', METAL,
        undefined, undefined, cue, tip);
    }
    const count = Math.max(28, Math.round(5100 * radius * radius));
    for (let i = 0; i < count; i++) {
      const y = 1 - 2 * (i + 0.5) / count;
      const r = Math.sqrt(1 - y * y);
      const n = [r * Math.cos(i * 2.4), y, r * Math.sin(i * 2.4)];
      const engraved = Math.abs(y + 0.1) < 0.13 ? 0.86 : 1.0;
      this.add(add3(center, scale3(n, radius)), mul3(tint, engraved), radius * 0.86,
        'o8@%s03', METAL, undefined, n, cue, tip);
    }
    this.halo(tip, GOLD, 0.44, GLINT, 0.0, cue, tip);
  }

  garland() {
    for (let i = 0; i < 1450; i++) {
      const t = i / 1449;
      const a = TAU * (4.72 * t + 0.08);
      const y = 0.76 + 4.78 * t;
      const drape = Math.pow(Math.sin(3.5 * a + 0.4), 2);
      const r = (1.87 * Math.pow(1 - t * 0.94, 0.84)) * (1 - 0.055 * drape);
      const p = [r * Math.cos(a), y - (0.07 + 0.15 * (1 - t)) * drape, r * Math.sin(a)];
      this.add(p, [0.55, 0.38, 0.16], 0.054, 'o:~', WIRE, undefined, undefined,
        [6.0 + 2.73 * t, 0.22, t]);
      if (i % 9 === 0) {
        const bulbs = [GOLD, [1.0, 0.87, 0.58], GOLD, [1.0, 0.53, 0.23]];
        const color = bulbs[Math.floor(i / 9) % bulbs.length];
        const phase = this.rng.uniform(0, TAU);
        this.add(p, color, 0.12, '+*o', LIGHT, phase, undefined, [6.07 + 2.73 * t, 0.20, t]);
        this.halo(p, color, 0.31, LIGHT, phase, [6.07 + 2.73 * t, 0.20, t]);
        const spark = this.points[this.points.length - 1];
        this.points.push([...spark.slice(0, 6), 0.10, GLYPHS.indexOf('*'), TRAIL, phase,
          ...spark.slice(10, 13), 6.01 + 2.73 * t, 0.23, t, ...ORIGIN]);
      }
    }
  }

  topper() {
    const center = [0.0, 6.04, 0.0];
    const rim = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + i * TAU / 10;
      const r = i % 2 === 0 ? 0.405 : 0.174;
      rim.push([r * Math.cos(a), r * Math.sin(a), 0]);
    }
    const peak = [0, 0, 0.115];
    for (let i = 0; i < rim.length; i++) {
      const left = rim[i];
      const right = rim[(i + 1) % rim.length];
      const color = i % 2 === 0 ? [1.0, 0.83, 0.47] : [0.82, 0.48, 0.18];
      for (let row = 1; row < 15; row++) {
        const u = row / 14;
        for (const v of linspace(0, 1, Math.max(2, Math.round(row * 0.62)))) {
          const p = [
            center[0] + (1 - u) * peak[0] + u * ((1 - v) * left[0] + v * right[0]),
            center[1] + (1 - u) * peak[1] + u * ((1 - v) * left[1] + v * right[1]),
            center[2] + (1 - u) * peak[2] + u * ((1 - v) * left[2] + v * right[2]),
          ];
          const seed = this.motion_rng.random();
          const cue = [14.0 + 0.31 * u + 0.19 * seed, 0.85 + 0.06 * seed, seed];
          this.add(p, color, 0.084, '*+x7/', STAR, i, undefined, cue);
          if ((row === 4 || row === 9 || row === 13) && v === 0) {
            this.halo(p, GOLD, 0.37, STAR, i, cue);
          }
        }
      }
    }
    this.halo(center, GOLD, 1.34, STAR, 0, [15.0, 0.36, -1]);
    this.halo([0, 0.397, 0].map((v, k) => center[k] + v), [1, 0.88, 0.6], 0.43, STAR, 1, [15.14, 0.25, -1]);
  }

  gift(x, z, width, height, depth, yaw, paper, ribbon) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const start = 11 + this.gift_count * 0.18;
    this.gift_count += 1;
    this.footprints.push([x, z, width / 2, depth / 2]);
    const anchor = [x, 0, z];
    const place = (local) => {
      const [u, v, w] = local;
      return [x + c * u + s * w, v + 0.018, z - s * u + c * w];
    };
    const sizes = [width, height, depth];
    for (const [axis, sign] of [[0, -1], [0, 1], [1, 1], [2, -1], [2, 1]]) {
      const others = [0, 1, 2].filter((v) => v !== axis);
      const [a, b] = others;
      const us = linspace(-0.5, 0.5, 1 + Math.ceil(sizes[a] / 0.032));
      const vs = linspace(-0.5, 0.5, 1 + Math.ceil(sizes[b] / 0.038));
      for (let i = 0; i < us.length; i++) {
        for (let j = 0; j < vs.length; j++) {
          const local = [0, 0, 0];
          local[axis] = 0.5 * sign;
          local[a] = us[i];
          local[b] = vs[j];
          const band = Math.abs(local[0]) < 0.092 || Math.abs(local[2]) < 0.092;
          const lid = local[1] > 0.32 && local[1] < 0.42;
          local[1] += 0.5;
          const shade = { 0: 0.69, 1: 1.14, 2: 0.92 }[axis];
          const boxCue = [start + 0.37 * local[1] + 0.09 * (us[i] + 0.5), 0.38, yaw];
          const scaled = [local[0] * sizes[0], local[1] * sizes[1], local[2] * sizes[2]];
          this.add(place(scaled), mul3(paper, (lid ? 0.6 : 1) * shade), 0.075,
            band ? '|H=' : ((i + j) % 5 === 0 ? 'x' : '#o:'), PARCEL,
            undefined, undefined, boxCue, anchor);
          if (band) {
            const along = Math.abs(local[0]) < 0.092 ? local[2] : local[0];
            let travel;
            if (axis === 1) travel = (1.5 + along) / 3;
            else travel = (along < 0 ? local[1] : 3 - local[1]) / 3;
            const outer = [...scaled];
            outer[axis] += sign * 0.012;
            const base = this.points[this.points.length - 1];
            this.points.push([...place(outer), ...mul3(ribbon, shade), ...base.slice(6, 8),
              RIBBON, ...base.slice(9, 13), start + 0.79 + 0.55 * travel, 0.29, yaw, ...anchor]);
          }
        }
      }
    }
    for (const sign of [-1, 1]) {
      for (const a of linspace(0, TAU, 30)) {
        const u = sign * width * 0.12 * (1 - Math.cos(a));
        const v = height + width * (0.09 * (1 - Math.cos(a)) + 0.065 * Math.sin(a));
        this.add(place([u, v, 0.36 * u]), ribbon, 0.065, 'o%&', BOW,
          undefined, undefined, [start + 1.66 + 0.20 * a / TAU, 0.24, yaw], [x, height, z]);
      }
    }
  }

  winter() {
    this.gift(-1.22, 0.68, 0.78, 0.45, 0.61, 0.24, mul3(RUBY, 0.83), GOLD);
    this.gift(-1.63, 0.36, 0.49, 0.69, 0.44, -0.16, [0.85, 0.77, 0.62], RUBY);
    this.gift(0.97, 0.89, 0.78, 0.52, 0.59, -0.3,
      add3(mul3(SILVER, 0.17), mul3(RUBY, 0.52)), GOLD);
    this.gift(1.59, 0.53, 0.45, 0.36, 0.42, 0.17, mul3(GOLD, 0.75), RUBY);
    this.gift(0.11, 1.29, 0.49, 0.31, 0.44, 0.16, [0.09, 0.37, 0.25], SILVER);
    this.gift(0.03, -1.08, 0.76, 0.50, 0.55, -0.3, RUBY, GOLD);
    for (let i = 0; i < 4400; i++) {
      const x = this.rng.normal(0, 1.77);
      const z = this.rng.normal(0, 1.27);
      const falloff = Math.exp(-0.15 * (x * x + z * z));
      this.add([x, -0.028 + this.rng.uniform(-0.015, 0.015), z],
        mul3(SILVER, this.rng.uniform(0.13, 0.55) * falloff),
        this.rng.uniform(0.043, 0.095), ".,:-`'", GROUND);
    }
    for (let i = 0; i < 1450; i++) {
      const p = [this.rng.uniform(-14, 14), this.rng.uniform(-2, 10), this.rng.uniform(-10, 5)];
      this.add(p, mul3(SILVER, this.rng.uniform(0.24, 0.87)),
        this.rng.uniform(0.041, 0.12), ".*+'x", SNOW);
    }
  }

  sparks() {
    for (let i = 0; i < 136; i++) {
      const strand = i % 4;
      const seed = this.motion_rng.random();
      const a = strand * TAU / 4 + 0.42 * seed;
      const r = 0.98 + 0.85 * seed;
      const p = [r * Math.cos(a), 0.27 + 0.65 * seed, r * Math.sin(a)];
      const color = strand !== 2 ? GOLD : [0.42, 0.81, 0.53];
      const cue = [-0.10 + 1.02 * (i / 135), 1.02 + 0.21 * seed, seed];
      this.add(p, color, 0.10 + 0.055 * seed, '+*v1:x', SEED, undefined, undefined, cue);
      if (i % 8 === 0) this.halo(p, color, 0.31, SEED, 0, cue);
    }
    this.halo([0, 0.12, 0], GOLD, 1.32, SEED, 0, [0.2, 1.65, -1]);
    for (let i = 0; i < 38; i++) {
      const level = this.motion_rng.uniform(0.1, 5.8);
      const a = i * 2.4;
      const r = this.motion_rng.uniform(0.3, 0.8);
      const radius = 2.0 * (1 - level / 6) + r;
      const p = [radius * Math.cos(a), level, radius * Math.sin(a)];
      this.add(p, GOLD, 0.088, '.*+:', EMBER, undefined, undefined, [15.6 + i * 0.025, 0.95, a]);
    }
  }
}

/* ---------------- Glyph atlas ---------------- */

function makeAtlas() {
  const cv = document.createElement('canvas');
  cv.width = 16 * CELL;
  cv.height = 6 * CELL;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.font = '54px "DejaVu Sans Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  for (let i = 0; i < GLYPHS.length; i++) {
    const x = (i % 16 + 0.5) * CELL;
    const y = (Math.floor(i / 16) + 0.5) * CELL;
    ctx.fillText(GLYPHS[i], x, y);
    ctx.strokeText(GLYPHS[i], x, y);
  }
  return cv;
}

/* ---------------- Shaders (GLSL ES 3.00 adaptations of the originals) ---------------- */

const POINT_VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 viewport;
uniform vec2 framing;
uniform float time;
uniform int halos;
in vec3 position;
in vec3 pigment;
in float size;
in float glyph;
in float material;
in float phase;
in vec3 normal;
in vec3 cue;
in vec3 anchor;
flat out int letter;
flat out int kind;
out vec3 ink;
out float opacity;
const float pitch = 0.15;
vec3 spin(vec3 p, float a) {
    return vec3(cos(a)*p.x + sin(a)*p.z, p.y, -sin(a)*p.x + cos(a)*p.z);
}
const int GROUND = 0;
const int NEEDLE = 1;
const int METAL = 2;
const int LIGHT = 3;
const int STAR = 4;
const int SNOW = 5;
const int PARCEL = 6;
const int TRUNK = 7;
const int WIRE = 8;
const int RIBBON = 9;
const int BOW = 10;
const int SEED = 11;
const int EMBER = 12;
const int GLINT = 13;
const int TRAIL = 14;
float smoother(float x) {
    return x*x*x*(x*(x*6.0-15.0)+10.0);
}
vec3 bezier(vec3 a, vec3 b, vec3 c, vec3 d, float u) {
    return mix(mix(mix(a,b,u), mix(b,c,u),u), mix(mix(b,c,u), mix(c,d,u),u),u);
}

void choreograph(inout vec3 p, inout float pointSize, out float accent) {
    float age = time - cue.x;
    float u = clamp(age/cue.y, 0.0, 1.0);
    float e = smoother(u);
    float seed = cue.z;
    accent = 0.0;
    if (kind == SEED) {
        float release = 1.0-smoothstep(2.0, 2.78, time);
        if (seed < 0.0) {
            opacity = 0.74*e*release;
        } else {
            p = spin(p, 3.65*e);
            p.xz *= 1.0 - 0.98*e;
            p.y = mix(p.y, 0.12, e) + 0.39*sin(3.14159*u);
            opacity = smoothstep(0.0,0.24,u)*release*(1.0-0.8*e);
        }
    } else if (kind == TRUNK && u < 1.0) {
        p.y = mix(max(0.07,p.y-0.80),p.y,e);
        p.xz = spin(p, 2.1*(1.0-e)).xz;
        opacity = smoothstep(0.0,0.33,u);
        accent = 0.40*(1.0-e);
    } else if (kind == NEEDLE && u < 1.0) {
        vec3 limb = p - anchor;
        if (seed < 0.14) {
            float a = phase + 1.9;
            vec3 drift = vec3(cos(a),0,sin(a));
            vec3 source = p + drift*(0.62+0.78*seed/0.14) + vec3(0,0.60,0);
            p = bezier(source, source + cross(drift,vec3(0,0.52,0)),
                       p + 0.47*drift - vec3(0,0.22,0), p, e);
        } else {
            float spring = sin(9.0*u)*exp(-3.2*u)*(1.0-u);
            p = anchor + spin(limb, 0.58*(1.0-e)) * (0.08 + 0.92*e);
            p.y += length(limb.xz)*(0.23*sin(3.14159*u) + 0.13*spring);
        }
        pointSize *= mix(0.48,1.0,e);
        opacity = smoothstep(0.0,0.28,u);
        accent = 0.14*(1.0-e);
    } else if (kind == WIRE || kind == LIGHT || kind == TRAIL) {
        if (age < 0.56) {
            vec3 radial = normalize(vec3(p.x,0.0,p.z));
            vec3 tangent = vec3(-radial.z,-0.12,radial.x);
            p += (0.61*tangent + 0.32*radial)*(1.0-e);
            opacity = smoothstep(0.0,0.37,u);
            accent = 0.97*(1.0-smoothstep(0.18,0.56,age));
            if (kind == WIRE) pointSize *= 1.0+1.6*accent;
            if (kind == TRAIL) {
                p += vec3(0.08*cos(phase), 0.19, 0.08*sin(phase))*smoothstep(0.1,0.55,age);
                opacity *= (1.0-smoothstep(0.18,0.55,age));
            }
        }
    } else if (kind == METAL || kind == GLINT) {
        float landed = age - cue.y;
        if (kind == GLINT) {
            opacity = 0.62*smoothstep(-0.09,0.02,landed)*(1.0-smoothstep(0.02,0.31,landed));
        } else {
            float swing = 0.045*sin(time*1.72 + seed);
            if (landed < 2.0) {
                float t = max(0.0,landed);
                swing += 0.27*sin(10.0*t)*exp(-3.6*t);
            }
            vec3 local = p-anchor;
            local.xy = mat2(cos(swing),sin(swing),-sin(swing),cos(swing))*local.xy;
            p = anchor + local;
            if (u < 1.0) {
                vec3 ray = vec3(cos(seed),0,sin(seed));
                vec3 across = vec3(-ray.z,0,ray.x);
                vec3 start = ray*(1.7 + 0.67*cos(seed*2.7)) + vec3(0,0.57+0.88*sin(seed*2.3),0);
                p = anchor + local*mix(0.40,1.0,e)
                    + bezier(start, start + across*0.78 + vec3(0,0.70,0),
                             across*(0.30+0.50*sin(seed)) + vec3(0,0.45,0), vec3(0), e);
                opacity = smoothstep(0.0,0.25,u);
            }
        }
    } else if ((kind == PARCEL || kind == RIBBON || kind == BOW) && u < 1.0) {
        vec3 local = p-anchor;
        if (kind == PARCEL) {
            p = anchor + spin(local,0.51*(1.0-e))*mix(1.34,1.0,e);
            p.y += (0.28+0.12*sin(phase))*(1.0-e);
        } else if (kind == RIBBON) {
            p = anchor + spin(local,0.68*(1.0-e))*(1.0+0.32*(1.0-e));
            p.y += 0.25*(1.0-e);
        } else {
            p = anchor + local*e + vec3(0,0.065*sin(3.14159*u),0);
        }
        opacity = smoothstep(0.0,0.40,u);
    } else if (kind == STAR) {
        if (seed < 0.0) {
            opacity = e;
        } else if (u < 1.0) {
            float a = floor(phase/2.0)*1.25664 + 6.65*e + 0.33*seed;
            float radius = (2.12 + 0.32*seed)*pow(max(0.0,1.0-e),0.64);
            vec3 path = vec3(radius*cos(a),mix(0.52 + seed*0.66,6.04,e),radius*sin(a));
            p = path + (p-vec3(0,6.04,0))*e;
            pointSize *= mix(1.66,1.0,e);
            opacity = smoothstep(0.0,0.18,u)*mix(0.39+0.51*seed,1.0,e);
            if (halos == 1) opacity *= 0.48*(1.0-e);
        }
        accent = 0.68*exp(-20.0*abs(time-15.39));
    } else if (kind == EMBER) {
        float drift = time-16.0;
        p = spin(p,0.19*drift + 0.11*sin(seed+drift*0.51));
        p.y += 0.20*sin(seed + drift*0.74);
        opacity = e*(0.14+0.67*pow(0.5+0.5*sin(seed+drift*0.97),2.0));
    }
}

void main() {
    kind = int(material);
    letter = int(glyph);
    float angle = time*0.095 - 1.20;
    if (time < cue.x || (kind == SEED && time >= 2.78)
        || (kind == STAR && halos == 1 && cue.z >= 0.0 && time >= cue.x+cue.y)
        || (kind == TRAIL && time >= cue.x+0.55)
        || (kind == GLINT && (time < cue.x+cue.y-0.09 || time >= cue.x+cue.y+0.31))) {
        gl_Position = vec4(2,2,2,1);
        gl_PointSize = 1.0;
        return;
    }
    vec3 p = position;
    vec3 n = normalize(spin(normal, angle));
    opacity = 1.0;
    float pointSize = size;
    float accent;
    choreograph(p,pointSize,accent);
    if (kind == SNOW) {
        float speed = 0.24 + 0.16 * fract(phase * 2.71);
        p.y = mod(p.y + 2.0 - time * speed, 12.0) - 2.0;
        p.x += 0.34*sin(time*0.34 + phase + p.y*0.3);
        p.z += 0.19*cos(time*0.29 + phase);
        opacity = smoothstep(-1.0, 0.05, p.y) * (1.0 - smoothstep(8.8, 10.0, p.y));
        opacity *= smoothstep(1.48,3.8,time) * (0.64+0.36*smoothstep(15.32,16.0,time));
    } else if (kind == GROUND) {
        opacity *= smoothstep(0.4,3.0,time);
    } else if (kind == STAR) {
        p = spin(p, 0.44*sin(angle));
    } else {
        p = spin(p, angle);
    }
    vec3 camera = p - vec3(0, framing.x, 0);
    float cs = cos(pitch), sn = sin(pitch);
    float depth = 14.0 - (camera.z*cs + camera.y*sn);
    float halfH = framing.y * max(3.86, 2.26*viewport.y/viewport.x);
    vec2 scale = vec2(viewport.y / viewport.x, 1) * 14.0 / halfH;
    gl_Position = vec4(vec2(camera.x, camera.y*cs-camera.z*sn)*scale,
                       depth*(41.0/39.0)-80.0/39.0, depth);
    gl_PointSize = max(1.0, pointSize * viewport.y * 7.0 / (halfH*depth));
    vec3 key = normalize(vec3(-0.65, 0.81, 0.78));
    float diffuse = max(0.0, dot(n, key));
    ink = pigment;
    if (kind == NEEDLE || kind == TRUNK) {
        float rim = max(dot(n, normalize(vec3(0.64, 0.55, -0.65))), 0.0);
        float shade = 0.43 + 0.80*diffuse + 0.30*rim;
        float warmth = 0.5 + 0.5*sin(6.7*p.y + 2.1*p.z + time*0.73);
        ink *= shade * mix(0.78, 1.06, smoothstep(-1.3, 1.0, p.z));
        ink += vec3(0.085, 0.034, 0.004) * pow(warmth, 5.0) * diffuse;
    } else if (kind == METAL) {
        vec3 halfVector = normalize(key + normalize(vec3(0, 5.13, 13.84)-p));
        float highlight = pow(max(dot(n, halfVector), 0.0), 22.0);
        ink = pigment*(0.39 + 0.7*diffuse) + highlight*vec3(1.0, 0.89, 0.71);
    } else if (kind == LIGHT || kind == STAR) {
        float flicker = 0.78 + 0.22*sin(time*1.83 + phase);
        ink = pigment * (kind == LIGHT ? flicker : 1.0);
        if (halos == 1) {
            opacity *= flicker * (kind == LIGHT ? 0.19 + 0.78*smoothstep(-0.2,0.7,p.z) : 0.80);
        }
    } else if (kind == SNOW) {
        opacity *= (0.40 + 0.59*smoothstep(-8.0, 5.0, p.z)) * (0.81+0.19*sin(phase+time));
    } else if (kind == PARCEL || kind == RIBBON || kind == BOW || kind == WIRE) {
        ink *= 0.86 + 0.14*cos(angle - 0.3);
    }
    if (accent > 0.0) ink = mix(ink,vec3(1.0,0.81,0.42),accent);
    if (time > 15.37 && time < 16.0 && (kind == NEEDLE || kind == METAL || kind == LIGHT)) {
        float crest = 6.46 - 11.6*(time-15.37);
        float wave = 1.0 - smoothstep(0.0,0.75,abs(position.y-crest));
        ink += vec3(0.36,0.23,0.075)*wave;
    }
}
`;

const POINT_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D atlas;
uniform int halos;
flat in int letter;
flat in int kind;
in vec3 ink;
in float opacity;
out vec4 frag;
void main() {
    vec2 uv = gl_PointCoord;
    if (halos == 1) {
        vec2 d = uv*2.0-1.0;
        float r = length(d);
        float a = exp(-3.9*r)*max(0.0, 1.0-r);
        if (kind == 4) {
            vec2 crossRay = abs(d);
            a += 0.18 * exp(-38.0*min(crossRay.x,crossRay.y)) * pow(max(1.0-r,0.0),2.0);
        }
        frag = vec4(ink, a*opacity);
    } else {
        vec2 cell = vec2(letter % 16, letter / 16);
        float coverage = texture(atlas, (cell + uv) / vec2(16, 6)).r;
        if (coverage < 0.067 || opacity < 0.01) discard;
        frag = vec4(ink, min(1.0, coverage*1.27)*opacity);
    }
}
`;

const BACK_VERTEX = `#version 300 es
precision highp float;
precision highp int;
out vec2 uv;
void main() {
    vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = corner*2.0 - 1.0;
    gl_Position = vec4(uv, 0, 1);
}
`;

const BACK_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
uniform vec2 viewport;
uniform vec2 framing;
uniform float time;
out vec4 frag;
void main() {
    vec2 q = uv * vec2(viewport.x/viewport.y, 1.0) * framing.y * max(3.86, 2.26*viewport.y/viewport.x);
    vec2 ground = (q - vec2(0,-framing.x*0.984)) / vec2(2.42, 0.27);
    float pool = exp(-dot(ground,ground)*1.5);
    float shadow = exp(-dot(ground*vec2(1.65,2.4),ground*vec2(1.65,2.4)));
    float air = exp(-dot(q*vec2(0.62,0.32),q*vec2(0.62,0.32)));
    float kindle = smoothstep(0.12,1.88,time)*(1.0-smoothstep(2.08,3.54,time));
    vec2 foot = ground * vec2(3.0,1.25);
    vec3 reflection = vec3(0.16,0.076,0.019)*kindle*exp(-dot(foot,foot));
    frag = vec4(reflection + smoothstep(-0.12,2.4,time)*(vec3(0.001,0.002,0.004) + air*vec3(0.008,0.021,0.021)
                + pool*(1.0-0.77*shadow)*vec3(0.085,0.12,0.135)), 1.0);
}
`;

/* ---------------- Renderer ---------------- */

class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', {
      antialias: false, alpha: false, depth: true, preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.canvas = canvas;
    const scene = new Composition();
    scene.fir();
    scene.garland();
    scene.topper();
    scene.winter();
    scene.sparks();
    this.scene = scene;
    this.lightCount = scene.points.filter((p) => p[8] === LIGHT).length;
    this.environment = new window.WinterForest(gl, scene.footprints);
    this.background = FOREST;

    const { linkProgram } = window.ForestGL;
    this.program = linkProgram(gl, POINT_VERTEX, POINT_FRAGMENT);
    this.pLoc = {
      viewport: gl.getUniformLocation(this.program, 'viewport'),
      framing: gl.getUniformLocation(this.program, 'framing'),
      time: gl.getUniformLocation(this.program, 'time'),
      halos: gl.getUniformLocation(this.program, 'halos'),
      atlas: gl.getUniformLocation(this.program, 'atlas'),
    };
    this.back = linkProgram(gl, BACK_VERTEX, BACK_FRAGMENT);
    this.bLoc = {
      viewport: gl.getUniformLocation(this.back, 'viewport'),
      framing: gl.getUniformLocation(this.back, 'framing'),
      time: gl.getUniformLocation(this.back, 'time'),
    };
    this.emptyVao = gl.createVertexArray();

    const atlasCv = makeAtlas();
    this.atlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCv);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.clouds = [];
    for (const cloud of [scene.points, scene.halos]) {
      const data = new Float32Array(cloud.flat());
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const stride = 19 * 4;
      const attrs = [
        ['position', 3, 0], ['pigment', 3, 3], ['size', 1, 6], ['glyph', 1, 7],
        ['material', 1, 8], ['phase', 1, 9], ['normal', 3, 10], ['cue', 3, 13],
        ['anchor', 3, 16],
      ];
      for (const [name, size, off] of attrs) {
        const loc = gl.getAttribLocation(this.program, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4);
      }
      gl.bindVertexArray(null);
      this.clouds.push({ vao, count: cloud.length });
    }
  }

  draw(width, height, time, portraitMatte) {
    const gl = this.gl;
    let w = width, h = height, vx = 0, vy = 0;
    if (portraitMatte) {
      const unit = Math.min(Math.floor(width / 9), Math.floor(height / 16));
      if (unit) {
        w = 9 * unit; h = 16 * unit;
        vx = Math.floor((width - w) / 2);
        vy = Math.floor((height - h) / 2);
      }
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.viewport(vx, vy, w, h);
    let pullback = clamp((time - 0.8) / 5.2, 0, 1);
    pullback = pullback * pullback * pullback * (10.0 + pullback * (6.0 * pullback - 15.0));
    const framing = [1.88 + 1.16 * pullback, 0.79 + 0.21 * pullback];
    if (this.background === BLACK) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(this.back);
      gl.uniform2f(this.bLoc.viewport, w, h);
      gl.uniform2fv(this.bLoc.framing, framing);
      gl.uniform1f(this.bLoc.time, time);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      this.environment.draw(w, h, time, framing, this.background === FOREST);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.useProgram(this.program);
    gl.uniform1i(this.pLoc.atlas, 0);
    gl.uniform2f(this.pLoc.viewport, w, h);
    gl.uniform2fv(this.pLoc.framing, framing);
    gl.uniform1f(this.pLoc.time, time);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.uniform1i(this.pLoc.halos, 0);
    gl.bindVertexArray(this.clouds[0].vao);
    gl.drawArrays(gl.POINTS, 0, this.clouds[0].count);
    gl.depthMask(false);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.uniform1i(this.pLoc.halos, 1);
    gl.bindVertexArray(this.clouds[1].vao);
    gl.drawArrays(gl.POINTS, 0, this.clouds[1].count);
    gl.bindVertexArray(null);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    return { w, h };
  }
}

/* ---------------- App controller ---------------- */

const BG_NAMES = ['Đen', 'Rừng thông', 'Tối giản'];
const BG_KEYS = ['black', 'forest', 'minimal'];

let renderer = null;
let music = null;
let elapsed = 0;
let paused = false;
let portrait = false;
let cursorHidden = true;
let lastFrame = 0;
let hudDirty = true;
let fullscreen = false;

const $ = (id) => document.getElementById(id);

function resizeCanvas() {
  const canvas = $('tree');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.floor(canvas.clientWidth * dpr);
  const h = Math.floor(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function drawFrame() {
  const canvas = $('tree');
  resizeCanvas();
  renderer.draw(canvas.width, canvas.height, elapsed, fullscreen && portrait);
  hudDirty = true;
}

function updateHud() {
  if (!hudDirty) return;
  hudDirty = false;
  const angle = elapsed * 0.095 - 1.20;
  const deg = (angle * 180 / Math.PI).toFixed(2).padStart(6, '0');
  $('hud-time').textContent = 't ' + elapsed.toFixed(2).padStart(5, '0') + 's';
  $('hud-rot').textContent = 'rotation ' + deg + '°';
  $('hud-lights').textContent = 'lights ' + String(renderer.lightCount).padStart(3, ' ');
  $('hud-letters').textContent = 'letters ' + renderer.scene.points.length.toLocaleString('en-US');
  $('hud-bg').textContent = 'nền: ' + BG_NAMES[renderer.background];
  $('hud-state').textContent = paused ? '❚❚ tạm dừng' : '▶ đang chạy';
}

function tick(now) {
  requestAnimationFrame(tick);
  if (!paused) {
    const dt = Math.min(0.1, (now - lastFrame) / 1000 || 0);
    elapsed += dt;
  }
  lastFrame = now;
  drawFrame();
  updateHud();
}

function setPaused(p) {
  if (paused === p) return;
  paused = p;
  if (music) {
    if (p) music.pause();
    else if (music.playing) music.play();
  }
  $('pause-btn').textContent = paused ? '▶ Tiếp tục' : '❚❚ Tạm dừng';
  hudDirty = true;
}

function setBackground(bg) {
  renderer.background = bg;
  hudDirty = true;
}

function toggleFullscreen() {
  const wrap = $('stage');
  if (!document.fullscreenElement) {
    wrap.requestFullscreen && wrap.requestFullscreen();
    fullscreen = true;
  } else {
    document.exitFullscreen();
    fullscreen = false;
  }
}

function bindControls() {
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key;
    if (k === ' ') { e.preventDefault(); setPaused(!paused); }
    else if (k === 'r' || k === 'R' || k === 'Home') { elapsed = 0; hudDirty = true; }
    else if (k === 'End') { elapsed = FINALE; hudDirty = true; }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      elapsed = Math.max(0, elapsed + (k === 'ArrowRight' ? 1 : -1));
      hudDirty = true;
    }
    else if (k === 'b' || k === 'B') { setBackground((renderer.background + 1) % 3); }
    else if (k === 'h' || k === 'H') {
      cursorHidden = !cursorHidden;
      document.body.style.cursor = cursorHidden ? 'none' : '';
    }
    else if (k === 'v' || k === 'V') { portrait = !portrait; }
    else if (k === 'f' || k === 'F') { toggleFullscreen(); }
    else if (k === 'Escape') { setPaused(true); }
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreen = !!document.fullscreenElement;
  });
  $('pause-btn').addEventListener('click', () => setPaused(!paused));
  $('restart-btn').addEventListener('click', () => { elapsed = 0; hudDirty = true; });
  $('finale-btn').addEventListener('click', () => { elapsed = FINALE; hudDirty = true; });
  $('bg-btn').addEventListener('click', () => setBackground((renderer.background + 1) % 3));
  $('portrait-btn').addEventListener('click', () => { portrait = !portrait; });
  $('fs-btn').addEventListener('click', toggleFullscreen);
  $('music-btn').addEventListener('click', () => {
    if (!music) music = new window.ChristmasMusic();
    if (music.playing) {
      music.pause();
      $('music-btn').textContent = '♪ Bật nhạc Giáng sinh';
    } else {
      music.play();
      $('music-btn').textContent = '♪ Đang phát: Snowman – Sia';
    }
  });
  $('mute-btn').addEventListener('click', () => {
    if (!music) return;
    music.setMuted(!music.muted);
    $('mute-btn').textContent = music.muted ? '🔇 Đã tắt tiếng' : '🔊 Âm thanh';
  });
  window.addEventListener('resize', resizeCanvas);
}

function boot() {
  try {
    const canvas = $('tree');
    renderer = new Renderer(canvas);
    document.body.style.cursor = 'none';
    bindControls();
    resizeCanvas();
    drawFrame();
    updateHud();
    window.__ready = true;
    window.__shot = (t, bg) => {
      if (bg !== undefined && bg !== null) renderer.background = bg;
      elapsed = t;
      paused = true;
      drawFrame();
      updateHud();
      return {
        points: renderer.scene.points.length,
        halos: renderer.scene.halos.length,
        lights: renderer.lightCount,
        w: canvas.width, h: canvas.height,
      };
    };
    requestAnimationFrame((now) => { lastFrame = now; requestAnimationFrame(tick); });
  } catch (err) {
    window.__error = String(err && err.message || err);
    const box = $('error-box');
    if (box) {
      box.style.display = 'block';
      box.textContent = 'Không chạy được WebGL: ' + window.__error;
    }
    console.error(err);
  }
}

window.addEventListener('error', (e) => { window.__error = String(e.message); });
document.addEventListener('DOMContentLoaded', boot);

})();
