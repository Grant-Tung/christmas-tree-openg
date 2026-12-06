(function () {
'use strict';
/* Port of animations/_winter_forest.py — procedural winter forest scenery.
   Bough + noise textures are generated on 2D canvases, spruce groves are
   instanced meshes rendered once into a canopy texture, and the night
   landscape (moon, stars, clouds, snowdrifts, mist banks) is a fullscreen
   GLSL shader adapted from the original #version 330 source. */

const { TAU, RNG, clamp, linspace } = window.CXUtil;

const PROJECTION_GLSL = `
uniform vec2 framing;
uniform vec2 viewport;
vec4 projectWorld(vec3 p) {
    vec3 cam = p - vec3(0,framing.x,0);
    float depth = 14.0 - dot(cam.zy,vec2(0.9887711,0.1494381));
    float h = framing.y * max(3.86,2.26*viewport.y/viewport.x);
    vec2 xy = vec2(cam.x, dot(cam.yz,vec2(0.9887711,-0.1494381)));
    return vec4(xy*vec2(viewport.y/viewport.x,1)*14.0/h,
                depth*(141.0/139.0)-280.0/139.0,depth);
}
`;

const WOOD_VERTEX = `#version 300 es
precision highp float;
precision highp int;
` + PROJECTION_GLSL + `
in vec3 branch;
in vec2 needleUV;
in float light;
in vec4 tree;
in vec2 shape;
out vec2 st;
out vec3 surface;
void main() {
    float c=cos(shape.x), s=sin(shape.x);
    vec2 radial=mat2(c,s,-s,c)*branch.xz*shape.y;
    vec3 world=tree.xyz+tree.w*vec3(radial.x,branch.y,radial.y);
    gl_Position=projectWorld(world);
    st=needleUV;
    surface=vec3(light, -world.z/55.0, max(0.0,world.y)/18.0);
}
`;

const WOOD_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D bough;
in vec2 st;
in vec3 surface;
out vec4 frag;
void main() {
    vec2 spray=texture(bough,st).rg;
    if(st.x>=0.0 && spray.g<0.27) discard;
    float frost=st.x<0.0 ? 0.0 : spray.r;
    frag=vec4(clamp(surface.x*(0.14+1.18*frost),0.012,1.0),surface.yz,1);
}
`;

const FULLSCREEN_VERTEX = `#version 300 es
precision highp float;
precision highp int;
out vec2 uv;
void main() {
    vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    uv=corner*2.0-1.0;
    gl_Position=vec4(uv,0,1);
}
`;

const LANDSCAPE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 frag;
uniform vec2 viewport, framing;
uniform float time;
uniform bool forest;
uniform sampler2D noiseMap, woodland, treeShade;
uniform vec4 parcels[6];

float starField(vec2 p) {
    vec2 cell=floor(p);
    vec3 random=textureLod(noiseMap,(cell+0.5)/256.0,0.0).rgb;
    float dist=length(fract(p)-mix(vec2(0.12),vec2(0.88),random.gb));
    float core=1.0-smoothstep(0.014,0.071,dist);
    float twinkle=0.76+0.24*sin(time*(0.44+random.b)+random.g*79.0);
    return core*smoothstep(0.51,0.75,random.b)*twinkle;
}
float driftHeight(vec2 p) {
    float grain=texture(noiseMap,p*vec2(0.055,0.091)).r;
    float ridges=sin(p.x*0.89+p.y*0.42+4.0*grain);
    return smoothstep(1.7,5.5,length(p))*(0.07+0.17*grain+0.085*ridges);
}

void main() {
    float aspect=viewport.x/viewport.y;
    vec2 q=uv*vec2(aspect,1)*framing.y*max(3.86,2.26/aspect);
    float opening=smoothstep(0.4,6.0,time);
    float festive=smoothstep(6.0,9.0,time);
    float crowned=smoothstep(15.15,16.0,time);
    float dusk=0.18+0.82*opening;
    float pulse=smoothstep(15.32,15.58,time)*(1.0-smoothstep(15.58,16.06,time));
    vec3 eye=vec3(0,framing.x+2.09213,13.8428);
    vec3 ray=vec3(q.x,0.9887711*q.y-2.09213,-0.1494381*q.y-13.8428);
    vec2 skyUV=ray.xy/(-ray.z);
    vec2 moon=vec2(-min(0.173,0.088*aspect),0.047);
    vec2 off=skyUV-moon;
    float radius=length(off);
    vec3 noise=texture(noiseMap,skyUV*vec2(1.9,5.1)+vec2(time*0.00072,0.21)).rgb;
    float cloud=smoothstep(0.25,0.79,noise.r*0.74+noise.g*0.26);
    float horizon=exp(-abs(skyUV.y+0.022)*6.8);
    vec3 haze=vec3(0.115,0.153,0.219);
    vec3 sky=mix(vec3(0.025,0.041,0.094),haze,horizon*0.84);
    sky+=vec3(0.052,0.029,0.080)*cloud + vec3(0.010,0.013,0.019)*noise.g;
    float halo=exp(-10.8*radius);
    sky+=vec3(0.16,0.21,0.26)*halo*(0.69+0.31*cloud);
    float lunar=1.0-smoothstep(0.0040,0.0076,radius);
    float veil=texture(noiseMap,skyUV*vec2(8,21)+vec2(0.0,time*0.0013)).r;
    sky+=vec3(0.34,0.37,0.40)*lunar*(0.50+0.50*veil);
    sky+=vec3(0.38,0.45,0.55)*starField(skyUV*143.0)*(1.0-0.78*cloud)*(1.0-halo);
    float beam=texture(noiseMap,vec2(off.x/(0.20+max(0.0,-off.y))*1.8,0.34)).g;
    sky+=vec3(0.023,0.036,0.052)*beam*halo*smoothstep(0.0,0.11,-off.y);

    vec3 color=sky;
    float tGround=eye.y/max(0.003,-ray.y);
    vec2 ground=eye.xz+ray.xz*tGround;
    if(ray.y<0.0 && tGround<8.5) {
        float elevation=driftHeight(ground);
        tGround=(eye.y-elevation)/(-ray.y);
        ground=eye.xz+ray.xz*tGround;
        float range=length(ground);
        float distant=smoothstep(8.0,57.0,tGround*14.0);
        vec3 ice=texture(noiseMap,ground*vec2(0.083,0.15)).rgb;
        float ribs=sin(ground.x*0.89+ground.y*0.42+4.0*ice.r);
        float wind=texture(noiseMap,ground*vec2(0.37,1.15)).g;
        float bank=(0.5+0.5*ribs)*smoothstep(1.4,5.5,range);
        vec3 snow=mix(vec3(0.071,0.111,0.162),vec3(0.220,0.293,0.365),
                      clamp(0.45*ice.r+0.34*bank+0.21*wind,0.0,1.0));
        snow+=0.018*(ice.b-0.5)*(1.0-distant);
        float crest=smoothstep(0.18,0.73,bank)*smoothstep(0.3,0.75,wind);
        snow+=vec3(0.028,0.036,0.043)*crest;
        float well=exp(-0.54*dot(ground,ground));
        snow*=1.0-0.54*well;
        if(forest) {
            float shelter=texture(treeShade,(ground+vec2(55,56))/vec2(110,64)).r;
            snow*=1.0-0.49*shelter;
        }
        float reflected=exp(-0.25*dot(ground,ground))*(0.54+0.46*ice.g);
        float wave=pulse*exp(-1.5*abs(range-(time-15.35)*5.5));
        snow+=vec3(0.230,0.123,0.043)*(reflected*(festive+0.28*crowned)+wave*0.53);
        if (range<3.0 && time>11.0) {
            float a=time*0.095-1.20;
            vec2 local=mat2(cos(a),sin(a),-sin(a),cos(a))*ground;
            for(int i=0;i<6;i++) {
                vec2 d=max(abs(local-parcels[i].xy)-parcels[i].zw,vec2(0));
                float contact=exp(-18.0*dot(d,d));
                float start=11.0+0.18*float(i);
                snow*=1.0-0.32*contact*smoothstep(start,start+0.75,time);
            }
        }
        float mist=texture(noiseMap,ground*vec2(0.037,0.082)+vec2(time*0.0021,0)).r;
        snow=mix(snow,haze+0.046*mist,distant*0.94);
        color=mix(snow,sky,smoothstep(4.5,8.5,tGround));
    }
    float solidZ = ray.y<0.0 ? ground.y : -120.0;
    if(forest) {
        vec4 fir=texture(woodland,uv*0.5+0.5);
        if(fir.a>0.005) {
            vec3 data=fir.rgb/max(fir.a,0.005);
            float distance=data.g*55.0, height=data.b*18.0;
            solidZ=mix(solidZ,-distance,fir.a);
            vec2 fogUV=vec2(skyUV.x*(16.0+distance),height);
            float mist=texture(noiseMap,fogUV*vec2(0.057,0.15)+vec2(time*0.0027,distance*0.023)).r;
            float wisp=texture(noiseMap,fogUV*vec2(0.091,0.31)-vec2(time*0.0017,0)).g;
            float low=exp(-height*(0.43+0.21*wisp))*(0.30+0.70*mist);
            vec3 canopy=vec3(0.020,0.044,0.064)+vec3(0.27,0.34,0.39)*data.r;
            float fog=clamp(0.025+distance*0.012+low*0.44,0.0,0.87);
            vec3 fogLight=haze+vec3(0.055,0.075,0.09)*halo
                        +vec3(0.091,0.048,0.017)*(festive*0.42+pulse)*exp(-abs(q.x)*0.4);
            color=mix(color,mix(canopy,fogLight,fog),fir.a);
        }
    }
    if(forest) {
        for(int i=0;i<2;i++) {
            float bankZ=-10.0-16.0*float(i);
            float travel=(bankZ-eye.z)/ray.z;
            vec3 hit=eye+ray*travel;
            vec2 drift=vec2(0.0019*time,0.23*float(i));
            float ridges=texture(noiseMap,hit.xy*vec2(0.039,0.18)+drift).r;
            float altitude=hit.y-(0.81+1.20*ridges);
            float density=exp(-0.99*altitude*altitude)*ridges
                         *smoothstep(-2.0,2.0,bankZ-solidZ);
            vec3 mistColor=vec3(0.23,0.276,0.33)+halo*vec3(0.06,0.07,0.09)
                           +vec3(0.11,0.055,0.019)*(0.35*festive+pulse)*exp(-abs(hit.x)*0.21);
            color=mix(color,mistColor,0.30*density);
        }
    }
    float vignette=1.0-0.58*smoothstep(0.40,1.49,length(uv*vec2(0.91,0.83)));
    float kindle=smoothstep(0.12,1.88,time)*(1.0-smoothstep(2.08,3.54,time));
    vec2 foot=(q-vec2(0,-framing.x*0.984))*vec2(1.24,4.63);
    vec3 rootGlow=vec3(0.16,0.076,0.019)*kindle*exp(-dot(foot,foot));
    frag=vec4(color*dusk*vignette+rootGlow,1);
}
`;

const MOTE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
` + PROJECTION_GLSL + `
in vec4 mote;
uniform float time;
out float shine;
out float focus;
void main() {
    float seed=mote.w;
    vec3 p=mote.xyz;
    p.x+=0.38*sin(seed+time*0.21);
    p.y+=0.25*sin(seed*2.3+time*0.31);
    gl_Position=projectWorld(p);
    focus=clamp(abs(p.z)/18.0,0.0,1.0);
    gl_PointSize=clamp(viewport.y*(0.004+0.016*focus)*(0.65+0.45*sin(seed)),2.0,37.0);
    shine=(0.38+0.35*sin(seed+time*0.68))*smoothstep(8.1+2.0*sin(seed),12.8,time);
}
`;

const MOTE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in float shine,focus;
out vec4 frag;
void main(){
    float r=length(gl_PointCoord*2.0-1.0);
    float disc=1.0-smoothstep(0.26,1.0,r);
    float core=exp(-r*r*mix(18.0,4.0,focus));
    frag=vec4(0.95,0.66,0.32,shine*(0.25*disc+0.37*core)*max(0.0,1.0-r*r));
}
`;

/* ---------- procedural textures (2D canvas stand-ins for the PIL originals) ---------- */

function makeBoughTexture(rng) {
  const W = 256, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  // Mask channel (G): spine polygon + needle strokes.
  const mask = new OffscreenCanvas(W, H).getContext('2d');
  mask.fillStyle = 'rgb(0,0,0)';
  mask.fillRect(0, 0, W, H);
  mask.fillStyle = 'rgb(0,252,0)';
  mask.beginPath();
  mask.moveTo(0, 59); mask.lineTo(173, 61); mask.lineTo(251, 64);
  mask.lineTo(159, 67); mask.lineTo(0, 69); mask.closePath(); mask.fill();
  // Frost channel (R): soft white flecks along the needles.
  const frost = new OffscreenCanvas(W, H).getContext('2d');
  frost.fillStyle = 'rgb(0,0,0)';
  frost.fillRect(0, 0, W, H);
  for (const sign of [-1, 1]) {
    const xs = linspace(-12, 236, 19).map((x) => x + rng.uniform(-5, 5));
    for (const x of xs) {
      const t = Math.max(0, x / 250);
      const spread = (12 + 45 * Math.pow(Math.sin(Math.PI * (0.14 + 0.83 * t)), 0.72)) * rng.uniform(0.61, 1.04);
      const sweep = rng.uniform(0.40, 0.94);
      const fleck = rng.uniform(0.35, 1.0);
      const steps = Math.round(spread * 0.52);
      for (let k = 0; k < steps; k++) {
        const u = steps > 1 ? k / (steps - 1) * 0.99 : 0;
        const px = x + spread * (sweep * u + 0.30 * u * u);
        const py = 64 + sign * spread * Math.sin(1.48 * u);
        const reach = rng.uniform(4.0, 10.5) * (1.12 - 0.60 * u);
        mask.strokeStyle = 'rgb(0,255,0)';
        mask.lineWidth = 2;
        mask.beginPath(); mask.moveTo(px - 1, py); mask.lineTo(px + reach, py + sign * reach * 0.77); mask.stroke();
        mask.beginPath(); mask.moveTo(px - 1, py); mask.lineTo(px + reach * 0.71, py - sign * reach * 0.33); mask.stroke();
        if (u < fleck && rng.random() < 0.67) {
          const w = rng.uniform(1.3, 4.0);
          const g = Math.floor(rng.uniform(94, 235));
          frost.fillStyle = `rgb(${g},0,0)`;
          frost.beginPath();
          frost.ellipse(px + 0.2 * w, py, w, 0.65 * w, 0, 0, TAU);
          frost.fill();
        }
      }
    }
  }
  const mImg = mask.getImageData(0, 0, W, H).data;
  const fImg = frost.getImageData(0, 0, W, H).data;
  for (let i = 0; i < W * H; i++) {
    d[i * 4] = fImg[i * 4];
    d[i * 4 + 1] = mImg[i * 4 + 1];
    d[i * 4 + 2] = 0;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

function boxBlurChannel(src, w, h, radius) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const r = Math.max(1, Math.round(radius));
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / (2 * r + 1);
      acc += src[y * w + clamp(x + r + 1, 0, w - 1)] - src[y * w + clamp(x - r, 0, w - 1)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1);
      acc += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x];
    }
  }
  return out;
}

