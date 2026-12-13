// INSIDE YOU — procedural 3D anatomy short. 1080x1920, 24 fps.
// Scene timeline in seconds; window.REEL.renderFrame(i) renders frame i.
//
// Characters built from primitives: Captain Cell (biconcave disc, hat),
// Neurony (neuron with glasses), Spike (spiky neutrophil), The Germ (green rod).
// Sets: studio body, heart chamber, alveoli field, vessel highway, brain, tissue.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 1080, H = 1920, FPS = 24, DURATION = 90.0;
const TOTAL_FRAMES = Math.round(DURATION * FPS);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x08080f);
scene.fog = new THREE.Fog(0x0a0a14, 40, 130);

const camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 400);

// generated studio environment so MeshStandard materials get real reflections.
// Kept off by default: inside a tube the env cube lookup costs ~0.9 s/frame in
// SwiftShader and the direct lights already provide the wet highlights.
let ENV_TEX = null;
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  ENV_TEX = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = ENV_TEX;
  scene.environmentIntensity = 0.9;
  pmrem.dispose();
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.7, 0.82);
composer.addPass(bloom);

// ---------------------------------------------------------------- helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
const easeIn = t => Math.pow(clamp(t), 2.4);

// deterministic pseudo-random so frames repeat exactly
const rnd = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const rnd2 = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- organic texture lab
// Tileable value noise + canvas painters, generated once at load. Everything is
// procedural; no assets, no dependencies. Normal/roughness/emissive maps stay
// linear (NoColorSpace) so they are not gamma-mangled.
function hashCells(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, y, L, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = (a, b) => hashCells(((a % L) + L) % L, ((b % L) + L) % L, s);
  const a = w(xi, yi), b = w(xi + 1, yi), c = w(xi, yi + 1), d = w(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// seamless fBm over the unit square; F = cells across the texture
function vfbm(x, y, F = 4, oct = 5, s = 0) {
  let v = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    v += vnoise(x * F * f, y * F * f, F * f, s + o * 17) * amp;
    norm += amp; amp *= 0.5; f *= 2;
  }
  return v / norm;
}
// 3D-ish seamless noise on a cylinder/angle (avoids UV seams on displaced walls)
function vnoiseRound(ang, v, F = 3, s = 0) {
  const x = Math.cos(ang) * 0.5 + 0.5, y = Math.sin(ang) * 0.5 + 0.5;
  return vfbm(x, y + v * 0.7, F, 4, s);
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}
function canvasTex(canvas, { srgb = false, repeat = 1 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  if (repeat !== 1) t.repeat.set(repeat, repeat);
  return t;
}
function field(size, fn) {
  const H = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) H[j * size + i] = fn(i / size, j / size);
  return H;
}
function normalTex(H, size, strength = 4) {
  const c = makeCanvas(size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = H[y * size + ((x - 1 + size) % size)], r = H[y * size + ((x + 1) % size)];
      const u = H[((y - 1 + size) % size) * size + x], dn = H[((y + 1) % size) * size + x];
      let nx = (l - r) * strength, ny = (u - dn) * strength, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const k = (y * size + x) * 4;
      d[k] = (nx * inv * 0.5 + 0.5) * 255;
      d[k + 1] = (ny * inv * 0.5 + 0.5) * 255;
      d[k + 2] = (nz * inv * 0.5 + 0.5) * 255;
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTex(c);
}
function grayTex(H, size, lo, hi, srgb = false) {
  const c = makeCanvas(size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  for (let i = 0; i < size * size; i++) {
    const g = Math.round((lo + (hi - lo) * H[i]) * 255);
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g; d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvasTex(c, { srgb });
}
function tiled(tex, rx, ry) {
  const t = tex.clone();
  t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

// branching vein painter: seamless ridged-noise rivers, then tinted. (Tileable:
// a random-walk painter leaves clipped strokes at the UV borders, which shows as
// seams when the map repeats on a wall.)
function veinCanvas(size, seed, red, green, blue, density = 6) {
  const c = makeCanvas(size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const a = Math.pow(1 - Math.abs(vfbm(u, v, density, 4, seed) * 2 - 1), 7);
      const b = Math.pow(1 - Math.abs(vfbm(u * 1.7 + 0.3, v * 1.7, density * 2, 3, seed + 31) * 2 - 1), 10) * 0.7;
      const mask = clamp(a + b) * (0.55 + vfbm(u, v, 3, 3, seed + 61) * 0.7);
      const k = (y * size + x) * 4;
      const g = Math.min(1, mask) * 1.2;
      d[k] = clamp(g) * red;
      d[k + 1] = clamp(g) * green;
      d[k + 2] = clamp(g) * blue;
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvasTex(c, { srgb: false });
}

// cellular mosaic (endothelium / membrane). Blobs are stamped with wrap-around
// copies so the resulting texture tiles without visible seams.
function cellMosaic(size, base, seed = 1, warmth = '255,235,235') {
  const c = makeCanvas(size), ctx = c.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  const blob = (x, y, r) => {
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const px = x + ox * size, py = y + oy * size;
      if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
      const g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.08, px, py, r);
      g.addColorStop(0, `rgba(${warmth},0.16)`);
      g.addColorStop(0.62, 'rgba(255,255,255,0.015)');
      g.addColorStop(1, 'rgba(12,0,3,0.42)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(20,0,5,0.28)';
      ctx.lineWidth = Math.max(1, size * 0.0026);
      ctx.stroke();
    }
  };
  for (let i = 0; i < 190; i++) {
    blob(rnd(seed + i * 3.1) * size, rnd(seed + i * 7.7 + 2) * size,
      size * (0.02 + rnd(seed + i * 5.3 + 9) * 0.055));
  }
  return canvasTex(c, { srgb: true });
}

const TEX = (() => {
  const S = 512;
  // fleshy lumpiness + fine grain + deep wrinkle creases
  const fleshH = field(S, (u, v) => {
    const lumps = Math.pow(vfbm(u, v, 3, 4, 3), 1.5);
    const grain = vfbm(u, v, 10, 4, 11);
    const wrinkle = Math.pow(1 - Math.abs(vfbm(u, v, 6, 4, 29) * 2 - 1), 4);
    return lumps * 0.45 + grain * 0.22 + wrinkle * 0.42;
  });
  // wet sheen patches: low = glossy
  const roughH = field(S, (u, v) => clamp(0.18 + Math.pow(vfbm(u, v, 4, 4, 51), 1.4) * 0.95));
  // alveolar walls: dense wrinkles, thin translucent seams
  const alveoH = field(S, (u, v) => {
    const w = Math.pow(1 - Math.abs(vfbm(u, v, 8, 4, 71) * 2 - 1), 2.4);
    const m = vfbm(u, v, 4, 4, 73);
    return 0.2 + m * 0.3 + w * 0.5;
  });
  const capH = field(S, (u, v) => Math.pow(vfbm(u, v, 5, 4, 91), 1.4) * 0.6 + vfbm(u, v, 14, 3, 93) * 0.4);

  const fleshN = normalTex(fleshH, S, 7);
  const rough = grayTex(roughH, S, 0.15, 1.0);
  const alveoN = normalTex(alveoH, S, 6);
  const capN = normalTex(capH, S, 5);
  const veins = veinCanvas(S, 7, 255, 60, 48);
  const veinsCool = veinCanvas(256, 23, 90, 170, 255, 5);
  const mosaic = cellMosaic(S, '#7d1420', 5);
  // baked gyri cortex: dark blue-grey with cool wrinkle lines and a few
  // glowing veins — one flat texture instead of a dense normal-mapped dome
  const cortex = (() => {
    const c = makeCanvas(512), ctx = c.getContext('2d');
    ctx.fillStyle = '#26386e'; ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) for (let x = 0; x < 512; x += 2) {
      const u = x / 512, v = y / 512;
      const g = vfbm(u, v, 5, 4, 3);
      const ridge = Math.pow(1 - Math.abs(vfbm(u, v, 7, 4, 19) * 2 - 1), 5);
      const a = 0.10 + g * 0.22;
      ctx.fillStyle = `rgba(${44 + g * 50},${62 + g * 62},${118 + g * 90},${a})`;
      ctx.fillRect(x, y, 2, 2);
      if (ridge > 0.4) {
        ctx.fillStyle = `rgba(8,14,40,${(ridge - 0.4) * 1.5})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(veinCanvas(512, 41, 55, 120, 255, 4).image, 0, 0);
    return canvasTex(c, { srgb: true });
  })();
  return { fleshN, rough, alveoN, capN, veins, veinsCool, mosaic, cortex, fleshH, alveoH };
})();

// piecewise keyframe track: [[t,value],...] -> value
function track(keys, t, ease = smooth) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t <= t1) return lerp(v0, v1, ease((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.55, metalness: 0.02,
    ...opts,
  });
}
const glowMat = (c, intensity = 1.6) => new THREE.MeshStandardMaterial({
  color: new THREE.Color(c), emissive: new THREE.Color(c), emissiveIntensity: intensity,
  roughness: 0.9, metalness: 0,
});

function sphere(r, seg = 32, rings = 20) { return new THREE.SphereGeometry(r, seg, rings); }

function addSoftLight(x, y, z, color, intensity, distance = 40) {
  const l = new THREE.PointLight(color, intensity, distance, 1.6);
  l.position.set(x, y, z);
  scene.add(l);
  return l;
}

// ---- organic material presets -------------------------------------------
// All share the generated flesh normal map at different scales, wet-patch
// roughness maps and a low rim emissive so silhouettes read against fog.
function organicMat(color, {
  rough = 0.55, roughMap = TEX.rough, normal = TEX.fleshN, nScale = 2.5,
  emissive = 0x2a070b, eInt = 0.35, env = 1.5, bump = 0.9, ...rest
} = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: rough, metalness: 0.03,
    roughnessMap: tiled(roughMap, nScale, nScale),
    normalMap: tiled(normal, nScale, nScale),
    normalScale: new THREE.Vector2(bump, bump),
    emissive: new THREE.Color(emissive), emissiveIntensity: eInt,
    envMapIntensity: env,
    ...rest,
  });
  return m;
}

// cheap additive glow sprite used instead of meshes for particles
let glowSpriteTex = null;
function glowTex() {
  if (glowSpriteTex) return glowSpriteTex;
  const c = makeCanvas(64), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  glowSpriteTex = new THREE.CanvasTexture(c);
  glowSpriteTex.colorSpace = THREE.SRGBColorSpace;
  return glowSpriteTex;
}
function glowPoints(count, color, size = 0.35, opacity = 0.9) {
  const pos = new Float32Array(count * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({
    color: new THREE.Color(color), size, map: glowTex(), transparent: true,
    opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  return new THREE.Points(g, m);
}

// Displace a cylinder radially with seamless noise so walls undulate instead of
// reading as a machined tube. Displacement runs on local x/z before Mesh scale.
function lumpyCylinder(rt, rb, h, radialSeg, heightSeg, amp, freq = 3, seed = 0, open = true) {
  const g = new THREE.CylinderGeometry(rt, rb, h, radialSeg, heightSeg, open);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ang = Math.atan2(v.z, v.x);
    const vy = v.y / h + 0.5;
    const n = vnoiseRound(ang, vy, freq, seed) - 0.5;
    const bulge = Math.sin(vy * Math.PI) * 0.6 + 0.4; // walls bow in the middle
    const s = 1 + n * amp * bulge;
    v.x *= s; v.z *= s;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Nudge sphere vertices along their normals for organic lumps (alveoli etc.)
function wrinklySphere(r, seg = 28, rings = 20, amp = 0.12, freq = 4, seed = 0) {
  const g = new THREE.SphereGeometry(r, seg, rings);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ang = Math.atan2(v.z, v.x);
    const lat = Math.asin(clamp(v.y / r, -1, 1));
    const n = vfbm(Math.cos(ang) * 0.5 + 0.5, Math.sin(ang) * 0.5 + 0.5 + lat * 0.6, freq, 4, seed) - 0.5;
    // fine creases on top of broad lumps
    const crease = Math.sin(ang * 7 + lat * 5 + seed) * Math.sin(lat * 9 - seed) * 0.5;
    const s = 1 + (n * 1.4 + crease * 0.35) * amp;
    v.multiplyScalar(s);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// rim + key lights shared by all scenes
const key = new THREE.DirectionalLight(0xffe9d2, 3.4);
key.position.set(4, 7, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0x5b7cff, 2.4);
rim.position.set(-6, 3, -7);
scene.add(rim);
scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x1a0a10, 1.7));

// ---------------------------------------------------------------- characters
function captainCell() {
  const g = new THREE.Group();

  // biconcave disc: two shallow spheres pinched at the centre
  const bodyMat = mat(0xd1262b, { roughness: 0.42, emissive: 0x2a0406, emissiveIntensity: 0.35 });
  const top = new THREE.Mesh(sphere(1, 48, 32), bodyMat);
  top.scale.set(1, 0.42, 1);
  top.position.y = 0.16;
  const bot = new THREE.Mesh(sphere(1, 48, 32), bodyMat);
  bot.scale.set(1, 0.42, 1);
  bot.position.y = -0.16;
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.16, 16, 64), mat(0xf04b52, { roughness: 0.5 }));
  rimRing.rotation.x = Math.PI / 2;
  g.add(top, bot, rimRing);

  // tiny arms
  const armMat = mat(0xd1262b, { roughness: 0.45 });
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.32, 6, 12), armMat);
    arm.position.set(s * 0.98, 0.05, 0);
    arm.rotation.z = s * 0.9;
    g.add(arm);
    const hand = new THREE.Mesh(sphere(0.1, 16, 12), armMat);
    hand.position.set(s * 1.16, -0.16, 0.02);
    g.add(hand);
  }

  // eyes
  const white = mat(0xfdfdff, { roughness: 0.3 });
  const pupil = mat(0x121018, { roughness: 0.2 });
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sphere(0.2, 24, 18), white);
    eye.position.set(s * 0.3, 0.14, 0.86);
    eye.scale.set(1, 1.15, 0.6);
    const p = new THREE.Mesh(sphere(0.105, 18, 14), pupil);
    p.position.set(s * 0.3 + 0.02 * s, 0.15, 1.0);
    p.scale.set(1, 1, 0.55);
    const glint = new THREE.Mesh(sphere(0.032, 12, 10), mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1.2 }));
    glint.position.set(s * 0.3 + 0.05, 0.21, 1.05);
    g.add(eye, p, glint);
    eyes.push(eye);
  }
  // brow line gives the cocky look
  for (const s of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.24, 4, 8), mat(0x5e0a0d));
    brow.position.set(s * 0.31, 0.37, 0.9);
    brow.rotation.z = s * -0.34;
    brow.rotation.x = -0.25;
    g.add(brow);
  }

  // captain hat: brim + crown + gold band
  const hatMat = mat(0x11204a, { roughness: 0.32, metalness: 0.15 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 40), hatMat);
  brim.position.set(0, 0.62, 0.02);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.34, 36), hatMat);
  crown.position.set(0, 0.8, 0.02);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.035, 8, 40), mat(0xf0b121, { metalness: 0.8, roughness: 0.25 }));
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 0.68, 0.02);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), mat(0xf7d67a, { metalness: 0.9, roughness: 0.2 }));
  badge.position.set(0, 0.82, 0.38);
  g.add(brim, crown, band, badge);

  g.userData = { eyes };
  return g;
}

function neurony() {
  const g = new THREE.Group();
  const bodyMat = mat(0xc79cf0, { roughness: 0.42, emissive: 0x3a1a5e, emissiveIntensity: 0.55 });
  const soma = new THREE.Mesh(sphere(0.62, 32, 24), bodyMat);
  soma.scale.set(1, 0.92, 1);
  g.add(soma);

  // dendrites: branching
  function branch(origin, dir, len, radius, depth) {
    const end = origin.clone().addScaledVector(dir, len);
    const tube = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len, 5, 10), bodyMat);
    tube.position.copy(origin).addScaledVector(dir, len / 2);
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(tube);
    if (depth > 0) {
      const kids = 2 + (depth % 2);
      for (let i = 0; i < kids; i++) {
        const a = (i / kids) * TAU + depth;
        const d = dir.clone()
          .add(new THREE.Vector3(Math.cos(a) * 0.55, Math.sin(a) * 0.42, Math.cos(a + 1) * 0.4))
          .normalize();
        branch(end, d, len * 0.62, radius * 0.68, depth - 1);
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.3;
    const d = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.85 + 0.25, Math.sin(a) * 0.5).normalize();
    branch(new THREE.Vector3(Math.cos(a) * 0.5, Math.sin(a) * 0.46, 0), d, 0.75, 0.115, 2);
  }

  // axon with myelin segments
  const axon = new THREE.Group();
  const dir = new THREE.Vector3(0, -0.72, 0.4).normalize();
  const len = 2.1;
  const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, len, 5, 10), bodyMat);
  core.position.copy(dir.clone().multiplyScalar(len / 2));
  core.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  axon.add(core);
  for (let i = 0; i < 4; i++) {
    const myelin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 18), mat(0xe6dcff, { roughness: 0.6 }));
    myelin.position.copy(dir.clone().multiplyScalar(0.3 + i * 0.45));
    myelin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    axon.add(myelin);
  }
  g.add(axon);

  // synapse bulbs at the axon tip
  const tip = dir.clone().multiplyScalar(len);
  const synapse = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const b = new THREE.Mesh(sphere(0.1, 14, 10), glowMat(0x7fe8ff, 2.4));
    b.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0);
    synapse.add(b);
  }
  synapse.position.copy(tip);
  g.add(synapse);

  // glasses
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x14161f, roughness: 0.25, metalness: 0.6 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xcfe4ff, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.42,
  });
  const eyeWhite = mat(0xfdfdff, { roughness: 0.25 });
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 8, 28), glassMat);
    rim.position.set(s * 0.24, 0.14, 0.58);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), lensMat);
    lens.position.set(s * 0.24, 0.14, 0.575);
    const eye = new THREE.Mesh(sphere(0.085, 20, 16), eyeWhite);
    eye.position.set(s * 0.24, 0.14, 0.52);
    eye.scale.set(1, 1, 0.6);
    const p = new THREE.Mesh(sphere(0.042, 14, 12), mat(0x0d0b12));
    p.position.set(s * 0.24, 0.14, 0.6);
    g.add(rim, lens, eye, p);
  }
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.2, 4, 8), glassMat);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.15, 0.58);
  g.add(bridge);

  // static sparks
  const sparks = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(sphere(0.028, 8, 6), glowMat(0x9ef0ff, 3.2));
    s.userData = { a: rnd(i) * TAU, r: 0.9 + rnd(i + 40) * 0.5, speed: 1.6 + rnd(i + 80) * 2.4, phase: rnd(i + 120) };
    g.add(s);
    sparks.push(s);
  }

  g.userData = { sparks, synapse, axon };
  return g;
}

function spike() {
  const g = new THREE.Group();
  const white = mat(0xf2f4ff, { roughness: 0.48, emissive: 0x1c2340, emissiveIntensity: 0.22 });
  const core = new THREE.Mesh(sphere(0.68, 36, 26), white);
  core.scale.set(1, 0.94, 1);
  g.add(core);

  // radial spikes
  const spikes = [];
  const N = 22;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU;
    const ph = Math.acos(1 - 2 * ((i + 0.5) / N));
    const d = new THREE.Vector3(
      Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.92, Math.sin(ph) * Math.sin(th)
    ).normalize();
    const l = 0.28 + rnd(i + 7) * 0.34;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.1, l, 10), white);
    cone.position.copy(d.clone().multiplyScalar(0.62 + l * 0.42));
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    g.add(cone);
    spikes.push(cone);
  }

  // eyes: drill-sergeant deadpan
  const eyeWhite = mat(0xffffff, { roughness: 0.28 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sphere(0.17, 22, 16), eyeWhite);
    eye.position.set(s * 0.26, 0.1, 0.6);
    eye.scale.set(1, 0.8, 0.5);
    const p = new THREE.Mesh(sphere(0.075, 16, 12), mat(0x101018));
    p.position.set(s * 0.26, 0.08, 0.71);
    g.add(eye, p);
  }
  // flat mouth
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.26, 4, 8), mat(0x2b2b3a));
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, -0.2, 0.62);
  g.add(mouth);

  // badge
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 26), mat(0xf0b121, { metalness: 0.85, roughness: 0.25 }));
  badge.rotation.x = Math.PI / 2;
  badge.position.set(-0.3, -0.36, 0.5);
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.06, 5), mat(0xfff1b8, { metalness: 0.9, roughness: 0.15 }));
  star.position.set(-0.3, -0.36, 0.53);
  g.add(badge, star);

  g.userData = { spikes, core };
  return g;
}

function theGerm() {
  const g = new THREE.Group();
  const green = mat(0x5fbb45, { roughness: 0.42, emissive: 0x14280c, emissiveIntensity: 0.4 });
  const rod = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.0, 12, 26), green);
  rod.rotation.z = 0.42;
  g.add(rod);
  // dimples
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(sphere(0.1, 12, 10), mat(0x3f8a2e, { roughness: 0.6 }));
    d.position.set(rnd(i) * 1.1 - 0.55, rnd(i + 20) * 0.7 - 0.35, 0.4);
    g.add(d);
  }
  // flagella
  const tailMat = mat(0x9be07a, { roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const pts = [];
    for (let j = 0; j <= 12; j++) {
      const u = j / 12;
      pts.push(new THREE.Vector3(-0.9 - u * 1.0, 0.05 + Math.sin(u * 7 + i * 2) * 0.18, -0.1 + Math.cos(u * 5 + i) * 0.14));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.022, 6, false), tailMat);
    g.add(tail);
  }
  // sneering eyes + brows
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sphere(0.16, 20, 16), mat(0xfffbe8, { roughness: 0.3 }));
    eye.position.set(s * 0.28, 0.2, 0.52);
    eye.scale.set(1, 0.75, 0.5);
    const p = new THREE.Mesh(sphere(0.068, 14, 12), mat(0x0b0b0b));
    p.position.set(s * 0.26, 0.18, 0.62);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.22, 4, 8), mat(0x2c5b1d));
    brow.position.set(s * 0.28, 0.36, 0.55);
    brow.rotation.z = s * 0.42;
    g.add(eye, p, brow);
  }
  // sneer
  const sneer = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 16, Math.PI * 0.9), mat(0x2c5b1d));
  sneer.position.set(0.04, -0.16, 0.58);
  sneer.rotation.z = 2.5;
  g.add(sneer);

  // tiny crown
  const crownMat = mat(0xe9b62c, { metalness: 0.75, roughness: 0.28 });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.1, 24), crownMat);
  ring.position.set(0.1, 0.62, 0.16);
  g.add(ring);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 8), crownMat);
    tip.position.set(0.1 + Math.cos(a) * 0.2, 0.74, 0.16 + Math.sin(a) * 0.2);
    g.add(tip);
  }

  g.userData = { tails: g.children.filter(c => c.geometry?.type === 'TubeGeometry') };
  return g;
}

// ---------------------------------------------------------------- sets
const CAP = captainCell();
const NEU = neurony();
const SPK = spike();
const GERM = theGerm();
for (const c of [CAP, NEU, SPK, GERM]) { c.visible = false; scene.add(c); }

// ---- translucent body (studio, opening + outro)
const bodyGroup = new THREE.Group();
{
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xcddfff, transparent: true, opacity: 0.3, roughness: 0.14, metalness: 0.15,
    normalMap: tiled(TEX.mosaic, 1.5, 1.5), normalScale: new THREE.Vector2(0.4, 0.4),
    emissive: 0x3a5aa8, emissiveIntensity: 0.9,
    side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2.0,
  });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x9dc4ff, wireframe: true, transparent: true, opacity: 0.45 });
  const body = new THREE.Group();
  const torso = new THREE.Mesh(sphere(1, 26, 20), shellMat);
  torso.scale.set(1.15, 1.9, 0.72);
  torso.position.y = 0.2;
  const head = new THREE.Mesh(sphere(0.55, 22, 18), shellMat);
  head.position.y = 2.45;
  const wTorso = new THREE.Mesh(torso.geometry, wireMat); wTorso.scale.copy(torso.scale); wTorso.position.copy(torso.position);
  const wHead = new THREE.Mesh(head.geometry, wireMat); wHead.position.copy(head.position);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.5, 8, 14), shellMat);
    arm.position.set(s * 1.35, 0.35, 0);
    arm.rotation.z = s * 0.28;
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.6, 8, 14), shellMat);
    leg.position.set(s * 0.5, -1.9, 0);
    leg.rotation.z = s * 0.05;
    body.add(arm, leg);
  }
  body.add(torso, head, wTorso, wHead);

  // glowing organs
  const heart = new THREE.Mesh(sphere(0.26, 24, 18), glowMat(0xff3b4a, 3.4));
  heart.position.set(0.12, 1.0, 0.22); heart.scale.set(1, 1.25, 0.9);
  const lungL = new THREE.Mesh(sphere(0.3, 20, 16), glowMat(0xff8fa3, 2.6));
  lungL.position.set(-0.42, 1.1, 0.05); lungL.scale.set(0.8, 1.5, 0.7);
  const lungR = lungL.clone(); lungR.position.x = 0.5;
  const brain = new THREE.Mesh(sphere(0.3, 20, 16), glowMat(0x7fb4ff, 3.0));
  brain.position.set(0, 2.45, 0.1); brain.scale.set(1.2, 0.85, 1.0);
  const gut = new THREE.Mesh(new THREE.TorusKnotGeometry(0.16, 0.055, 90, 10), glowMat(0xffb36b, 2.2));
  gut.position.set(0, 0.2, 0.16); gut.scale.set(1, 0.8, 0.5);
  body.add(heart, lungL, lungR, brain, gut);
  // soft red under-glow from the organs so the torso isn't a blue ghost
  const inner = new THREE.PointLight(0xff6a50, 5, 6, 1.3);
  inner.position.set(0.1, 0.8, 0.5);
  body.add(inner);
  body.userData = { heart, lungL, lungR, brain, gut, inner };
  bodyGroup.add(body);

  // drifting motes around the body for scale
  const motes = glowPoints(90, 0x8fb8ff, 0.06, 0.5);
  const mp = motes.geometry.attributes.position;
  bodyGroup.userData.motes = [];
  for (let i = 0; i < 90; i++) {
    const a = rnd(i + 1) * TAU, r = 2.2 + rnd(i + 3) * 6;
    const y = (rnd(i + 5) - 0.35) * 6;
    mp.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
    bodyGroup.userData.motes.push({ a, r, y, s: 0.1 + rnd(i + 7) * 0.2, ph: rnd(i + 9) * TAU });
  }
  mp.needsUpdate = true;
  bodyGroup.add(motes);
  bodyGroup.userData.motePoints = motes;
}
bodyGroup.visible = false;
scene.add(bodyGroup);

// ---- heart chamber set
const heartSet = new THREE.Group();
{
  // inner wall: lumpy, inward-facing, with veins glowing through the muscle
  const wall = organicMat(0xa8182a, {
    roughness: 0.5, side: THREE.BackSide,
    emissive: 0xff3a34, eInt: 0.85,
    emissiveMap: tiled(TEX.veins, 1, 3),
    normal: TEX.fleshN, nScale: 2,
    env: 2.0, bump: 1.3,
  });
  wall.emissiveMap.repeat.set(1, 3);
  const chamber = new THREE.Mesh(lumpyCylinder(8.6, 7.1, 14, 64, 28, 0.09, 3, 5), wall);
  chamber.position.y = 0;
  heartSet.add(chamber);

  // a darker outer muscular bulk behind the inner wall, so the rim is thick
  const outer = new THREE.Mesh(lumpyCylinder(9.4, 8.0, 14.4, 48, 16, 0.12, 2, 9), organicMat(0x6e0d18, {
    roughness: 0.62, side: THREE.BackSide, emissive: 0x1a0206, eInt: 0.5, env: 1.4,
  }));
  heartSet.add(outer);

  // trabeculae: irregular fleshy ridges arcing across the wall
  const muscle = organicMat(0xc73040, {
    roughness: 0.46, emissive: 0x5a0810, eInt: 0.6,
    normal: TEX.fleshN, nScale: 3, bump: 1.5, env: 1.8,
  });
  const ridgeMat = muscle.clone();
  const ridges = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const a = rnd(i + 3) * TAU;
    const h = (rnd(i + 17) - 0.5) * 10;
    const len = 1.2 + rnd(i + 29) * 3.4;
    const rr = 0.22 + rnd(i + 37) * 0.4;
    // arc the ridge around a portion of the wall
    const pts = [];
    for (let j = 0; j <= 6; j++) {
      const u = j / 6;
      const aa = a + (u - 0.5) * (0.5 + rnd(i + 41) * 0.8);
      const yy = h + Math.sin(u * Math.PI) * (0.6 + rnd(i + 43));
      const rad = 8.15 - Math.sin(u * Math.PI) * 0.22 + rnd(i + 47) * 0.12;
      pts.push(new THREE.Vector3(Math.cos(aa) * rad, yy, Math.sin(aa) * rad));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, rr, 8, false), ridgeMat);
    tube.userData = { phase: rnd(i + 53) * TAU, base: tube.scale.clone() };
    ridges.add(tube);
  }
  heartSet.add(ridges);

  // glowing current: additive sprites (cheap) instead of 220 meshes
  const current = new THREE.Group();
  const sparks = glowPoints(260, 0xff4433, 0.5, 0.95);
  const gold = glowPoints(70, 0xffc860, 0.42, 0.85);
  current.add(sparks, gold);
  const curData = [];
  for (let i = 0; i < 330; i++) {
    curData.push({
      a: rnd(i + 11) * TAU, r: 2.4 + rnd(i + 22) * 4.4,
      y: (rnd(i + 33) - 0.5) * 8, s: 1.2 + rnd(i + 44) * 1.6,
    });
  }
  current.userData = { curData, sparks, gold };
  heartSet.add(current);

  // warm bounce light inside the chamber
  const chamberGlow = new THREE.PointLight(0xff5a48, 12, 26, 1.5);
  chamberGlow.position.set(0, 1.2, 3);
  heartSet.add(chamberGlow);
  const chamberFill = new THREE.PointLight(0xff9a6a, 7, 30, 1.6);
  chamberFill.position.set(-4, -2, -5);
  heartSet.add(chamberFill);

  heartSet.userData = { current, chamber, ridges, chamberGlow };
}
heartSet.visible = false;
scene.add(heartSet);

// ---- alveoli field
const lungSet = new THREE.Group();
{
  // Opaque sacs: blended spheres were both a fill-rate nightmare at 1080x1920
  // and the reason the field read as pink haze. Solid tissue reads better.
  const balloonMat = new THREE.MeshStandardMaterial({
    color: 0xff7f92, roughness: 0.32,
    normalMap: tiled(TEX.alveoN, 3, 3), normalScale: new THREE.Vector2(2.0, 2.0),
    roughnessMap: tiled(TEX.rough, 3, 3),
    emissive: 0x8a1828, emissiveIntensity: 0.4,
    envMapIntensity: 2.0,
  });
  const alveoli = [];
  // shared wrinkle field baked into each sphere at build time (cheap: geometry
  // is rebuilt once, not per frame)
  const geos = [];
  for (let k = 0; k < 8; k++) geos.push(wrinklySphere(1, 30, 22, 0.12, 3 + (k % 3), k * 17));

  for (let i = 0; i < 110; i++) {
    const r = 0.5 + rnd(i) * 1.15;
    const b = new THREE.Mesh(geos[i % 8], balloonMat);
    b.scale.setScalar(r);
    const a = rnd(i + 5) * TAU, rad = 3 + rnd(i + 9) * 9;
    b.position.set(Math.cos(a) * rad, (rnd(i + 13) - 0.5) * 9, Math.sin(a) * rad - 3);
    b.rotation.set(rnd(i + 61) * TAU, rnd(i + 67) * TAU, rnd(i + 71) * TAU);
    b.userData = { base: b.position.clone(), phase: rnd(i + 21) * TAU, r, rot: b.rotation.clone() };
    lungSet.add(b);
    alveoli.push(b);
  }

  // fleshy lung floor behind the field so the void has a meaty back wall
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x8c2c40, roughness: 0.55,
    normalMap: tiled(TEX.fleshN, 4, 4), normalScale: new THREE.Vector2(1.6, 1.6),
    roughnessMap: tiled(TEX.rough, 4, 4),
    emissive: 0x2a0610, emissiveIntensity: 0.7, side: THREE.BackSide,
    envMapIntensity: 1.2,
  });
  const floor = new THREE.Mesh(new THREE.SphereGeometry(22, 32, 22), floorMat);
  floor.scale.set(1, 0.8, 1);
  lungSet.add(floor);

  // ducts: lumpy branches from a central trunk
  const ductMat = organicMat(0xd08795, {
    roughness: 0.42, normal: TEX.alveoN, nScale: 3, bump: 1.4,
    emissive: 0x3a1018, eInt: 0.5, env: 1.5,
  });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.3;
    const pts = [];
    for (let j = 0; j <= 4; j++) {
      const u = j / 4;
      pts.push(new THREE.Vector3(
        Math.cos(a + u * 0.7) * u * 7.5,
        -4.2 + u * 5.5 + Math.sin(u * 5 + i) * 0.5,
        Math.sin(a + u * 0.7) * u * 7.5 - 2));
    }
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.2 + rnd(i + 3) * 0.16, 9, false), ductMat);
    lungSet.add(tube);
  }

  // red capillary net on the floor for depth cues
  const capMat = new THREE.MeshBasicMaterial({
    map: tiled(TEX.veins, 5, 5), transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, color: 0xff4455, depthWrite: false,
  });
  const capNet = new THREE.Mesh(new THREE.SphereGeometry(21.5, 24, 18), capMat);
  capNet.scale.set(1, 0.8, 1);
  capNet.visible = false; // ponytail: full-screen additive add cost ~1s/frame; veins live on the floor map
  lungSet.add(capNet);

  // soft pink fill so the sacs have volume (two lights, not three)
  const lungGlow = new THREE.PointLight(0xff6f80, 60, 34, 1.3);
  lungGlow.position.set(0, 0.5, 2);
  lungSet.add(lungGlow);
  const lungFill = new THREE.PointLight(0xffd8c0, 30, 34, 1.4);
  lungFill.position.set(6, 6, 6);
  lungSet.add(lungFill);

  lungSet.userData = { alveoli, floor };
}
lungSet.visible = false;
scene.add(lungSet);

// ---- vessel highway
const vesselSet = new THREE.Group();
{
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3, -9, 26), new THREE.Vector3(2, -4, 14), new THREE.Vector3(-2, 0, 2),
    new THREE.Vector3(3, 3, -10), new THREE.Vector3(-1, 6, -22), new THREE.Vector3(2, 8, -34),
  ]);
  // endothelial lining: mosaic map + vein-ish emissive + wet normal detail
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xb42a38, roughness: 0.36, side: THREE.DoubleSide,
    map: tiled(TEX.mosaic, 2, 16),
    normalMap: tiled(TEX.alveoN, 3, 12), normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: tiled(TEX.rough, 3, 12),
    emissive: 0xff3d3d, emissiveIntensity: 0.22,
    emissiveMap: tiled(TEX.veins, 1, 6),
    envMapIntensity: 1.6,
  });
  const road = new THREE.Mesh(new THREE.TubeGeometry(path, 160, 5.2, 24, false), tubeMat);
  vesselSet.add(road);

  // dark outer sleeve → hides the tube's end rim; gives wall thickness
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x3e0910, roughness: 0.7, side: THREE.BackSide,
    normalMap: tiled(TEX.fleshN, 3, 10), normalScale: new THREE.Vector2(1.2, 1.2),
    emissive: 0x1c0206, emissiveIntensity: 0.5, envMapIntensity: 1.0,
  });
  const sleeve = new THREE.Mesh(new THREE.TubeGeometry(path, 80, 5.9, 20, false), sleeveMat);
  vesselSet.add(sleeve);

  // branching exits: lumpy stubs that actually connect to the tube surface
  const branchMat = organicMat(0x8c1622, {
    roughness: 0.5, side: THREE.DoubleSide, normal: TEX.fleshN, nScale: 3,
    bump: 1.2, emissive: 0x4a0810, eInt: 0.45, env: 1.4,
  });
  for (let i = 0; i < 8; i++) {
    const t = 0.12 + i * 0.1;
    const p = path.getPointAt(t);
    const tangent = path.getTangentAt(t);
    const a = (i % 2 ? 1 : -1) * (0.6 + rnd(i) * 0.7);
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.7, Math.sin(a + 1.2) * 0.4).normalize();
    dir.addScaledVector(tangent, 0.35).normalize();
    const pts = [
      p.clone().addScaledVector(dir, 4.6),
      p.clone().addScaledVector(dir, 8.5),
      p.clone().addScaledVector(dir, 12).add(new THREE.Vector3(rnd(i + 2) - 0.5, rnd(i + 4) - 0.5, rnd(i + 6) - 0.5).multiplyScalar(4)),
    ];
    const stub = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 1.9, 14, false), branchMat);
    vesselSet.add(stub);
  }

  // streaming cells: two glow point clouds rather than 320 meshes
  const stream = new THREE.Group();
  const reds = glowPoints(280, 0xff4a4a, 0.32, 0.95);
  const pale = glowPoints(90, 0xfff0c8, 0.26, 0.9);
  stream.add(reds, pale);
  const streamData = [];
  for (let i = 0; i < 370; i++) {
    streamData.push({
      t: rnd(i), off: new THREE.Vector3((rnd(i + 3) - .5) * 4.4, (rnd(i + 7) - .5) * 4.4, (rnd(i + 9) - .5) * 4.4),
      s: 0.02 + rnd(i + 13) * 0.05,
    });
  }
  stream.userData = { streamData, reds, pale };
  vesselSet.add(stream);

  // tissue silhouettes passing by
  const tissue = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(
      new THREE.CapsuleGeometry(1.1, 5, 10, 18),
      organicMat(0x7a1f2c, { roughness: 0.6, normal: TEX.fleshN, nScale: 3, emissive: 0x220610, eInt: 0.5 }));
    const t = (i / 8);
    const p = path.getPointAt(t);
    m.position.copy(p).add(new THREE.Vector3((i % 2 ? 1 : -1) * 6.4, -1 + rnd(i) * 2, 0));
    m.rotation.z = (i % 2 ? 1 : -1) * 1.35;
    tissue.add(m);
  }
  vesselSet.add(tissue);

  // vein webs baked into the sleeve material's emissive map instead of a
  // second additive tube shell (full-screen overdraw is the frame-time killer).

  // moving light down the tunnel
  const rideLight = new THREE.PointLight(0xff6a55, 22, 30, 1.4);
  vesselSet.add(rideLight);
  const fill = new THREE.PointLight(0xffb090, 8, 40, 1.6);
  fill.position.set(0, 8, 6);
  vesselSet.add(fill);

  vesselSet.userData = { path, stream, road, rideLight };
}
vesselSet.visible = false;
scene.add(vesselSet);

// ---- brain control room
const brainSet = new THREE.Group();
{
  // Unlit backdrop: guarantees a cool biological blue regardless of the warm
  // key light, and one draw call keeps the dense dome cheap.
  const bg = new THREE.Mesh(new THREE.SphereGeometry(30, 28, 18), new THREE.MeshBasicMaterial({
    map: tiled(TEX.cortex, 2, 1), color: 0x6f8fe8, side: THREE.BackSide,
  }));
  brainSet.add(bg);
  // cool vein sheen is baked into the cortex map instead of a second blended
  // full-screen shell (that shell cost ~1s/frame under SwiftShader).

  // glowing synapse web as a point cloud + a few bright anchors
  const web = new THREE.Group();
  const dots = glowPoints(180, 0x7fc4ff, 0.3, 0.9);
  const webData = [];
  for (let i = 0; i < 180; i++) {
    webData.push(new THREE.Vector3((rnd(i) - .5) * 26, (rnd(i + 7) - .5) * 16, -6 - rnd(i + 13) * 16));
  }
  web.add(dots);
  const anchors = [];
  for (let i = 0; i < 40; i++) {
    const n = new THREE.Mesh(sphere(0.09 + rnd(i + 17) * 0.12, 10, 8), glowMat(i % 3 ? 0x5fa8ff : 0xa9e6ff, 3.2));
    n.position.copy(webData[i]);
    web.add(n);
    anchors.push(n);
  }
  // faint connective filaments
  const linePos = [];
  for (let i = 0; i < 40; i++) {
    const a = webData[i];
    for (let k = 0; k < 2; k++) {
      const j = (i * 7 + k * 13 + 5) % 180;
      const b = webData[j];
      if (a.distanceTo(b) < 9) linePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(linePos), 3));
  web.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
    color: 0x4f86d8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false,
  })));
  brainSet.add(web);

  const deepBlue = new THREE.PointLight(0x4f7bff, 40, 50, 1.4);
  deepBlue.position.set(0, 4, -8);
  brainSet.add(deepBlue);
  const brainFill = new THREE.PointLight(0x9fc4ff, 22, 34, 1.5);
  brainFill.position.set(5, -3, 6);
  brainSet.add(brainFill);

  brainSet.userData = { web, dots, anchors, webData };
}
brainSet.visible = false;
scene.add(brainSet);

// ---- tissue (immune fight)
const tissueSet = new THREE.Group();
{
  // tissue wall gets a lumpy inner lining and a cool rim so the far side turns
  // away from the warm key (depth cue); DoubleSide so we see the inner lining.
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xe08a9a, roughness: 0.42, side: THREE.BackSide,
    map: tiled(TEX.mosaic, 3, 2),
    normalMap: tiled(TEX.fleshN, 3, 2), normalScale: new THREE.Vector2(1.8, 1.8),
    roughnessMap: tiled(TEX.rough, 3, 2),
    emissive: 0x6a1828, emissiveIntensity: 0.55,
    emissiveMap: tiled(TEX.veins, 2, 1),
    envMapIntensity: 1.7,
  });
  const wall = new THREE.Mesh(lumpyCylinder(11, 11, 16, 72, 24, 0.07, 3, 31), wallMat);
  tissueSet.add(wall);
  // back cap so the far end doesn't read as an open tube
  const capMat = wallMat.clone();
  capMat.side = THREE.FrontSide;
  capMat.map = tiled(TEX.mosaic, 2, 2);
  const backCap = new THREE.Mesh(new THREE.SphereGeometry(11, 40, 24, 0, TAU, 0, Math.PI / 2), capMat);
  backCap.rotation.x = Math.PI / 2;
  backCap.position.z = -9;
  tissueSet.add(backCap);

  // cell clumps: stacked wrinkled blobs, merged into fewer draw calls by hand
  const cellMat = organicMat(0xd98b98, {
    roughness: 0.38, normal: TEX.alveoN, nScale: 3, bump: 1.6,
    emissive: 0x5a1820, eInt: 0.5, env: 1.8,
  });
  const cells = new THREE.Group();
  const cellGeo = wrinklySphere(1, 22, 16, 0.16, 4, 9);
  for (let i = 0; i < 70; i++) {
    const a = rnd(i + 7) * TAU;
    const h = (rnd(i + 3) - .5) * 13;
    const r = 0.5 + rnd(i) * 0.45;
    const cell = new THREE.Mesh(cellGeo, cellMat);
    cell.scale.setScalar(r);
    cell.position.set(Math.cos(a) * 9.6, h, Math.sin(a) * 9.6);
    cell.rotation.set(rnd(i + 11) * TAU, rnd(i + 13) * TAU, rnd(i + 17) * TAU);
    cells.add(cell);
  }
  tissueSet.add(cells);

  // a second membrane layer inside the tube: more parallax, less flat wall.
  // Opaque (not blended) — depthWrite false on a filling cylinder is pure cost.
  const innerMembrane = new THREE.Mesh(lumpyCylinder(8.2, 8.2, 14, 48, 12, 0.1, 4, 77), new THREE.MeshStandardMaterial({
    color: 0x7d2c3c, roughness: 0.48, side: THREE.BackSide,
    normalMap: tiled(TEX.alveoN, 3, 2), normalScale: new THREE.Vector2(1.6, 1.6),
    roughnessMap: tiled(TEX.rough, 3, 2),
    emissive: 0x2a0810, emissiveIntensity: 0.5, envMapIntensity: 1.4,
  }));
  tissueSet.add(innerMembrane);

  // connective fibers: thin strands between wall and cells
  const fiberMat = new THREE.MeshStandardMaterial({
    color: 0xb05a6a, roughness: 0.6, emissive: 0x3a0810, emissiveIntensity: 0.5,
    normalMap: tiled(TEX.fleshN, 6, 6), normalScale: new THREE.Vector2(1.0, 1.0),
  });
  for (let i = 0; i < 18; i++) {
    const a = rnd(i + 31) * TAU, b = a + 0.5 + rnd(i + 37) * 1.2;
    const y0 = (rnd(i + 41) - .5) * 12, y1 = y0 + (rnd(i + 43) - .5) * 5;
    const pts = [
      new THREE.Vector3(Math.cos(a) * 10.6, y0, Math.sin(a) * 10.6),
      new THREE.Vector3(Math.cos((a + b) / 2) * 10.0 + (rnd(i + 47) - .5) * 1.5, (y0 + y1) / 2, Math.sin((a + b) / 2) * 10.0),
      new THREE.Vector3(Math.cos(b) * 10.6, y1, Math.sin(b) * 10.6),
    ];
    const f = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.06, 6, false), fiberMat);
    tissueSet.add(f);
  }

  // damage glow: a fleshy wound bed rather than a flat disc
  const wound = new THREE.Group();
  const bed = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), new THREE.MeshStandardMaterial({
    color: 0x3a0a14, roughness: 0.5, emissive: 0x58ff6a, emissiveIntensity: 0.42,
    emissiveMap: tiled(TEX.veins, 1, 1), normalMap: tiled(TEX.fleshN, 2, 2),
    normalScale: new THREE.Vector2(1.5, 1.5), transparent: true, opacity: 0.9,
  }));
  bed.position.z = 0.02;
  wound.add(bed);
  // ragged edge ring so the patch is not a clean circle
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const lump = new THREE.Mesh(wrinklySphere(1, 10, 8, 0.25, 3, i * 5), new THREE.MeshStandardMaterial({
      color: 0x6a1a28, roughness: 0.4, emissive: 0x2a0810, emissiveIntensity: 0.7,
      normalMap: tiled(TEX.fleshN, 3, 3), normalScale: new THREE.Vector2(1.4, 1.4),
      transparent: true, opacity: 0.85,
    }));
    const rr = 2.3 + rnd(i + 3) * 0.7;
    lump.scale.set(0.35 + rnd(i + 5) * 0.3, 0.25 + rnd(i + 7) * 0.2, 0.18);
    lump.position.set(Math.cos(a) * rr, Math.sin(a) * rr, 0.12 + rnd(i + 9) * 0.1);
    wound.add(lump);
  }
  const bleed = glowPoints(60, 0x66ff88, 0.5, 0.8);
  const bleedPos = bleed.geometry.attributes.position;
  for (let i = 0; i < 60; i++) {
    const a = rnd(i + 1) * TAU, r = Math.sqrt(rnd(i + 5)) * 2.2;
    bleedPos.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r, 0.1 + rnd(i + 9) * 0.4);
  }
  bleedPos.needsUpdate = true;
  wound.add(bleed);
  wound.position.set(0, 0, -10.4);
  tissueSet.add(wound);

  const woundLight = new THREE.PointLight(0x66ff88, 9, 20, 1.6);
  woundLight.position.set(0, 0, -7);
  tissueSet.add(woundLight);
  const tissueFill = new THREE.PointLight(0xffb0a0, 8, 30, 1.6);
  tissueFill.position.set(-4, 5, 4);
  tissueSet.add(tissueFill);

  tissueSet.userData = { cells, wound, woundLight, bleed };
}
tissueSet.visible = false;
scene.add(tissueSet);

// ---------------------------------------------------------------- timing
// Each shot: [start, end, set]
const SHOTS = [
  { t0: 0, t1: 8, set: 'studio', label: 'cold open' },
  { t0: 8, t1: 22, set: 'heart', label: 'launch bay' },
  { t0: 22, t1: 38, set: 'lung', label: 'alveoli' },
  { t0: 38, t1: 50, set: 'vessel', label: 'route 60000' },
  { t0: 50, t1: 64, set: 'brain', label: 'control room' },
  { t0: 64, t1: 80, set: 'tissue', label: 'invasion' },
  { t0: 80, t1: 90, set: 'outro', label: 'home again' },
];

function setFor(name) {
  return {
    studio: bodyGroup, outro: bodyGroup, heart: heartSet,
    lung: lungSet, vessel: vesselSet, brain: brainSet, tissue: tissueSet,
  }[name];
}

// ---------------------------------------------------------------- camera work
function applyCamera(setName, u, t) {
  // Tall frame: keep subjects centred and use vertical headroom for scale.
  camera.up.set(0, 1, 0);
  const shake = (amt, freq) => new THREE.Vector3(
    Math.sin(t * freq) * amt, Math.cos(t * freq * 1.3) * amt, 0);

  if (setName === 'studio' || setName === 'outro') {
    // orbit wide enough that the whole body fits the height
    const a = lerp(-0.55, 0.75, smooth(u)) + (setName === 'outro' ? 1.2 : 0);
    const rad = setName === 'outro' ? lerp(9.5, 17.0, easeOut(u)) : lerp(14.5, 8.5, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(2.4, 1.4, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(0, lerp(0.85, 0.45, smooth(u)), 0);
    if (setName === 'studio' && u > 0.74) {
      // dive into the chest
      const d = easeIn((u - 0.74) / 0.26);
      camera.position.lerp(new THREE.Vector3(0.25, 1.05, 1.6), d);
      camera.lookAt(0.1, 1.0, 0.2);
    }
  } else if (setName === 'heart') {
    // inside the chamber: pull back, stay low
    const a = lerp(-0.8, 0.6, smooth(u));
    const rad = lerp(7.0, 4.4, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.6, 0.1, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(0, -0.2, 0);
    camera.position.add(shake(0.07, 6.5));
  } else if (setName === 'lung') {
    const a = lerp(0.45, -0.45, smooth(u));
    const rad = lerp(9.0, 6.4, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.8, 0.5, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(0, 0.2, -2);
  } else if (setName === 'vessel') {
    const path = vesselSet.userData.path;
    const k = lerp(0.03, 0.14, smooth(u));
    const p = path.getPointAt(k);
    const ahead = path.getPointAt(Math.min(0.99, k + 0.04));
    // sit inside the tube, slightly below centre so the highway reads as a road
    camera.position.copy(p).add(new THREE.Vector3(0, -0.9 + Math.sin(u * 2.4) * 0.35, 0));
    camera.lookAt(ahead.x, ahead.y - 0.6, ahead.z);
    camera.position.add(shake(0.05, 9));
  } else if (setName === 'brain') {
    // back off so the whole neuron and its synapse fit
    const a = lerp(-0.45, 0.45, smooth(u));
    const rad = lerp(7.6, 5.6, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.2, 0.2, smooth(u)), Math.cos(a) * rad + 1.0);
    camera.lookAt(0, -0.35, 1.0);
  } else if (setName === 'tissue') {
    // wide enough to hold germ + neutrophil together
    const a = lerp(-0.5, 0.35, smooth(u));
    const rad = lerp(6.2, 5.0, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.1, 0.15, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(-0.35, -0.1, 2.0);
    camera.position.add(shake(0.06, 7.2));
  }
}

// ---------------------------------------------------------------- atmosphere
// per-set fog + bloom so each set has its own air
function applyAtmosphere(setName) {
  const A = {
    studio: { color: 0x0a0a14, near: 16, far: 55, bloom: 0.66, thr: 0.78 },
    outro: { color: 0x0d0a12, near: 18, far: 48, bloom: 0.66, thr: 0.78 },
    heart: { color: 0x2a060a, near: 8, far: 34, bloom: 0.95, thr: 0.62 },
    lung: { color: 0x2a0a12, near: 8, far: 36, bloom: 0.85, thr: 0.66 },
    vessel: { color: 0x2a0508, near: 10, far: 46, bloom: 0.95, thr: 0.6 },
    brain: { color: 0x060a24, near: 12, far: 58, bloom: 1.05, thr: 0.55 },
    tissue: { color: 0x240a10, near: 8, far: 38, bloom: 0.9, thr: 0.64 },
  }[setName] || { color: 0x0a0a14, near: 20, far: 70, bloom: 0.6, thr: 0.8 };
  scene.fog.color.setHex(A.color);
  scene.fog.near = A.near; scene.fog.far = A.far;
  scene.background.setHex(A.color);
  scene.environment = (setName === 'studio' || setName === 'outro') ? ENV_TEX : null;
  bloom.threshold = A.thr;
  bloom.radius = 0.75;
  return A.bloom;
}

// ---------------------------------------------------------------- per-frame update
function update(t) {
  // pick shot
  let shot = SHOTS[SHOTS.length - 1];
  for (const s of SHOTS) if (t >= s.t0 && t < s.t1) { shot = s; break; }
  const u = clamp((t - shot.t0) / (shot.t1 - shot.t0));
  const local = t - shot.t0;

  // show only the active set
  for (const s of [bodyGroup, heartSet, lungSet, vesselSet, brainSet, tissueSet]) s.visible = false;
  const active = setFor(shot.set);
  active.visible = true;
  for (const c of [CAP, NEU, SPK, GERM]) c.visible = false;

  // slow flash between scenes
  const cutFade = Math.min(smooth(local / 0.35), smooth((shot.t1 - t) / 0.35));
  const sceneBloom = applyAtmosphere(shot.set);
  bloom.strength = lerp(sceneBloom * 0.6, sceneBloom, cutFade);

  // ---------------- scene specifics
  if (shot.set === 'studio' || shot.set === 'outro') {
    const b = active.children[0];
    b.rotation.y += 0.0035;
    const pulse = 1 + Math.sin(t * 6.4) * 0.09;
    b.userData.heart.scale.setScalar(pulse);
    b.userData.heart.scale.y *= 1.25;
    const breath = 1 + Math.sin(t * 1.6) * 0.035;
    b.userData.lungL.scale.set(0.8 * breath, 1.5 * breath, 0.7 * breath);
    b.userData.lungR.scale.copy(b.userData.lungL.scale);
    b.userData.gut.rotation.z += 0.012;
    b.userData.brain.rotation.y -= 0.004;
    b.userData.inner.intensity = 4 + Math.sin(t * 6.4) * 1.6;

    // motes orbit slowly
    const mo = active.userData.motes, mp = active.userData.motePoints.geometry.attributes.position;
    if (mo) {
      mo.forEach((m, i) => {
        const a = m.a + t * m.s;
        mp.setXYZ(i, Math.cos(a) * m.r, m.y + Math.sin(t * 0.7 + m.ph) * 0.25, Math.sin(a) * m.r);
      });
      mp.needsUpdate = true;
    }

    // Captain Cell floats and tips hat in outro
    CAP.visible = true;
    const appear = shot.set === 'studio' ? smooth((u - 0.55) / 0.3) : 1;
    CAP.position.set(lerp(2.4, 1.15, smooth(u)), lerp(1.55, 1.02, smooth(u)), lerp(2.6, 1.5, smooth(u)));
    CAP.rotation.y = lerp(0.5, -0.35, smooth(u));
    CAP.scale.setScalar(lerp(0.001, 0.44, Math.max(appear, 0.001)));
    CAP.position.y += Math.sin(t * 2.2) * 0.05;

    bodyGroup.children[0].scale.setScalar(1);
  }

  if (shot.set === 'heart') {
    const cur = active.userData.current;
    const squeeze = 1 + Math.sin(t * 5.6) * 0.055;
    active.userData.chamber.scale.set(squeeze, 1, squeeze);
    // trabeculae flex with the beat
    active.userData.ridges.children.forEach((c, i) => {
      const k = 1 + Math.sin(t * 5.6 + i * 0.9) * 0.05;
      c.scale.setScalar(k);
    });
    active.userData.chamberGlow.intensity = 10 + Math.sin(t * 5.6) * 3.5;
    const { curData, sparks, gold } = cur.userData;
    const setCloud = (pts, list, size, seedA) => {
      const p = pts.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const d = list[i];
        const ang = d.a + t * d.s * 0.55;
        const yw = ((d.y + t * d.s * 1.1 + 9 + seedA) % 18) - 9;
        p.setXYZ(i, Math.cos(ang) * d.r, yw, Math.sin(ang) * d.r);
      }
      p.needsUpdate = true;
      pts.material.size = size * (1 + Math.sin(t * 5.6) * 0.12);
    };
    setCloud(sparks, curData, 0.5, 0);
    setCloud(gold, curData.slice(260), 0.42, 3);

    // Captain Cell surfs the current
    CAP.visible = true;
    const cyc = (local * 0.42) % 1;
    const ang = lerp(-1.0, 1.4, cyc);
    const rad = lerp(7.4, 4.4, cyc);
    CAP.position.set(Math.cos(ang) * rad, lerp(2.8, -1.4, cyc), Math.sin(ang) * rad);
    CAP.rotation.y = -ang + Math.PI / 2;
    CAP.rotation.z = Math.sin(t * 3.2) * 0.12;
    CAP.scale.setScalar(0.5);
  }

  if (shot.set === 'lung') {
    const alveoli = active.userData.alveoli;
    alveoli.forEach((b, i) => {
      const { base, phase, rot } = b.userData;
      const br = 1 + Math.sin(t * 1.9 + phase) * 0.09;
      b.scale.setScalar(b.userData.r * br);
      b.position.copy(base).add(new THREE.Vector3(0, Math.sin(t * 0.9 + phase) * 0.12, 0));
      b.rotation.y = rot.y + Math.sin(t * 0.7 + phase) * 0.12;
    });

    // O2 / CO2 molecule exchange around Captain Cell
    CAP.visible = true;
    CAP.position.set(lerp(-0.6, 0.5, smooth(u)), Math.sin(local * 1.4) * 0.18, 3.0);
    CAP.rotation.y = lerp(-0.6, 0.4, smooth(u));
    CAP.scale.setScalar(0.55);
    const exchange = active.userData.exchange || (active.userData.exchange = (() => {
      const g = new THREE.Group();
      for (let i = 0; i < 26; i++) {
        const m = new THREE.Mesh(sphere(0.075, 10, 8), glowMat(i % 2 ? 0x58b4ff : 0x9a97a8, 2.2));
        m.userData = { phase: rnd(i) * TAU, side: i % 2, o: rnd(i + 31) };
        g.add(m);
      }
      active.add(g);
      return g;
    })());
    exchange.children.forEach(m => {
      const { phase, side, o } = m.userData;
      const c = (local * 0.55 + o) % 1;
      const dir = side ? 1 : -1;
      const rad = lerp(2.2, 0.55, dir > 0 ? c : 1 - c);
      const ang = phase + local * 0.9;
      m.position.set(CAP.position.x + Math.cos(ang) * rad, CAP.position.y + Math.sin(ang * 1.3) * rad * 0.7, CAP.position.z + Math.sin(ang) * rad);
      m.scale.setScalar(clamp(Math.sin(c * Math.PI) * 2));
    });
  }

  if (shot.set === 'vessel') {
    const { stream, path } = active.userData;
    const { streamData, reds, pale } = stream.userData;
    const fillCloud = (pts, from, to) => {
      const p = pts.geometry.attributes.position;
      for (let n = from; n < to; n++) {
        const d = streamData[n];
        const k = (d.t + local * d.s) % 1;
        const pos = path.getPointAt(k);
        p.setXYZ(n - from, pos.x + d.off.x, pos.y + d.off.y, pos.z + d.off.z);
      }
      p.needsUpdate = true;
    };
    fillCloud(reds, 0, 280);
    fillCloud(pale, 280, 370);

    // ride light follows the camera down the tunnel
    active.userData.rideLight.position.copy(camera.position).add(new THREE.Vector3(0, 2, -3));
    active.userData.rideLight.intensity = 20 + Math.sin(local * 8) * 6;

    CAP.visible = true;
    // Captain Cell rides ahead of the camera
    const camT = lerp(0.02, 0.16, smooth(u)) + 0.025;
    const p = path.getPointAt(clamp(camT, 0, 0.99));
    CAP.position.set(p.x + Math.sin(local * 2.1) * 2.1, p.y + 0.5 + Math.cos(local * 1.7) * 0.4, p.z);
    CAP.rotation.y = Math.atan2(
      path.getPointAt(clamp(camT + 0.01, 0, 1)).x - p.x,
      path.getPointAt(clamp(camT + 0.01, 0, 1)).z - p.z) + Math.PI;
    CAP.rotation.z = Math.sin(local * 2.6) * 0.16;
    CAP.scale.setScalar(0.42);
  }

  if (shot.set === 'brain') {
    const { web, dots, anchors, webData } = active.userData;
    anchors.forEach((n, i) => {
      const s = 0.7 + Math.sin(t * 5 + i * 1.7) * 0.4;
      n.scale.setScalar(Math.max(0.2, s));
    });
    // drift the point cloud briefly so the web shimmers
    const dp = dots.geometry.attributes.position;
    for (let i = 0; i < dp.count; i++) {
      const base = webData[i];
      dp.setXYZ(i,
        base.x + Math.sin(t * 0.6 + i) * 0.25,
        base.y + Math.cos(t * 0.5 + i * 1.3) * 0.25,
        base.z + Math.sin(t * 0.4 + i * 2.1) * 0.25);
    }
    dp.needsUpdate = true;

    NEU.visible = true;
    NEU.position.set(lerp(-0.25, 0.2, smooth(u)), lerp(-0.9, -0.5, smooth(u)), 0.8);
    NEU.rotation.y = lerp(0.3, -0.25, smooth(u));
    NEU.scale.setScalar(1.45);
    const { sparks, synapse } = NEU.userData;
    sparks.forEach((s, i) => {
      const d = s.userData;
      const a = d.a + t * d.speed;
      s.position.set(
        Math.cos(a) * d.r * 1.1, Math.sin(a * 1.3) * d.r * 0.8 + 0.3, Math.sin(a) * d.r * 0.7);
      s.scale.setScalar(Math.max(0.2, Math.sin(t * 9 + d.phase * 6.28) * 1.2));
    });
    synapse.children.forEach((b, i) => {
      b.scale.setScalar(0.6 + Math.sin(t * 6 + i) * 0.5);
    });

    // signal racing down the axon
    const pulse = active.userData.pulse || (active.userData.pulse = (() => {
      const m = new THREE.Mesh(sphere(0.13, 14, 10), glowMat(0xbff4ff, 4.0));
      active.add(m); return m;
    })());
    const k = (local / 2.4) % 1;
    const start = NEU.position.clone().add(new THREE.Vector3(0, -0.1, 0.3));
    const dir = new THREE.Vector3(0, -0.72, 0.4).normalize();
    pulse.position.copy(start).addScaledVector(dir, k * 2.1);
    pulse.scale.setScalar(0.7 + Math.sin(k * Math.PI) * 0.8);
  }

  if (shot.set === 'tissue') {
    const { wound, woundLight, bleed } = active.userData;
    const hack = 1 + Math.sin(t * 9) * 0.12;
    wound.scale.setScalar(hack);
    woundLight.intensity = 8 + Math.sin(t * 9) * 3;
    bleed.material.opacity = 0.55 + Math.sin(t * 8.2) * 0.25;

    // Portrait framing leaves ~27 deg of horizontal FOV, so both actors must
    // stay close to the view axis. Germ sits just left of centre, near the lens.
    GERM.visible = true;
    const gIn = smooth(local / 1.2);
    const germPos = new THREE.Vector3(lerp(-2.1, -1.0, easeOut(gIn)), -0.15 + Math.sin(local * 3.4) * 0.1, lerp(3.2, 2.2, gIn));
    GERM.position.copy(germPos);
    GERM.rotation.y = -0.9;
    GERM.rotation.z = Math.sin(local * 5.1) * 0.16;
    GERM.scale.setScalar(0.85);

    // Spike slides in from the right and engulfs
    SPK.visible = true;
    const sIn = smooth((local - 1.4) / 2.2);
    const engulf = smooth((local - 4.0) / 1.6);
    const from = new THREE.Vector3(2.6, 0.9, 3.4);
    const to = new THREE.Vector3(germPos.x + 0.55, germPos.y + 0.05, germPos.z + 0.15);
    const target = from.clone().lerp(to, sIn);
    const wobble = new THREE.Vector3(Math.sin(local * 4) * 0.25, Math.cos(local * 3.2) * 0.2, 0);
    SPK.position.copy(target).add(wobble);
    SPK.rotation.y = lerp(2.6, 0.6, sIn);
    SPK.rotation.z = Math.sin(local * 3) * 0.2;
    const swell = 1 + engulf * 0.3;
    SPK.scale.setScalar(lerp(0.52, 0.62, sIn) * swell);
    SPK.userData.spikes.forEach((c, i) => {
      const base = 0.62 + 0.42;
      c.position.copy(c.position.clone().normalize().multiplyScalar(base + Math.sin(t * 6 + i) * 0.02 + engulf * 0.12));
    });
    // germ shrinks as it gets engulfed
    GERM.scale.setScalar(lerp(0.85, 0.3, engulf));
    GERM.position.x = lerp(germPos.x, SPK.position.x - 0.15, engulf);
    GERM.position.y = lerp(germPos.y, SPK.position.y, engulf);
  }
}

// ---------------------------------------------------------------- captions
const capEl = document.createElement('div');
capEl.style.cssText = `
  position:fixed;left:0;right:0;bottom:330px;text-align:center;
  font-family:"DejaVu Sans",Arial,sans-serif;font-weight:bold;
  font-size:52px;letter-spacing:.4px;color:#fff;
  text-shadow:0 4px 18px rgba(0,0,0,.9),0 0 4px rgba(0,0,0,.95);
  pointer-events:none;padding:0 70px;line-height:1.24;`;
document.body.appendChild(capEl);

const TITLE = document.createElement('div');
TITLE.style.cssText = `
  position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
  font-family:"DejaVu Sans",Arial,sans-serif;font-weight:bold;color:#e8382f;
  background:rgba(10,6,8,.0);opacity:0;pointer-events:none;`;
TITLE.innerHTML = `<div style="font-size:126px;letter-spacing:4px;text-align:center;line-height:1.06;">INSIDE<br>YOU</div>
  <div style="font-size:30px;color:#f2e6cf;letter-spacing:4px;margin-top:22px;text-align:center;padding:0 80px;">A TOUR IN 37 TRILLION STEPS</div>`;
document.body.appendChild(TITLE);

// caption lines per shot, with the word timing approximated evenly
const CAPTIONS = [
  { t0: 0.4, t1: 7.8, text: 'Thirty-seven trillion cells. I’m one of them.' },
  { t0: 8.4, t1: 21.6, text: 'Welcome to the engine room. Five litres a minute.' },
  { t0: 22.4, t1: 37.6, text: 'Oxygen in, carbon dioxide out. Three hundred million balloons.' },
  { t0: 38.4, t1: 49.6, text: 'Sixty thousand miles of road. Two and a half laps around Earth.' },
  { t0: 50.4, t1: 63.6, text: 'Every thought you have? Me, firing a few hundred times a second.' },
  { t0: 64.4, t1: 79.6, text: 'Littering in the body. Big mistake, pal.' },
  { t0: 80.4, t1: 86.2, text: 'Every cell, doing its job. I’m just the tour guide.' },
];

function updateCaption(t) {
  const cap = CAPTIONS.find(c => t >= c.t0 && t <= c.t1);
  capEl.textContent = cap ? cap.text : '';
  capEl.style.opacity = cap ? 1 : 0;
  const titleIn = smooth((t - 86.2) / 1.1) * smooth((89.9 - t) / 0.9);
  TITLE.style.opacity = titleIn.toFixed(3);
}

// ---------------------------------------------------------------- API for renderer
window.__scene = scene; window.__dbg = { CAP, NEU, SPK, GERM };
window.REEL = {
  fps: FPS,
  totalFrames: TOTAL_FRAMES,
  duration: DURATION,
  renderFrame(i) {
    const t = i / FPS;
    update(t);
    applyCamera(currentSetName(t), (t - shotOf(t).t0) / (shotOf(t).t1 - shotOf(t).t0), t);
    updateCaption(t);
    composer.render();
  },
  grab() {
    return renderer.domElement.toDataURL('image/jpeg', 0.95);
  },
  grabPng() {
    return renderer.domElement.toDataURL('image/png');
  },
  ready: false,
};

function shotOf(t) {
  for (const s of SHOTS) if (t >= s.t0 && t < s.t1) return s;
  return SHOTS[SHOTS.length - 1];
}
function currentSetName(t) { return shotOf(t).set; }

// render frame 0 once so the canvas has content, then flag ready
window.REEL.renderFrame(0);
window.REEL.ready = true;
console.log('REEL ready', TOTAL_FRAMES, 'frames');
