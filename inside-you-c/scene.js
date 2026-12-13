// INSIDE YOU — procedural 3D anatomy short. 1080x1920, 24 fps, 90 s.
// Art direction: STYLIZED PIXAR — bold saturated colour blocking, rounded
// silhouettes, warm key + cool bounce, soft shadows, squash-and-stretch.
// Everything is procedural: no external assets, no new dependencies.
//
// window.REEL.renderFrame(i) renders frame i. Do not change that API.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 1080, H = 1920, FPS = 24, DURATION = 90.0;
const TOTAL_FRAMES = Math.round(DURATION * FPS);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0a14);
scene.fog = new THREE.Fog(0x0b0a14, 40, 130);

const camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 400);

// generated studio environment for soft specular response
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.7, 0.85);
composer.addPass(bloom);

// gentle vignette + saturation lift — keeps the eye on the hero
const gradePass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    vignette: { value: 0.42 },
    sat: { value: 1.12 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette; uniform float sat; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      c.rgb = mix(vec3(l), c.rgb, sat);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.25, length(d * vec2(0.85,1.0)));
      c.rgb *= mix(1.0 - vignette, 1.0, v);
      gl_FragColor = c;
    }`,
});
composer.addPass(gradePass);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
const easeIn = t => Math.pow(clamp(t), 2.4);

// deterministic pseudo-random so frames repeat exactly
const rnd = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

function sphere(r, seg = 32, rings = 24) { return new THREE.SphereGeometry(r, seg, rings); }
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.55, metalness: 0.02, ...opts });
}
const glowMat = (c, intensity = 1.6) => new THREE.MeshStandardMaterial({
  color: new THREE.Color(c), emissive: new THREE.Color(c), emissiveIntensity: intensity,
  roughness: 0.9, metalness: 0,
});

// ---------------------------------------------------------------- procedural textures
// Generated once at load on 2D canvases with a seeded LCG: deterministic.
function seeded(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

// value field of (u,v) in tileable [0,1) space
function noiseField(freq, octaves, seed, contrast = 1) {
  const R = seeded(seed);
  const grids = [];
  for (let o = 0; o < octaves; o++) {
    const n = Math.max(2, Math.round(freq * Math.pow(2, o)));
    const g = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) g[i] = R();
    grids.push({ n, g });
  }
  const sample = (g, n, x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    const at = (i, j) => g[((j % n + n) % n) * n + ((i % n + n) % n)];
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), sx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), sx), sy);
  };
  return (u, v) => {
    let val = 0, amp = 1, norm = 0;
    for (let o = 0; o < octaves; o++) {
      const { n, g } = grids[o];
      val += sample(g, n, u * n, v * n) * amp; norm += amp; amp *= 0.5;
    }
    return Math.pow(val / norm, contrast);
  };
}

// grey canvas from a height field — used as roughness / colour grime
function greyTexture(size, field, lo, hi) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = field(x / size, y / size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = Math.round(lerp(lo, hi, H[y * size + x]));
      const k = (y * size + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = px;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4; tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

// tangent-space normal map from a tileable height field
function normalTexture(size, field, strength) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  // sample the (expensive) field once into a wrapped float grid
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = field(x / size, y / size);
  const h = (x, y) => H[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const k = (y * size + x) * 4;
      img.data[k] = (nx * 0.5 + 0.5) * 255;
      img.data[k + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[k + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const TEX = {};
{
  const fleshH = noiseField(5, 3, 11, 1.3);
  TEX.fleshNormal = normalTexture(128, fleshH, 2.6);
  TEX.fleshRough = greyTexture(128, noiseField(6, 3, 21, 0.9), 130, 225);
  TEX.fleshTint = greyTexture(128, noiseField(3, 3, 31, 1), 200, 255);
  // vessel road: lengthwise ribs + speckle
  const rib = (u, v) => (Math.sin(u * TAU * 6) * 0.5 + 0.5) * 0.6 + noiseField(8, 3, 41)(u, v) * 0.4;
  TEX.ribNormal = normalTexture(128, rib, 2.0);
  TEX.roadRough = greyTexture(128, noiseField(10, 3, 51, 1), 130, 235);
  // meaty tissue wall: big soft lumps
  TEX.tissueNormal = normalTexture(128, noiseField(4, 4, 61, 1.1), 3.2);
  TEX.tissueTint = greyTexture(128, noiseField(5, 3, 71, 1), 185, 255);
}

// soft radial glow sprite (additive), for poster-style backdrops and rims
function radialSprite(color, size = 256, inner = 0.12, power = 2.2) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * inner, size / 2, size / 2, size / 2);
  const col = new THREE.Color(color);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    g.addColorStop(t, `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},${(1 - t) ** power})`);
  }
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------- lighting rigs
const keyLight = new THREE.DirectionalLight(0xffe2bd, 3.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(512, 512);
keyLight.shadow.camera.near = 1; keyLight.shadow.camera.far = 70;
keyLight.shadow.camera.left = -16; keyLight.shadow.camera.right = 16;
keyLight.shadow.camera.top = 20; keyLight.shadow.camera.bottom = -20;
keyLight.shadow.bias = -0.002;
keyLight.shadow.radius = 3;
scene.add(keyLight, keyLight.target);

const rimLight = new THREE.DirectionalLight(0x5b7cff, 3.0);
scene.add(rimLight, rimLight.target);

const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x2a0f16, 1.25);
scene.add(hemi);

const accentA = new THREE.PointLight(0xff7a4d, 26, 44, 1.7);
const accentB = new THREE.PointLight(0x4fc3ff, 30, 50, 1.7);
scene.add(accentA, accentB);

// spotlight that travels with whichever character is the hero of the shot
const heroLight = new THREE.PointLight(0xfff1dc, 0, 18, 2);
scene.add(heroLight);
const heroFill = new THREE.PointLight(0x7fb0ff, 0, 20, 2);
scene.add(heroFill);

// Per-shot palette: warm key (front-upper-right) + cool bounce behind.
function lightRig(shot, u) {
  let kp = [6, 9, 7], kc = 0xffe2bd, ki = 3.2;
  let rp = [-7, 4, -8], rc = 0x5b7cff, ri = 3.0;
  let cA = 0xff8a52, iA = 16, pA = [4, -2, 4];
  let cB = 0x53b8ff, iB = 18, pB = [-5, 2, -3];
  let sky = 0xbcd4ff, ground = 0x2a0f16, hi = 1.2;

  if (shot === 'heart') {
    kp = [-6, 7, 6]; kc = 0xffc27a; ki = 3.0;
    rp = [7, 2, -6]; rc = 0x9a6bff; ri = 3.4;
    cA = 0xff5a3c; iA = 22; pA = [3, 1, 3];
    cB = 0xff2f6d; iB = 26; pB = [-4, -2, -2];
    sky = 0xffcfae; ground = 0x3a0710; hi = 1.05;
  } else if (shot === 'lung') {
    kp = [5, 8, 8]; kc = 0xfff0d6; ki = 3.4;
    rp = [-6, 5, -7]; rc = 0x8fd0ff; ri = 2.8;
    cA = 0xffa6b8; iA = 16; pA = [4, 1, 3];
    cB = 0x6fe0ff; iB = 20; pB = [-5, -1, 2];
    sky = 0xd6ecff; ground = 0x4a1622; hi = 1.35;
  } else if (shot === 'vessel') {
    kp = [4, 9, 5]; kc = 0xffd9a8; ki = 2.8;
    rp = [-5, 3, -6]; rc = 0x5aa8ff; ri = 3.2;
    cA = 0xffa03c; iA = 18; pA = [3, 2, 2];
    cB = 0x46e0ff; iB = 22; pB = [-3, -2, 4];
    sky = 0xffd0b0; ground = 0x2e0608; hi = 1.0;
  } else if (shot === 'brain') {
    kp = [5, 7, 7]; kc = 0xffe6c8; ki = 2.9;
    rp = [-6, 6, -8]; rc = 0x6fa0ff; ri = 3.4;
    cA = 0xff9a5c; iA = 14; pA = [4, 2, 3];
    cB = 0x4fc0ff; iB = 28; pB = [-4, 2, 2];
    sky = 0xa8c6ff; ground = 0x141a3e; hi = 1.2;
  } else if (shot === 'tissue') {
    kp = [5, 8, 6]; kc = 0xfff2d8; ki = 3.3;
    rp = [-6, 3, -7]; rc = 0x71c8ff; ri = 3.0;
    cA = 0xff7f94; iA = 18; pA = [3, 1, 2];
    cB = 0x64ff9a; iB = 20; pB = [-3, 0, 2];
    sky = 0xffd8de; ground = 0x361018; hi = 1.25;
  }

  keyLight.position.set(kp[0], kp[1], kp[2]);
  keyLight.color.setHex(kc); keyLight.intensity = ki;
  rimLight.position.set(rp[0], rp[1], rp[2]);
  rimLight.color.setHex(rc); rimLight.intensity = ri;
  accentA.position.set(pA[0], pA[1], pA[2]); accentA.color.setHex(cA); accentA.intensity = iA;
  accentB.position.set(pB[0], pB[1], pB[2]); accentB.color.setHex(cB); accentB.intensity = iB;
  hemi.color.setHex(sky); hemi.groundColor.setHex(ground); hemi.intensity = hi;

  accentA.position.x += Math.sin(u * 2.1) * 1.2;
  accentB.position.y += Math.cos(u * 1.7) * 1.0;
}

// ---------------------------------------------------------------- characters
function markChar(g) { g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } }); }

function captainCell() {
  const g = new THREE.Group();

  // bold red biconcave disc — two shallow domes joined by a fat rim torus
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe0242c, roughness: 0.38, metalness: 0.0,
    emissive: 0x3d0507, emissiveIntensity: 0.5,
    normalMap: TEX.fleshNormal, normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const top = new THREE.Mesh(sphere(1, 48, 32), bodyMat);
  top.scale.set(1, 0.44, 1); top.position.y = 0.15;
  const bot = new THREE.Mesh(sphere(1, 48, 32), bodyMat);
  bot.scale.set(1, 0.44, 1); bot.position.y = -0.15;
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.2, 20, 64),
    new THREE.MeshStandardMaterial({ color: 0xf5484f, roughness: 0.34, emissive: 0x4a080b, emissiveIntensity: 0.45 }));
  rimRing.rotation.x = Math.PI / 2;
  g.add(top, bot, rimRing);

  // chunky arms with mitten hands
  const armMat = new THREE.MeshStandardMaterial({ color: 0xe0242c, roughness: 0.4, emissive: 0x300406, emissiveIntensity: 0.4 });
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.3, 8, 16), armMat);
    arm.position.set(s * 0.96, 0.02, 0.06); arm.rotation.z = s * 0.95;
    g.add(arm);
    const hand = new THREE.Mesh(sphere(0.155, 20, 16), armMat);
    hand.position.set(s * 1.18, -0.2, 0.1); hand.scale.set(1, 0.9, 1);
    g.add(hand);
  }

  // big appealing eyes
  const white = new THREE.MeshStandardMaterial({ color: 0xfdfdff, roughness: 0.22 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x0d0b14, roughness: 0.14 });
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sphere(0.25, 28, 22), white);
    eye.position.set(s * 0.33, 0.16, 0.83); eye.scale.set(0.92, 1.12, 0.75);
    const p = new THREE.Mesh(sphere(0.125, 20, 16), pupil);
    p.position.set(s * 0.35, 0.17, 0.99); p.scale.set(1, 1.05, 0.6);
    const glint = new THREE.Mesh(sphere(0.045, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.4 }));
    glint.position.set(s * 0.3, 0.25, 1.06);
    const glint2 = new THREE.Mesh(sphere(0.022, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.0 }));
    glint2.position.set(s * 0.42, 0.12, 1.04);
    g.add(eye, p, glint, glint2);
    eyes.push(eye);
  }
  // cocky asymmetric brow
  const browMat = new THREE.MeshStandardMaterial({ color: 0x4c0709, roughness: 0.5 });
  const browL = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.24, 6, 10), browMat);
  browL.position.set(-0.33, 0.42, 0.86); browL.rotation.z = -0.38; browL.rotation.x = -0.3;
  const browR = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.19, 6, 10), browMat);
  browR.position.set(0.33, 0.46, 0.86); browR.rotation.z = 0.28; browR.rotation.x = -0.3;
  g.add(browL, browR);

  // cocky one-sided smile
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 8, 20, Math.PI * 0.72),
    new THREE.MeshStandardMaterial({ color: 0x5c0a0d, roughness: 0.5 }));
  smile.position.set(0.07, -0.24, 0.9); smile.rotation.z = Math.PI + 0.55; smile.rotation.x = -0.2;
  g.add(smile);

  // captain hat, oversized for charm
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x152258, roughness: 0.26, metalness: 0.1 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 48), hatMat);
  brim.position.set(0, 0.68, 0.02);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.43, 0.36, 40), hatMat);
  crown.position.set(0, 0.87, 0.02);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.045, 10, 48),
    new THREE.MeshStandardMaterial({ color: 0xf5bb27, metalness: 0.85, roughness: 0.2 }));
  band.rotation.x = Math.PI / 2; band.position.set(0, 0.73, 0.02);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, metalness: 0.9, roughness: 0.16, emissive: 0x4a3200, emissiveIntensity: 0.4 }));
  badge.position.set(0, 0.88, 0.44);
  g.add(brim, crown, band, badge);

  g.userData = { eyes };
  markChar(g);
  return g;
}

function neurony() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xb688ee, roughness: 0.38, emissive: 0x4a1e80, emissiveIntensity: 0.55,
    normalMap: TEX.fleshNormal, normalScale: new THREE.Vector2(0.25, 0.25),
  });
  const soma = new THREE.Mesh(sphere(0.66, 40, 28), bodyMat);
  soma.scale.set(1, 0.94, 1);
  g.add(soma);

  function branch(origin, dir, len, radius, depth) {
    const end = origin.clone().addScaledVector(dir, len);
    const tube = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len, 8, 16), bodyMat);
    tube.position.copy(origin).addScaledVector(dir, len / 2);
    tube.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
    g.add(tube);
    if (depth > 0) {
      const kids = 2 + (depth % 2);
      for (let i = 0; i < kids; i++) {
        const a = (i / kids) * TAU + depth;
        const d = dir.clone().add(V(Math.cos(a) * 0.55, Math.sin(a) * 0.45, Math.cos(a + 1) * 0.4)).normalize();
        branch(end, d, len * 0.62, radius * 0.7, depth - 1);
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.3;
    const d = V(Math.cos(a), Math.sin(a) * 0.85 + 0.25, Math.sin(a) * 0.5).normalize();
    branch(V(Math.cos(a) * 0.5, Math.sin(a) * 0.46, 0), d, 0.8, 0.13, 2);
  }

  // axon with cream myelin segments
  const axon = new THREE.Group();
  const dir = V(0, -0.72, 0.4).normalize();
  const len = 2.2;
  const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, len, 8, 16), bodyMat);
  core.position.copy(dir.clone().multiplyScalar(len / 2));
  core.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
  axon.add(core);
  const myelinMat = new THREE.MeshStandardMaterial({ color: 0xf3eaff, roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const myelin = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.3, 22), myelinMat);
    myelin.position.copy(dir.clone().multiplyScalar(0.32 + i * 0.47));
    myelin.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
    axon.add(myelin);
  }
  g.add(axon);

  const tip = dir.clone().multiplyScalar(len);
  const synapse = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const b = new THREE.Mesh(sphere(0.115, 16, 12), glowMat(0x7fe8ff, 2.6));
    b.position.set(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0);
    synapse.add(b);
  }
  synapse.position.copy(tip);
  g.add(synapse);

  // chunky round glasses
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x121522, roughness: 0.2, metalness: 0.65 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xcfe4ff, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.35 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xfdfdff, roughness: 0.2 });
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 10, 32), glassMat);
    rim.position.set(s * 0.25, 0.15, 0.57);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.165, 28), lensMat);
    lens.position.set(s * 0.25, 0.15, 0.566);
    const eye = new THREE.Mesh(sphere(0.1, 22, 18), eyeWhite);
    eye.position.set(s * 0.25, 0.15, 0.51); eye.scale.set(1, 1.05, 0.6);
    const p = new THREE.Mesh(sphere(0.05, 16, 12), new THREE.MeshStandardMaterial({ color: 0x0d0b12, roughness: 0.1 }));
    p.position.set(s * 0.25, 0.15, 0.6);
    const glint = new THREE.Mesh(sphere(0.02, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.5 }));
    glint.position.set(s * 0.25 + 0.035, 0.19, 0.62);
    g.add(rim, lens, eye, p, glint);
  }
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.2, 6, 10), glassMat);
  bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 0.16, 0.57);
  g.add(bridge);

  const sparks = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(sphere(0.032, 8, 6), glowMat(0x9ef0ff, 3.4));
    s.userData = { a: rnd(i) * TAU, r: 0.9 + rnd(i + 40) * 0.5, speed: 1.6 + rnd(i + 80) * 2.4, phase: rnd(i + 120) };
    g.add(s); sparks.push(s);
  }

  g.userData = { sparks, synapse, axon };
  markChar(g);
  return g;
}

function spike() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({
    color: 0xf6f6ff, roughness: 0.38, emissive: 0x2a3050, emissiveIntensity: 0.16,
    normalMap: TEX.fleshNormal, normalScale: new THREE.Vector2(0.15, 0.15),
  });
  const core = new THREE.Mesh(sphere(0.7, 40, 28), white);
  core.scale.set(1, 0.94, 1);
  g.add(core);

  const spikes = [];
  const N = 24;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU;
    const ph = Math.acos(1 - 2 * ((i + 0.5) / N));
    const d = V(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.92, Math.sin(ph) * Math.sin(th)).normalize();
    const l = 0.3 + rnd(i + 7) * 0.36;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.115, l, 12), white);
    cone.position.copy(d.clone().multiplyScalar(0.64 + l * 0.42));
    cone.quaternion.setFromUnitVectors(V(0, 1, 0), d);
    g.add(cone); spikes.push(cone);
  }

  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sphere(0.19, 24, 18), eyeWhite);
    eye.position.set(s * 0.28, 0.1, 0.6); eye.scale.set(1, 0.82, 0.55);
    const p = new THREE.Mesh(sphere(0.082, 16, 12), new THREE.MeshStandardMaterial({ color: 0x0e0e16, roughness: 0.12 }));
    p.position.set(s * 0.28, 0.08, 0.71);
    const glint = new THREE.Mesh(sphere(0.026, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.3 }));
    glint.position.set(s * 0.28 + 0.05, 0.13, 0.73);
    g.add(eye, p, glint);
  }
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.3, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0x2b2b3a, roughness: 0.5 }));
  mouth.rotation.z = Math.PI / 2; mouth.position.set(0, -0.22, 0.63);
  g.add(mouth);
  for (const s of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.16, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a3e58, roughness: 0.5 }));
    brow.position.set(s * 0.28, 0.3, 0.64); brow.rotation.z = s * 0.42;
    g.add(brow);
  }

  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 30),
    new THREE.MeshStandardMaterial({ color: 0xf5bb27, metalness: 0.85, roughness: 0.2 }));
  badge.rotation.x = Math.PI / 2; badge.position.set(-0.32, -0.38, 0.52);
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.075, 5),
    new THREE.MeshStandardMaterial({ color: 0xfff1b8, metalness: 0.9, roughness: 0.12 }));
  star.position.set(-0.32, -0.38, 0.55);
  g.add(badge, star);

  g.userData = { spikes, core };
  markChar(g);
  return g;
}

function theGerm() {
  const g = new THREE.Group();
  const green = new THREE.MeshPhysicalMaterial({
    color: 0x6ac24a, roughness: 0.34, emissive: 0x1c3a10, emissiveIntensity: 0.45,
    clearcoat: 0.7, clearcoatRoughness: 0.25,
    normalMap: TEX.fleshNormal, normalScale: new THREE.Vector2(0.3, 0.3),
  });
  const rod = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 1.05, 16, 32), green);
  rod.rotation.z = 0.42;
  g.add(rod);
  for (let i = 0; i < 7; i++) {
    const d = new THREE.Mesh(sphere(0.12, 14, 10), new THREE.MeshStandardMaterial({ color: 0x4f9a36, roughness: 0.5 }));
    d.position.set(rnd(i) * 1.1 - 0.55, rnd(i + 20) * 0.7 - 0.35, 0.44); d.scale.set(1, 1, 0.6);
    g.add(d);
  }
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xa8e88a, roughness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const pts = [];
    for (let j = 0; j <= 12; j++) {
      const u = j / 12;
      pts.push(V(-0.95 - u * 1.0, 0.05 + Math.sin(u * 7 + i * 2) * 0.18, -0.1 + Math.cos(u * 5 + i) * 0.14));
    }
    const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26, 0.028, 8, false), tailMat);
    g.add(tail);
  }
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sphere(0.18, 24, 18), new THREE.MeshStandardMaterial({ color: 0xfffbe8, roughness: 0.24 }));
    eye.position.set(s * 0.3, 0.22, 0.53); eye.scale.set(1, 0.76, 0.55);
    const p = new THREE.Mesh(sphere(0.075, 16, 12), new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.12 }));
    p.position.set(s * 0.28, 0.2, 0.63);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.24, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0x2c5b1d, roughness: 0.5 }));
    brow.position.set(s * 0.3, 0.4, 0.56); brow.rotation.z = s * 0.46;
    g.add(eye, p, brow);
  }
  const sneer = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 20, Math.PI * 0.9),
    new THREE.MeshStandardMaterial({ color: 0x2c5b1d, roughness: 0.5 }));
  sneer.position.set(0.04, -0.17, 0.6); sneer.rotation.z = 2.5;
  g.add(sneer);

  const crownMat = new THREE.MeshStandardMaterial({ color: 0xf0be33, metalness: 0.8, roughness: 0.24 });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.12, 28), crownMat);
  ring.position.set(0.1, 0.68, 0.16);
  g.add(ring);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.19, 10), crownMat);
    tip.position.set(0.1 + Math.cos(a) * 0.22, 0.81, 0.16 + Math.sin(a) * 0.22);
    g.add(tip);
  }

  g.userData = { tails: g.children.filter(c => c.geometry?.type === 'TubeGeometry') };
  markChar(g);
  return g;
}

// ---------------------------------------------------------------- sets
const CAP = captainCell();
const NEU = neurony();
const SPK = spike();
const GERM = theGerm();
for (const c of [CAP, NEU, SPK, GERM]) { c.visible = false; scene.add(c); }

// ---- studio body (opening + outro)
const bodyGroup = new THREE.Group();
{
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0xcfe6ff, transparent: true, opacity: 0.34, roughness: 0.12, metalness: 0.05,
    emissive: 0x4f86e8, emissiveIntensity: 1.5,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0xd8ecff, wireframe: true, transparent: true, opacity: 0.85 });

  // graphic poster backdrop: soft teal glow + warm ring, sits behind the body
  const backdrop = new THREE.Group();
  const poster = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialSprite(0x3d6fd0, 256, 0.05, 2.4), transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  poster.scale.set(17, 17, 1);
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.045, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0xffb36b, transparent: true, opacity: 0.8 }));
  haloRing.position.z = 0.02;
  backdrop.add(poster, haloRing);
  backdrop.position.set(0, 1.2, -6.0);
  bodyGroup.add(backdrop);

  const body = new THREE.Group();
  const torso = new THREE.Mesh(sphere(1, 32, 24), shellMat);
  torso.scale.set(1.15, 1.9, 0.72); torso.position.y = 0.2;
  const head = new THREE.Mesh(sphere(0.55, 24, 20), shellMat);
  head.position.y = 2.45;
  const wTorso = new THREE.Mesh(torso.geometry, wireMat); wTorso.scale.copy(torso.scale); wTorso.position.copy(torso.position);
  const wHead = new THREE.Mesh(head.geometry, wireMat); wHead.position.copy(head.position);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.5, 8, 14), shellMat);
    arm.position.set(s * 1.35, 0.35, 0); arm.rotation.z = s * 0.28;
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.6, 8, 14), shellMat);
    leg.position.set(s * 0.5, -1.9, 0); leg.rotation.z = s * 0.05;
    body.add(arm, leg);
  }
  body.add(torso, head, wTorso, wHead);

  const heart = new THREE.Mesh(sphere(0.27, 26, 20), glowMat(0xff3b4a, 3.6));
  heart.position.set(0.12, 1.0, 0.22); heart.scale.set(1, 1.25, 0.9);
  const lungL = new THREE.Mesh(sphere(0.31, 22, 18), glowMat(0xff8fa3, 2.8));
  lungL.position.set(-0.42, 1.12, 0.05); lungL.scale.set(0.8, 1.5, 0.7);
  const lungR = lungL.clone(); lungR.position.x = 0.5;
  const brain = new THREE.Mesh(sphere(0.31, 22, 18), glowMat(0x7fb4ff, 3.2));
  brain.position.set(0, 2.45, 0.1); brain.scale.set(1.2, 0.85, 1.0);
  const gut = new THREE.Mesh(new THREE.TorusKnotGeometry(0.17, 0.06, 90, 10), glowMat(0xffb36b, 2.4));
  gut.position.set(0, 0.2, 0.16); gut.scale.set(1, 0.8, 0.5);
  body.add(heart, lungL, lungR, brain, gut);
  body.userData = { heart, lungL, lungR, brain, gut };
  bodyGroup.add(body);

  // fills the translucent torso from inside so the glowing organs pop
  const innerLight = new THREE.PointLight(0x9fc4ff, 30, 8, 2);
  innerLight.position.set(0, 1.0, 0.4);
  body.add(innerLight);
  const innerLight2 = new THREE.PointLight(0xff8ea0, 16, 6, 2);
  innerLight2.position.set(-0.3, 0.6, 0.6);
  body.add(innerLight2);

  bodyGroup.userData = { backdrop, body };
}
bodyGroup.visible = false;
scene.add(bodyGroup);

// ---- heart chamber set
const heartSet = new THREE.Group();
{
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xc42a3c, roughness: 0.6, side: THREE.BackSide,
    emissive: 0x4c0812, emissiveIntensity: 0.85,
    map: TEX.fleshTint, normalMap: TEX.fleshNormal, normalScale: new THREE.Vector2(1.4, 1.4),
  });
  TEX.fleshTint.repeat.set(3, 3);
  const chamber = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 7.6, 15, 56, 14, true), wallMat);
  heartSet.add(chamber);

  // meaty muscle bands on the wall
  const muscle = new THREE.MeshStandardMaterial({
    color: 0xea4c58, roughness: 0.5, emissive: 0x48080f, emissiveIntensity: 0.6,
    normalMap: TEX.fleshNormal, normalScale: new THREE.Vector2(0.8, 0.8),
  });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const band = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 9.5, 10, 18), muscle);
    band.position.set(Math.cos(a) * 8.6, 0, Math.sin(a) * 8.6);
    band.rotation.z = Math.cos(a) * 0.36;
    band.rotation.x = Math.sin(a) * 0.36;
    heartSet.add(band);
  }
  // branching veins climbing the wall — makes the chamber read as a place
  const veinMat = new THREE.MeshStandardMaterial({ color: 0x7a0f1c, roughness: 0.45, emissive: 0x2a0206, emissiveIntensity: 0.5 });
  const veinTipMat = new THREE.MeshStandardMaterial({ color: 0xff8a5c, emissive: 0xff5a3c, emissiveIntensity: 1.6, roughness: 0.6 });
  for (let i = 0; i < 10; i++) {
    let a = (i / 10) * TAU + 0.2, y = -6.5, scale = 1;
    for (let s = 0; s < 4; s++) {
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1 * scale, 2.0, 6, 10), veinMat);
      seg.position.set(Math.cos(a) * 8.9, y + 1.0, Math.sin(a) * 8.9);
      seg.rotation.z = Math.cos(a) * (Math.PI / 2 - 0.35);
      seg.rotation.x = Math.sin(a) * (Math.PI / 2 - 0.35);
      heartSet.add(seg);
      if (s === 3) {
        const bulb = new THREE.Mesh(sphere(0.16, 12, 10), veinTipMat);
        bulb.position.set(Math.cos(a) * 8.9, y + 2.0, Math.sin(a) * 8.9);
        heartSet.add(bulb);
      }
      y += 2.2; a += 0.22; scale *= 0.78;
    }
  }

  // the "current"
  const current = new THREE.Group();
  for (let i = 0; i < 220; i++) {
    const p = new THREE.Mesh(sphere(0.09 + rnd(i) * 0.08, 8, 6), glowMat(i % 7 ? 0xff2d3a : 0xffc04d, 2.0));
    p.userData = { a: rnd(i + 11) * TAU, r: 2.4 + rnd(i + 22) * 4.2, y: (rnd(i + 33) - 0.5) * 8, s: 1.2 + rnd(i + 44) * 1.6 };
    current.add(p);
  }
  heartSet.add(current);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(9.2, 48),
    new THREE.MeshStandardMaterial({ color: 0x5a1018, roughness: 0.85, emissive: 0x260408, emissiveIntensity: 0.4 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -7.4;
  heartSet.add(floor);

  const core = new THREE.PointLight(0xff5a3c, 60, 22, 2);
  core.position.set(0, 2, 0);
  heartSet.add(core);

  heartSet.userData = { current, chamber };
}
heartSet.visible = false;
scene.add(heartSet);

// ---- alveoli field
const lungSet = new THREE.Group();
{
  const balloonMat = new THREE.MeshStandardMaterial({
    color: 0xffd2d8, transparent: true, opacity: 0.62, roughness: 0.2,
    emissive: 0xff9aa8, emissiveIntensity: 0.5, depthWrite: false,
    normalMap: TEX.fleshNormal, normalScale: new THREE.Vector2(0.5, 0.5),
  });
  const alveoli = [];
  for (let i = 0; i < 90; i++) {
    const r = 0.55 + rnd(i) * 1.15;
    const b = new THREE.Mesh(sphere(r, 22, 16), balloonMat);
    const a = rnd(i + 5) * TAU, rad = 2.6 + rnd(i + 9) * 8.5;
    b.position.set(Math.cos(a) * rad, (rnd(i + 13) - 0.5) * 9, Math.sin(a) * rad - 4);
    b.userData = { base: b.position.clone(), phase: rnd(i + 21) * TAU, r };
    lungSet.add(b); alveoli.push(b);
  }
  // darker meaty mass behind the balloons for colour blocking
  const massMat = new THREE.MeshStandardMaterial({
    color: 0xd9737f, roughness: 0.7, emissive: 0x4a1218, emissiveIntensity: 0.9,
    normalMap: TEX.tissueNormal, normalScale: new THREE.Vector2(1.5, 1.5),
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const m = new THREE.Mesh(sphere(2.2, 24, 18), massMat);
    m.position.set(Math.cos(a) * 13.0, (rnd(i + 3) - 0.5) * 7 - 1.5, Math.sin(a) * 13.0 - 11);
    m.scale.set(1.5, 1.6, 1.5);
    lungSet.add(m);
  }
  const ductMat = new THREE.MeshStandardMaterial({
    color: 0xe38f9e, roughness: 0.45, normalMap: TEX.fleshNormal, normalScale: new THREE.Vector2(0.6, 0.6),
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 8, 14), ductMat);
    tube.position.set(Math.cos(a) * 5, -2, Math.sin(a) * 5);
    tube.rotation.z = Math.cos(a) * 0.5; tube.rotation.x = Math.sin(a) * 0.5;
    lungSet.add(tube);
  }
  lungSet.userData = { alveoli };
}
lungSet.visible = false;
scene.add(lungSet);

// ---- vessel highway
const vesselSet = new THREE.Group();
{
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xa51e2c, roughness: 0.52, side: THREE.DoubleSide,
    normalMap: TEX.ribNormal, normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: TEX.roadRough,
    emissive: 0x2e0509, emissiveIntensity: 0.7,
  });
  TEX.ribNormal.repeat.set(1, 8);
  const path = new THREE.CatmullRomCurve3([
    V(-3, -9, 26), V(2, -4, 14), V(-2, 0, 2), V(3, 3, -10), V(-1, 6, -22), V(2, 8, -34),
  ]);
  const road = new THREE.Mesh(new THREE.TubeGeometry(path, 160, 5.6, 32, false), tubeMat);
  vesselSet.add(road);

  for (let i = 0; i < 7; i++) {
    const t = 0.16 + i * 0.11;
    const p = path.getPointAt(t);
    const a = (i % 2 ? 1 : -1) * (0.5 + rnd(i) * 0.6);
    const side = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 8, 20, 1, true), tubeMat);
    side.position.copy(p).add(V(Math.cos(a) * 7.4, Math.sin(a) * 4.2, -1));
    side.rotation.z = Math.cos(a) * 1.1; side.rotation.x = Math.sin(a) * 0.8;
    vesselSet.add(side);
  }

  const stream = new THREE.Group();
  for (let i = 0; i < 320; i++) {
    const c = new THREE.Mesh(sphere(0.08 + rnd(i) * 0.1, 8, 6), glowMat(i % 5 ? 0xff3742 : 0xfff0b8, 1.9));
    c.userData = { t: rnd(i), off: V((rnd(i + 3) - 0.5) * 4.0, (rnd(i + 7) - 0.5) * 4.0, (rnd(i + 9) - 0.5) * 4.0), s: 0.02 + rnd(i + 13) * 0.05 };
    stream.add(c);
  }
  vesselSet.add(stream);

  const tissue = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 5.4, 12, 20), new THREE.MeshStandardMaterial({
      color: 0x7c1f2e, roughness: 0.72, emissive: 0x2a060a, emissiveIntensity: 0.6,
    }));
    const p = path.getPointAt(i / 8);
    m.position.copy(p).add(V((i % 2 ? 1 : -1) * 6.8, -1 + rnd(i) * 2, 0));
    m.rotation.z = (i % 2 ? 1 : -1) * 1.35;
    tissue.add(m);
  }
  vesselSet.add(tissue);
  vesselSet.userData = { path, stream, road, tissue };
}
vesselSet.visible = false;
scene.add(vesselSet);

// ---- brain control room
const brainSet = new THREE.Group();
{
  const bg = new THREE.Mesh(new THREE.SphereGeometry(32, 40, 28), new THREE.MeshStandardMaterial({
    color: 0x0a1636, emissive: 0x0b1a44, emissiveIntensity: 1.0, side: THREE.BackSide, roughness: 1,
  }));
  brainSet.add(bg);

  const web = new THREE.Group();
  for (let i = 0; i < 70; i++) {
    const p = V((rnd(i) - 0.5) * 28, (rnd(i + 7) - 0.5) * 17, -6 - rnd(i + 13) * 17);
    const n = new THREE.Mesh(sphere(0.09 + rnd(i + 17) * 0.12, 8, 6), glowMat(i % 3 ? 0x5fa8ff : 0xa9e6ff, 2.8));
    n.position.copy(p);
    web.add(n);
  }
  for (let i = 0; i < 14; i++) {
    const a = rnd(i + 300) * TAU, r = 6 + rnd(i + 310) * 8;
    const p0 = V(Math.cos(a) * r, (rnd(i + 320) - 0.5) * 8, -8 - rnd(i + 330) * 10);
    const p1 = p0.clone().add(V((rnd(i + 340) - 0.5) * 6, (rnd(i + 350) - 0.5) * 5, 0));
    const mid = p0.clone().lerp(p1, 0.5).add(V(0, rnd(i + 360) * 2, 0));
    const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, mid, p1]), 20, 0.025, 5, false),
      new THREE.MeshBasicMaterial({ color: 0x3f78d8, transparent: true, opacity: 0.55 }));
    web.add(line);
  }
  brainSet.add(web);

  const grid = new THREE.GridHelper(46, 24, 0x2f5ab8, 0x1a2f68);
  grid.position.y = -6.2;
  grid.material.transparent = true; grid.material.opacity = 0.4;
  brainSet.add(grid);
  brainSet.userData = { web };
}
brainSet.visible = false;
scene.add(brainSet);

// ---- tissue (immune fight)
const tissueSet = new THREE.Group();
{
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xc96f80, roughness: 0.7, side: THREE.BackSide, emissive: 0x5a1018, emissiveIntensity: 0.7,
    map: TEX.tissueTint, normalMap: TEX.tissueNormal, normalScale: new THREE.Vector2(1.3, 1.3),
  });
  TEX.tissueTint.repeat.set(3, 2);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 16, 64, 8, true), wallMat);
  tissueSet.add(wall);

  // chunky rounded cell mosaic on the wall
  const cells = new THREE.Group();
  const palette = [0xd4738a, 0xe894a0, 0xb85c74, 0xf2a8ae, 0xc46478];
  for (let i = 0; i < 110; i++) {
    const a = rnd(i) * TAU;
    const y = (rnd(i + 3) - 0.5) * 13;
    const cell = new THREE.Mesh(sphere(0.6 + rnd(i) * 0.45, 14, 12),
      new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.62 }));
    cell.position.set(Math.cos(a) * 10.6, y, Math.sin(a) * 10.6);
    cell.scale.set(1.1, 0.85, 0.55);
    cell.lookAt(0, y, 0);
    cells.add(cell);
  }
  tissueSet.add(cells);

  // damage glow
  const woundG = new THREE.Group();
  const wound = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), glowMat(0x58ff6a, 1.2));
  const woundRing = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.3, 40), new THREE.MeshBasicMaterial({
    color: 0x58ff6a, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
  }));
  woundRing.position.z = 0.02;
  woundG.add(wound, woundRing);
  woundG.position.set(0, 0, -10.8);
  woundG.rotation.y = Math.PI;
  tissueSet.add(woundG);
  tissueSet.userData = { cells, wound, woundG };
}
tissueSet.visible = false;
scene.add(tissueSet);

// ---------------------------------------------------------------- timing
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
  camera.up.set(0, 1, 0);
  camera.fov = 46;
  const shake = (amt, freq) => V(Math.sin(t * freq) * amt, Math.cos(t * freq * 1.3) * amt, 0);

  if (setName === 'studio' || setName === 'outro') {
    const a = lerp(-0.55, 0.7, smooth(u)) + (setName === 'outro' ? 1.35 : 0);
    const rad = setName === 'outro' ? lerp(10.0, 18.0, easeOut(u)) : lerp(20, 11.5, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(2.6, 1.5, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(0, lerp(1.1, 0.8, smooth(u)), 0);
    if (setName === 'studio' && u > 0.74) {
      const d = easeIn((u - 0.74) / 0.26);
      camera.position.lerp(V(0.3, 1.1, 1.9), d);
      camera.lookAt(0.1, 1.05, 0.2);
    }
  } else if (setName === 'heart') {
    const a = lerp(-0.75, 0.55, smooth(u));
    const rad = lerp(6.4, 4.2, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.5, 0.3, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(0, -0.3, 0);
    camera.position.add(shake(0.07, 6.5));
  } else if (setName === 'lung') {
    const a = lerp(0.4, -0.4, smooth(u));
    const rad = lerp(8.4, 6.0, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.6, 0.6, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(0, 0.3, -1.5);
  } else if (setName === 'vessel') {
    const path = vesselSet.userData.path;
    const k = lerp(0.03, 0.14, smooth(u));
    const p = path.getPointAt(k);
    const ahead = path.getPointAt(Math.min(0.985, k + 0.045));
    camera.position.copy(p).add(V(0, 1.1 + Math.sin(u * 2.4) * 0.3, 0));
    camera.lookAt(ahead.x, ahead.y - 0.4, ahead.z);
    camera.fov = 64;
    camera.position.add(shake(0.05, 9));
  } else if (setName === 'brain') {
    const a = lerp(-0.4, 0.4, smooth(u));
    const rad = lerp(7.2, 5.2, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.0, 0.0, smooth(u)), Math.cos(a) * rad + 1.2);
    camera.lookAt(0, -0.4, 1.0);
  } else if (setName === 'tissue') {
    const a = lerp(-0.42, 0.3, smooth(u));
    const rad = lerp(7.0, 5.6, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.2, 0.3, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(-0.35, -0.1, 2.0);
    camera.fov = 50;
    camera.position.add(shake(0.06, 7.2));
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

// Place an object at a given NDC point on screen, `dist` units in front of the
// camera. Guarantees on-screen framing no matter how the camera moves.
const _pv = new THREE.Vector3();
const _sA = new THREE.Vector3(), _sB = new THREE.Vector3();
function placeInView(obj, ndcX, ndcY, dist) {
  _pv.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
  _pv.multiplyScalar(dist).add(camera.position);
  obj.position.copy(_pv);
}
// yaw so the character's +Z face points at the camera
function faceCamera(obj) {
  obj.rotation.set(0, Math.atan2(camera.position.x - obj.position.x, camera.position.z - obj.position.z), 0);
}

// ---------------------------------------------------------------- per-frame update
function update(t) {
  let shot = SHOTS[SHOTS.length - 1];
  for (const s of SHOTS) if (t >= s.t0 && t < s.t1) { shot = s; break; }
  const u = clamp((t - shot.t0) / (shot.t1 - shot.t0));
  const local = t - shot.t0;

  for (const s of [bodyGroup, heartSet, lungSet, vesselSet, brainSet, tissueSet]) s.visible = false;
  const active = setFor(shot.set);
  active.visible = true;
  for (const c of [CAP, NEU, SPK, GERM]) c.visible = false;
  heroLight.intensity = 0; heroFill.intensity = 0;

  lightRig(shot.set === 'outro' ? 'studio' : shot.set, u);

  // background / fog colour block per shot
  const BG = {
    studio: [0x151126, 0x191430], outro: [0x1a1226, 0x241a30],
    heart: [0x2a0710, 0x4a0c16], lung: [0x3a1420, 0x5a2030],
    vessel: [0x2a0508, 0x4a0a12], brain: [0x0a1330, 0x142650],
    tissue: [0x2e1018, 0x4e1a24],
  }[shot.set];
  scene.background.setHex(BG[0]);
  scene.fog.color.setHex(BG[0]);
  scene.fog.near = shot.set === 'vessel' ? 18 : 34;
  scene.fog.far = shot.set === 'vessel' ? 70 : 120;

  const cutFade = Math.min(smooth(local / 0.35), smooth((shot.t1 - t) / 0.35));
  bloom.strength = lerp(0.3, 0.55, cutFade);

  if (shot.set === 'studio' || shot.set === 'outro') {
    const b = active.userData.body;
    const backdrop = active.userData.backdrop;
    b.rotation.y += 0.0035;
    backdrop.rotation.y = Math.atan2(camera.position.x, camera.position.z);
    const pulse = 1 + Math.sin(t * 6.4) * 0.09;
    b.userData.heart.scale.setScalar(pulse); b.userData.heart.scale.y *= 1.25;
    const breath = 1 + Math.sin(t * 1.6) * 0.035;
    b.userData.lungL.scale.set(0.8 * breath, 1.5 * breath, 0.7 * breath);
    b.userData.lungR.scale.copy(b.userData.lungL.scale);
    b.userData.gut.rotation.z += 0.012;
    b.userData.brain.rotation.y -= 0.004;

    CAP.visible = true;
    const appear = shot.set === 'studio' ? smooth((u - 0.55) / 0.3) : 1;
    // right third of frame, ~6 units out, so he reads as the guide in front of the body
    placeInView(CAP, lerp(0.28, 0.32, smooth(u)), lerp(0.24, 0.26, smooth(u)) + Math.sin(t * 2.2) * 0.014, lerp(7.0, 5.0, smooth(u)));
    faceCamera(CAP); CAP.rotation.y += lerp(0.55, 0.3, smooth(u));
    CAP.scale.setScalar(lerp(0.001, 1.05, Math.max(appear, 0.001)));
    heroLight.position.copy(CAP.position).add(V(0.8, 1.4, 1.4)); heroLight.intensity = 20 * appear; heroFill.position.copy(CAP.position).add(V(-1.4, -0.4, 0.8)); heroFill.intensity = 10 * appear;
  }

  if (shot.set === 'heart') {
    const cur = active.userData.current;
    const squeeze = 1 + Math.sin(t * 5.6) * 0.055;
    active.userData.chamber.scale.set(squeeze, 1, squeeze);
    cur.children.forEach((c, i) => {
      const { a, r, y, s } = c.userData;
      const ang = a + t * s * 0.55;
      const yw = ((y + t * s * 1.1 + 9) % 18) - 9;
      c.position.set(Math.cos(ang) * r, yw, Math.sin(ang) * r);
      c.scale.setScalar(0.9 + Math.sin(t * 4 + i) * 0.25);
    });
    // Captain Cell rides the current toward the lens, weaving across centre
    CAP.visible = true;
    const cyc = (local * 0.3) % 1;
    const wobX = Math.sin(cyc * TAU) * 0.16;
    placeInView(CAP, wobX, lerp(0.14, 0.22, cyc) + Math.sin(cyc * TAU * 2) * 0.05, lerp(7.4, 4.4, smooth(cyc)));
    faceCamera(CAP); CAP.rotation.y += Math.sin(local * 1.7) * 0.3;
    CAP.rotation.z = Math.sin(t * 3.2) * 0.14;
    const sq = 1 + Math.sin(t * 5.6) * 0.06;
    CAP.scale.set(1.0 / sq, 1.0 * sq, 1.0 / sq);
    heroLight.position.copy(CAP.position).add(V(0.9, 1.3, 1.3)); heroLight.intensity = 24; heroFill.position.copy(CAP.position).add(V(-1.3, -0.5, 0.9)); heroFill.intensity = 12;
  }

  if (shot.set === 'lung') {
    const alveoli = active.userData.alveoli;
    alveoli.forEach(b => {
      const { base, phase } = b.userData;
      const br = 1 + Math.sin(t * 1.9 + phase) * 0.1;
      b.scale.setScalar(br);
      b.position.copy(base).add(V(0, Math.sin(t * 0.9 + phase) * 0.14, 0));
    });

    CAP.visible = true;
    placeInView(CAP, lerp(-0.04, 0.06, smooth(u)), 0.2 + Math.sin(local * 1.4) * 0.02, 5.0);
    faceCamera(CAP); CAP.rotation.y += lerp(-0.5, 0.35, smooth(u));
    const sqL = 1 + Math.sin(t * 1.9) * 0.05;
    CAP.scale.set(1.0 / sqL, 1.0 * sqL, 1.0 / sqL);
    heroLight.position.copy(CAP.position).add(V(0.9, 1.3, 1.2)); heroLight.intensity = 24; heroFill.position.copy(CAP.position).add(V(-1.3, -0.4, 0.9)); heroFill.intensity = 12;
    const exchange = active.userData.exchange || (active.userData.exchange = (() => {
      const g = new THREE.Group();
      for (let i = 0; i < 26; i++) {
        const m = new THREE.Mesh(sphere(0.085, 10, 8), glowMat(i % 2 ? 0x58b4ff : 0x9a97a8, 2.4));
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
      const rad = lerp(2.4, 0.6, dir > 0 ? c : 1 - c);
      const ang = phase + local * 0.9;
      m.position.set(CAP.position.x + Math.cos(ang) * rad, CAP.position.y + Math.sin(ang * 1.3) * rad * 0.7, CAP.position.z + Math.sin(ang) * rad);
      m.scale.setScalar(clamp(Math.sin(c * Math.PI) * 2));
    });
  }

  if (shot.set === 'vessel') {
    const { stream, path } = active.userData;
    stream.children.forEach(c => {
      const { t: tt, off, s } = c.userData;
      const k = (tt + local * s) % 1;
      const p = path.getPointAt(k);
      c.position.copy(p).add(off);
      c.scale.setScalar(0.8 + Math.sin(local * 5 + tt * 12) * 0.25);
    });

    CAP.visible = true;
    // hero stays inside the tube, ahead of camera and clear of the near wall,
    // banking with the road so it reads as driving through the vessel
    placeInView(CAP, Math.sin(local * 1.6) * 0.14, 0.2 + Math.cos(local * 1.5) * 0.03, 3.6);
    CAP.rotation.set(0, Math.PI * 0.9, Math.sin(local * 2.6) * 0.22);
    CAP.scale.setScalar(0.95);
    heroLight.position.copy(CAP.position).add(V(0.9, 1.3, 1.4)); heroLight.intensity = 26; heroFill.position.copy(CAP.position).add(V(-1.2, -0.3, 1.0)); heroFill.intensity = 14;
  }

  if (shot.set === 'brain') {
    const web = active.userData.web;
    web.children.forEach((n, i) => {
      const s = 0.7 + Math.sin(t * 5 + i * 1.7) * 0.4;
      n.scale.setScalar(Math.max(0.2, s));
    });

    NEU.visible = true;
    placeInView(NEU, lerp(-0.03, 0.03, smooth(u)), 0.16, 6.0);
    NEU.rotation.y = Math.PI + lerp(-0.25, 0.25, smooth(u));
    const sq = 1 + Math.sin(t * 4.2) * 0.03;
    NEU.scale.set(2.5 / sq, 2.5 * sq, 2.5 / sq);
    heroLight.position.copy(NEU.position).add(V(1.0, 1.5, 1.6)); heroLight.intensity = 26; heroFill.position.copy(NEU.position).add(V(-1.5, -0.6, 1.0)); heroFill.intensity = 14;
    const { sparks, synapse } = NEU.userData;
    sparks.forEach(s => {
      const d = s.userData;
      const a = d.a + t * d.speed;
      s.position.set(Math.cos(a) * d.r * 1.1, Math.sin(a * 1.3) * d.r * 0.8 + 0.3, Math.sin(a) * d.r * 0.7);
      s.scale.setScalar(Math.max(0.2, Math.sin(t * 9 + d.phase * 6.28) * 1.2));
    });
    synapse.children.forEach((b, i) => { b.scale.setScalar(0.6 + Math.sin(t * 6 + i) * 0.5); });

    const pulse = active.userData.pulse || (active.userData.pulse = (() => {
      const m = new THREE.Mesh(sphere(0.15, 16, 12), glowMat(0xbff4ff, 4.2));
      active.add(m); return m;
    })());
    const k = (local / 2.4) % 1;
    const start = NEU.position.clone().add(V(0, -0.1, 0.3));
    pulse.position.copy(start).addScaledVector(V(0, -0.72, 0.4).normalize(), k * 3.1);
    pulse.scale.setScalar(0.7 + Math.sin(k * Math.PI) * 0.9);
  }

  if (shot.set === 'tissue') {
    const { woundG } = active.userData;
    woundG.scale.setScalar(1 + Math.sin(t * 9) * 0.1);

    // Germ: lower-left of frame, near the lens, taunting the camera
    GERM.visible = true;
    const gIn = smooth(local / 1.2);
    const gX = lerp(-0.36, -0.3, easeOut(gIn));
    const gY = lerp(0.02, 0.08, easeOut(gIn)) + Math.sin(local * 3.4) * 0.012;
    const gD = lerp(6.4, 4.4, gIn);
    placeInView(GERM, gX, gY, gD);
    faceCamera(GERM); GERM.rotation.y += 0.55;
    GERM.rotation.z = Math.sin(local * 5.1) * 0.16;
    GERM.scale.setScalar(lerp(0.001, 1.35, smooth(local / 0.8)));

    // Spike powers in from frame-right and engulfs the germ
    SPK.visible = true;
    const sIn = smooth((local - 1.2) / 2.4);
    const engulf = smooth((local - 4.2) / 1.6);
    _sA.set(0.62, 0.08, 6.2);   // off right edge, mid depth
    _sB.set(gX + 0.22, gY + 0.02, gD + 0.4);
    placeInView(SPK, lerp(_sA.x, _sB.x, sIn) + Math.sin(local * 4) * 0.02,
                     lerp(_sA.y, _sB.y, sIn) + Math.cos(local * 3.2) * 0.015,
                     lerp(_sA.z, _sB.z, sIn));
    faceCamera(SPK); SPK.rotation.y += lerp(-0.4, 0.2, sIn);
    SPK.rotation.z = Math.sin(local * 3) * 0.2;
    const sq = 1 + Math.sin(local * 5.5) * 0.05;
    const swell = 1 + engulf * 0.32;
    SPK.scale.set(0.9 * swell / sq, 0.9 * swell * sq, 0.9 * swell / sq);
    SPK.userData.spikes.forEach((c, i) => {
      const base = 0.64 + 0.42;
      c.position.copy(c.position.clone().normalize().multiplyScalar(base + Math.sin(t * 6 + i) * 0.02 + engulf * 0.14));
    });
    // germ shrinks as it is swallowed; shift into Spike's mouth
    GERM.scale.setScalar(lerp(lerp(0.001, 1.35, smooth(local / 0.8)), 0.45, engulf));
    GERM.position.lerp(SPK.position, engulf * 0.55);
    heroLight.position.copy(SPK.position).add(V(1.0, 1.4, 1.3));
    heroLight.intensity = lerp(18, 28, sIn);
    heroFill.position.copy(SPK.position).add(V(-1.4, -0.4, 1.0));
    heroFill.intensity = lerp(10, 16, sIn);
  }
}

// ---------------------------------------------------------------- captions
const capEl = document.createElement('div');
capEl.style.cssText = `
  position:fixed;left:0;right:0;bottom:150px;text-align:center;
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
window.__scene = scene; window.__THREE = THREE; window.__dbg = { CAP, NEU, SPK, GERM }; window.__cam = camera;
window.REEL = {
  fps: FPS,
  totalFrames: TOTAL_FRAMES,
  duration: DURATION,
  renderFrame(i) {
    const t = i / FPS;
    const shot = shotOf(t);
    applyCamera(currentSetName(t), (t - shot.t0) / (shot.t1 - shot.t0), t);
    update(t);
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

window.REEL.renderFrame(0); // also primes camera + sets ready
window.REEL.ready = true;
console.log('REEL ready', TOTAL_FRAMES, 'frames');