function makeNoiseTexture(rng) {
  const W = 256, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  // Three channels with different smoothness (stand-in for the FFT 1/f noise).
  const radii = [2, 7, 22];
  for (let ch = 0; ch < 3; ch++) {
    const raw = new Float32Array(W * H);
    for (let i = 0; i < raw.length; i++) raw[i] = rng.normal(0, 1);
    let f = boxBlurChannel(raw, W, H, radii[ch]);
    f = boxBlurChannel(f, W, H, radii[ch]);
    let mean = 0;
    for (let i = 0; i < f.length; i++) mean += f[i];
    mean /= f.length;
    let sd = 0;
    for (let i = 0; i < f.length; i++) sd += (f[i] - mean) * (f[i] - mean);
    sd = Math.sqrt(sd / f.length) || 1;
    for (let i = 0; i < f.length; i++) {
      d[i * 4 + ch] = clamp(128 + ((f[i] - mean) * 45) / sd, 0, 255);
    }
  }
  for (let i = 0; i < W * H; i++) d[i * 4 + 3] = 255;
  ctx.putImageData(img, 0, 0);
  return cv;
}

/* ---------- spruce mesh (port of spruce_mesh) ---------- */

function spruceMesh(rng, tiers) {
  const verts = [];
  function quad(a, b, c, dd) { verts.push(a, b, c, a, c, dd); }
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5, b = (i + 1) * TAU / 5;
    quad([0.014 * Math.cos(a), 0, 0.014 * Math.sin(a), -1, 0, 0.17],
      [0.014 * Math.cos(b), 0, 0.014 * Math.sin(b), -1, 0, 0.17],
      [0.002 * Math.cos(b), 1, 0.002 * Math.sin(b), -1, 0, 0.17],
      [0.002 * Math.cos(a), 1, 0.002 * Math.sin(a), -1, 0, 0.17]);
  }
  const skirt = rng.uniform(0.045, 0.15);
  for (let tier = 0; tier <= tiers; tier++) {
    const fraction = 1 - Math.pow(1 - tier / (tiers + 0.36), 1.15);
    const y = skirt + (1 - skirt) * fraction;
    const count = Math.round(8 - 3 * fraction);
    for (let k = 0; k < count; k++) {
      const angle = (k + rng.uniform(-0.15, 0.15)) * TAU / count + tier * 2.40;
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const length = Math.pow(1 - fraction, 0.78) * rng.uniform(0.20, 0.31);
      const sag = rng.uniform(0.30, 0.58);
      const curve = rng.uniform(-0.15, 0.15);
      const height = y + rng.uniform(-0.019, 0.019);
      const rows = [];
      for (const [t, spread] of [[0, 0.13], [0.35, 0.36], [0.74, 0.36], [1, 0.16]]) {
        const spine = height + length * (-sag * t + 0.35 * t * t * t - 0.085 * Math.sin(Math.PI * t));
        const row = [];
        for (const side of [-1, 0, 1]) {
          const w = side * length * spread + curve * length * t * t;
          row.push([dx * length * t - dz * w, spine - Math.abs(w) * (0.72 + 0.28 * t),
            dz * length * t + dx * w, t, (side + 1) * 0.5, 0.68 + 0.21 * dz - 0.18 * Math.abs(side)]);
        }
        rows.push(row);
      }
      for (let ri = 0; ri < rows.length - 1; ri++) {
        const left = rows[ri], right = rows[ri + 1];
        for (let i = 0; i < 2; i++) {
          quad(left[i], right[i], right[i + 1], left[i + 1]);
        }
      }
    }
  }
  return verts;
}

/* ---------- WinterForest ---------- */

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    throw new Error('Shader compile failed: ' + log + '\n---\n' + src.slice(0, 400));
  }
  return s;
}
function linkProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Program link failed: ' + gl.getProgramInfoLog(p));
  }
  return p;
}

class WinterForest {
  constructor(gl, footprints) {
    this.gl = gl;
    const rng = new RNG(241219);
    this._texFromCanvas = (cv, mipmap) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      if (mipmap) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.spray = this._texFromCanvas(makeBoughTexture(rng), true);
    this.noise = this._texFromCanvas(makeNoiseTexture(rng), true);

    this.wood = linkProgram(gl, WOOD_VERTEX, WOOD_FRAGMENT);
    this.woodLoc = {
      framing: gl.getUniformLocation(this.wood, 'framing'),
      viewport: gl.getUniformLocation(this.wood, 'viewport'),
      bough: gl.getUniformLocation(this.wood, 'bough'),
    };

    // Grove layers + baked ground shadows.
    this.layers = [];
    const shadows = new Float32Array(256 * 512);
    const rows = [[-43, 48, 47, 2.8, 8.3], [-26, 34, 36, 3.1, 7.3],
      [-14, 23, 28, 2.9, 6.9], [-6.8, 15, 17, 3.5, 6.7], [-2.4, 12, 9, 5.2, 8.8]];
    rows.forEach(([z, extent, count, low, high], row) => {
      const placements = [];
      for (const x0 of linspace(-extent, extent, count)) {
        const x = x0 + rng.uniform(-0.54, 0.54);
        if ((row === 3 && Math.abs(x) < 3.15) || (row === 4 && Math.abs(x) < 5.8)) continue;
        let height = rng.uniform(low, high);
        height *= 0.78 + 0.22 * Math.min(1.0, Math.abs(x) / (extent * 0.52));
        const depth = z + rng.uniform(-1.7, 1.7);
        const denom = (0.28 * height) * (0.28 * height);
        for (let zi = 0; zi < 256; zi++) {
          const zs = (zi + 0.5) * 64 / 256 - 56;
          const dz = zs - depth - 0.18;
          for (let xi = 0; xi < 512; xi++) {
            const xs = (xi + 0.5) * 110 / 512 - 55;
            const dx = xs - x - 0.23;
            shadows[zi * 512 + xi] += Math.exp(-((dx * dx + dz * dz) / denom) * 1.6);
          }
        }
        placements.push([x, -0.07, depth, height, rng.uniform(0, TAU), rng.uniform(0.71, 1.21)]);
      }
      const mesh = spruceMesh(rng, 9 + row * 2);
      const indexMap = new Map();
      const verts = [];
      const indices = [];
      for (const v of mesh) {
        const key = v.join(',');
        let idx = indexMap.get(key);
        if (idx === undefined) {
          idx = verts.length / 6;
          indexMap.set(key, idx);
          verts.push(...v);
        }
        indices.push(idx);
      }
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      const stride = 6 * 4;
      const aBranch = gl.getAttribLocation(this.wood, 'branch');
      const aUV = gl.getAttribLocation(this.wood, 'needleUV');
      const aLight = gl.getAttribLocation(this.wood, 'light');
      gl.enableVertexAttribArray(aBranch);
      gl.vertexAttribPointer(aBranch, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(aUV);
      gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(aLight);
      gl.vertexAttribPointer(aLight, 1, gl.FLOAT, false, stride, 5 * 4);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
      const inst = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(placements.flat()), gl.STATIC_DRAW);
      const aTree = gl.getAttribLocation(this.wood, 'tree');
      const aShape = gl.getAttribLocation(this.wood, 'shape');
      gl.enableVertexAttribArray(aTree);
      gl.vertexAttribPointer(aTree, 4, gl.FLOAT, false, 6 * 4, 0);
      gl.vertexAttribDivisor(aTree, 1);
      gl.enableVertexAttribArray(aShape);
      gl.vertexAttribPointer(aShape, 2, gl.FLOAT, false, 6 * 4, 4 * 4);
      gl.vertexAttribDivisor(aShape, 1);
      gl.bindVertexArray(null);
      this.layers.push({ vao, count: placements.length, indexCount: indices.length });
    });
    const shData = new Uint8Array(256 * 512);
    for (let i = 0; i < shData.length; i++) shData[i] = Math.round(255 * Math.min(shadows[i], 1));
    this.shadows = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadows);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 512, 256, 0, gl.RED, gl.UNSIGNED_BYTE, shData);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.program = linkProgram(gl, FULLSCREEN_VERTEX, LANDSCAPE_FRAGMENT);
    this.landLoc = {
      viewport: gl.getUniformLocation(this.program, 'viewport'),
      framing: gl.getUniformLocation(this.program, 'framing'),
      time: gl.getUniformLocation(this.program, 'time'),
      forest: gl.getUniformLocation(this.program, 'forest'),
      noiseMap: gl.getUniformLocation(this.program, 'noiseMap'),
      woodland: gl.getUniformLocation(this.program, 'woodland'),
      treeShade: gl.getUniformLocation(this.program, 'treeShade'),
      parcels: gl.getUniformLocation(this.program, 'parcels'),
    };
    const parcels = new Float32Array(24);
    footprints.slice(0, 6).forEach((fp, i) => parcels.set(fp, i * 4));
    gl.useProgram(this.program);
    gl.uniform4fv(this.landLoc.parcels, parcels);
    this.emptyVao = gl.createVertexArray();

    const dust = [];
    for (let i = 0; i < 90; i++) {
      const x = rng.uniform(-16, 16), y = rng.uniform(0.12, 5.6), z = rng.uniform(-26, 1.2);
      if (Math.abs(x) > 1.75 || z < -8) dust.push([x, y, z, rng.uniform(0, TAU)]);
    }
    this.motes = linkProgram(gl, MOTE_VERTEX, MOTE_FRAGMENT);
    this.moteLoc = {
      viewport: gl.getUniformLocation(this.motes, 'viewport'),
      framing: gl.getUniformLocation(this.motes, 'framing'),
      time: gl.getUniformLocation(this.motes, 'time'),
    };
    this.moteVao = gl.createVertexArray();
    gl.bindVertexArray(this.moteVao);
    const mb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dust.flat()), gl.STATIC_DRAW);
    const aMote = gl.getAttribLocation(this.motes, 'mote');
    gl.enableVertexAttribArray(aMote);
    gl.vertexAttribPointer(aMote, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.moteCount = dust.length;

    this.canopy = null;
    this.groveFbo = null;
    this.groveDepth = null;
    this.size = null;
    this.cachedCamera = null;
  }

  _resize(w, h) {
    const gl = this.gl;
    const scale = Math.min(0.75, Math.sqrt(236000 / (w * h)), 1152 / Math.max(w, h));
    const size = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
    if (this.size && this.size[0] === size[0] && this.size[1] === size[1]) return;
    if (this.groveFbo) {
      gl.deleteFramebuffer(this.groveFbo);
      gl.deleteTexture(this.canopy);
      gl.deleteRenderbuffer(this.groveDepth);
    }
    this.size = size;
    this.cachedCamera = null;
    this.canopy = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.canopy);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size[0], size[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.groveDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.groveDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size[0], size[1]);
    this.groveFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.groveFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.canopy, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.groveDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  draw(w, h, time, framing, forest) {
    const gl = this.gl;
    this._resize(w, h);
    const savedVp = gl.getParameter(gl.VIEWPORT);
    // Grove canopy: re-render only when the (quantized) camera changed.
    const camKey = forest ? [w, h, Math.round(framing[0] * 20), Math.round(framing[1] * 20)].join(',') : null;
    if (forest && camKey !== this.cachedCamera) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.groveFbo);
      gl.viewport(0, 0, this.size[0], this.size[1]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(this.wood);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.spray);
      gl.uniform1i(this.woodLoc.bough, 0);
      gl.uniform2fv(this.woodLoc.framing, framing);
      gl.uniform2f(this.woodLoc.viewport, w, h);
      for (const layer of this.layers) {
        gl.bindVertexArray(layer.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, layer.indexCount, gl.UNSIGNED_SHORT, 0, layer.count);
      }
      gl.bindVertexArray(null);
      this.cachedCamera = camKey;
    }
    // Night landscape, straight to the screen.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(savedVp[0], savedVp[1], savedVp[2], savedVp[3]);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, forest ? this.canopy : this._blankTexture());
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.shadows);
    gl.uniform1i(this.landLoc.noiseMap, 0);
    gl.uniform1i(this.landLoc.woodland, 1);
    gl.uniform1i(this.landLoc.treeShade, 2);
    gl.uniform2f(this.landLoc.viewport, w, h);
    gl.uniform2fv(this.landLoc.framing, framing);
    gl.uniform1f(this.landLoc.time, time);
    gl.uniform1i(this.landLoc.forest, forest ? 1 : 0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Drifting golden motes, additive.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.motes);
    gl.uniform2f(this.moteLoc.viewport, this.size ? this.size[0] : w, this.size ? this.size[1] : h);
    gl.uniform2fv(this.moteLoc.framing, framing);
    gl.uniform1f(this.moteLoc.time, time);
    gl.bindVertexArray(this.moteVao);
    gl.drawArrays(gl.POINTS, 0, this.moteCount);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  _blankTexture() {
    if (!this._blank) {
      const gl = this.gl;
      this._blank = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this._blank);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    }
    return this._blank;
  }
}

window.WinterForest = WinterForest;
window.ForestGL = { compileShader, linkProgram };

})();
