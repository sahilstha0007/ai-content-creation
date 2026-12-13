// INSIDE YOU — procedural 3D anatomy short. 1080x1920, 24 fps.
// Scene timeline in seconds; window.REEL.renderFrame(i) renders frame i.
//
// Characters built from primitives: Captain Cell (biconcave disc, hat),
// Neurony (neuron with glasses), Spike (spiky neutrophil), The Germ (green rod).
// Sets: studio body, heart chamber, alveoli field, vessel highway, brain, tissue.
//
// Look: cinematic volumetric — deep falloff, strong rim separation, haze.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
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
renderer.toneMappingExposure = 1.2;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05060b);
scene.fog = new THREE.FogExp2(0x080a12, 0.026);

const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 400);

// generated studio environment so MeshStandard materials get real reflections
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();
}

// film grade: vignette, grain, slight lift/desat, per-shot tint
const FinalCutShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.9 },
    uGrain: { value: 0.028 },
    uSaturation: { value: 0.98 },
    uLift: { value: new THREE.Color(0.0, 0.004, 0.014) },
    uTint: { value: new THREE.Color(1, 1, 1) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    uniform float uTime;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uVignette, uGrain, uSaturation, uTime;
    uniform vec3 uLift, uTint;
    varying vec2 vUv;
    float hash(vec2 p, float t) {
      return fract(sin(dot(p + t, vec2(12.9898, 78.233))) * 43758.5453);
    }
    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 col = src.rgb * uTint;
      // gentle filmic S-curve on midtones
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
      col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, uSaturation);
      col += uLift * (1.0 - smoothstep(0.0, 0.55, dot(col, vec3(0.333))));
      // vignette (portrait-friendly, elliptical)
      vec2 p = (vUv - 0.5) * vec2(1.05, 1.25);
      float v = smoothstep(0.62, 0.16, length(p));
      col *= mix(1.0, v, uVignette);
      // per-frame grain
      col += (hash(gl_FragCoord.xy, floor(uTime * 24.0)) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.42, 0.55, 0.85);
composer.addPass(bloom);
const grade = new ShaderPass(FinalCutShader);
composer.addPass(grade);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
const easeIn = t => Math.pow(clamp(t), 2.4);

// deterministic pseudo-random so frames repeat exactly
const rnd = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const rnd2 = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };

// piecewise keyframe track: [[t,value],...] -> value
function track(keys, t, ease = smooth) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    if (t <= t1) return lerp(v0, v1, ease((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
}

// ---------------------------------------------------------------- procedural textures
// A tiny value-noise family drawn into offscreen canvases. One 256² noise field
// is sampled at several octaves, so all maps stay in sync and load instantly.
const NOISE = 256;
const noiseData = (() => {
  const a = new Float32Array(NOISE * NOISE);
  for (let i = 0; i < a.length; i++) a[i] = rnd(i * 0.731 + 3.17);
  return a;
})();

function vnoise(x, y) {
  // bilinear sample of the base field, wrapping
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const i00 = ((yi & 255) * NOISE + (xi & 255));
  const i10 = ((yi & 255) * NOISE + ((xi + 1) & 255));
  const i01 = (((yi + 1) & 255) * NOISE + (xi & 255));
  const i11 = (((yi + 1) & 255) * NOISE + ((xi + 1) & 255));
  return lerp(lerp(noiseData[i00], noiseData[i10], sx), lerp(noiseData[i01], noiseData[i11], sx), sy);
}

function fbm(u, v, oct = 4, freq = 4) {
  let sum = 0, amp = 0.5, f = freq;
  for (let o = 0; o < oct; o++) {
    sum += amp * vnoise(u * f, v * f);
    f *= 2.07; amp *= 0.5;
  }
  return sum;
}

// wrap-aware 256² noise canvas; opts maps value -> [r,g,b]
function noiseCanvas(kind) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = NOISE;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(NOISE, NOISE);
  const d = img.data;
  for (let y = 0; y < NOISE; y++) {
    for (let x = 0; x < NOISE; x++) {
      const u = x / NOISE, v = y / NOISE;
      let n;
      if (kind === 'flesh') {
        // marbled connective tissue: stretched fbm + sine warp
        const n1 = fbm(u + Math.sin(v * 9.2) * 0.06, v, 5, 3);
        const n2 = fbm(u * 1.7 + 11.3, v * 0.6 + 4.1, 4, 6);
        n = n1 * 0.72 + n2 * 0.28;
      } else if (kind === 'fiber') {
        // long strands: high-freq across u, low-freq across v, warped
        const warp = fbm(u * 1.5, v * 1.5, 3, 2) * 0.18;
        const n1 = Math.sin((u * 34 + warp * 6) * TAU * 0.5) * 0.5 + 0.5;
        const n2 = fbm(u * 2, v * 8, 4, 3);
        n = n1 * n2 * 1.6 + fbm(u * 3, v * 3, 3, 2) * 0.35;
      } else if (kind === 'vein') {
        // ridged: dark lines where the noise crosses a threshold band
        const n1 = fbm(u, v, 4, 5);
        const r = Math.abs(n1 - 0.5) * 2;
        n = Math.pow(clamp(r * 1.5), 2.2) * 0.55 + fbm(u + 3.3, v, 3, 3) * 0.35 + 0.1;
      } else {
        n = fbm(u, v, 5, 4);
      }
      const val = clamp(n);
      const idx = (y * NOISE + x) * 4;
      d[idx] = d[idx + 1] = d[idx + 2] = val * 255;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// normal map from a grayscale canvas, by central differences
function normalFromCanvas(src, strength = 2.0) {
  const s = src.getContext('2d').getImageData(0, 0, NOISE, NOISE).data;
  const cv = document.createElement('canvas');
  cv.width = cv.height = NOISE;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(NOISE, NOISE);
  const d = img.data;
  const at = (x, y) => s[(((y + NOISE) % NOISE) * NOISE + ((x + NOISE) % NOISE)) * 4] / 255;
  for (let y = 0; y < NOISE; y++) {
    for (let x = 0; x < NOISE; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const n = new THREE.Vector3(-dx, -dy, 1).normalize();
      const idx = (y * NOISE + x) * 4;
      d[idx] = (n.x * 0.5 + 0.5) * 255;
      d[idx + 1] = (n.y * 0.5 + 0.5) * 255;
      d[idx + 2] = (n.z * 0.5 + 0.5) * 255;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const TEX = {};
{
  const fleshCv = noiseCanvas('flesh');
  const veinCv = noiseCanvas('vein');
  const fiberCv = noiseCanvas('fiber');
  TEX.fleshMap = new THREE.CanvasTexture(fleshCv);
  TEX.fleshNormal = normalFromCanvas(fleshCv, 2.6);
  TEX.veinMap = new THREE.CanvasTexture(veinCv);
  TEX.veinNormal = normalFromCanvas(veinCv, 3.2);
  TEX.fiberMap = new THREE.CanvasTexture(fiberCv);
  TEX.fiberNormal = normalFromCanvas(fiberCv, 4.0);
  for (const k of ['fleshMap', 'fleshNormal', 'veinMap', 'veinNormal', 'fiberMap', 'fiberNormal']) {
    TEX[k].wrapS = TEX[k].wrapT = THREE.RepeatWrapping;
    TEX[k].anisotropy = 4;
  }
  // soft round glow sprite for haze volumes
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  const grd = c.createRadialGradient(64, 64, 2, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,.42)');
  grd.addColorStop(0.7, 'rgba(255,255,255,.09)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = grd; c.fillRect(0, 0, 128, 128);
  TEX.glow = new THREE.CanvasTexture(cv);
}

function scaleTex(tex, su, sv = su) {
  tex.repeat.set(su, sv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex;
}

// Fresnel rim shell: additive edge glow, the cheapest convincing "volumetric"
// outline for holograms and organ silhouettes.
function fresnelMat(color, strength = 1.6, power = 2.6) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uStrength: { value: strength },
      uPower: { value: power },
    },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uStrength, uPower;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower);
        gl_FragColor = vec4(uColor * (f * uStrength + 0.03), f);
      }`,
    transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
}

function lightShaft(color, radius, length, opacity) {
  const geo = new THREE.ConeGeometry(radius, length, 32, 1, true);
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: /* glsl */`
      varying float vH; varying vec3 vN; varying vec3 vV;
      void main() {
        vH = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity;
      varying float vH; varying vec3 vN; varying vec3 vV;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
        float fade = smoothstep(0.0, 0.55, vH) * smoothstep(1.0, 0.75, vH);
        gl_FragColor = vec4(uColor * edge * fade * uOpacity, edge * fade * uOpacity);
      }`,
    transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, m);
  return mesh;
}

function hazeSprite(color, size, opacity, pos) {
  const m = new THREE.SpriteMaterial({
    map: TEX.glow, color: new THREE.Color(color), transparent: true,
    opacity, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  s.position.copy(pos);
  return s;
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

// Displace sphere vertices radially with fbm — organ silhouette wobble.
function organSphere(r, theta = 28, phi = 22, amp = 0.06, freq = 3.1, seed = 0) {
  const g = new THREE.SphereGeometry(r, theta, phi);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = fbm((v.x + 1) * 0.5 * freq + seed, (v.y * 0.5 + 0.5) * freq * 1.3 + seed * 0.7, 3, 2);
    v.multiplyScalar(r * (1 + (n - 0.5) * 2 * amp));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- lighting rig
// Base rig (studio). Per-shot override retargets key/rim/fill and fog.
const key = new THREE.DirectionalLight(0xffe9d2, 3.2);
key.position.set(4, 7, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0x5b7cff, 2.6);
rim.position.set(-6, 3, -7);
scene.add(rim);
const fill = new THREE.DirectionalLight(0x2b3b66, 0.45);
fill.position.set(6, -3, -5);
scene.add(fill);
const hemi = new THREE.HemisphereLight(0x9fb4ff, 0x1a0a10, 0.9);
scene.add(hemi);

// Hero rig: follows whichever character is on screen, so the subject always has
// a warm key and a cool rim separating it from the set. Intensity set per shot.
const heroKey = new THREE.PointLight(0xffdcbb, 0, 34, 1.6);
const heroRim = new THREE.PointLight(0x7ea8ff, 0, 30, 1.7);
scene.add(heroKey, heroRim);
const HERO_I = {
  studio: [26, 20], outro: [26, 20], heart: [170, 90], lung: [110, 70],
  vessel: [55, 40], brain: [170, 95], tissue: [150, 85],
};
function aimHero(target, shotName) {
  const [ki, ri] = HERO_I[shotName] || [40, 25];
  heroKey.intensity = ki;
  heroRim.intensity = ri;
  heroKey.position.set(target.x - 2.6, target.y + 3.2, target.z + 3.4);
  heroRim.position.set(target.x + 3.0, target.y + 1.2, target.z - 3.6);
}

const RIGS = {
  studio: { key: [4, 7, 6], keyC: 0xffeed8, keyI: 4.2, rim: [-6, 3, -6], rimC: 0x7fa0ff, rimI: 4.4, fillC: 0x3a4a70, fillI: 0.8, fog: 0x0b0d18, fogD: 0.024, exposure: 1.42 },
  heart: { key: [3, 4, 5], keyC: 0xffc8b0, keyI: 3.8, rim: [-5, 2, -6], rimC: 0xff5a6a, rimI: 5.0, fillC: 0x4a1622, fillI: 0.9, fog: 0x2a0509, fogD: 0.03, exposure: 1.3 },
  lung: { key: [-2, 6, 6], keyC: 0xffdde6, keyI: 3.6, rim: [5, 1, -6], rimC: 0xff8fbe, rimI: 4.0, fillC: 0x442a40, fillI: 0.8, fog: 0x1a0d18, fogD: 0.016, exposure: 1.3 },
  vessel: { key: [3, 3, 4], keyC: 0xffc8a8, keyI: 1.9, rim: [-3, -2, -8], rimC: 0xff2f45, rimI: 3.6, fillC: 0x301018, fillI: 0.7, fog: 0x140309, fogD: 0.06, exposure: 1.12 },
  brain: { key: [-3, 5, 4], keyC: 0xd8e8ff, keyI: 3.0, rim: [4, 0, -7], rimC: 0x5f9dff, rimI: 4.2, fillC: 0x1a2456, fillI: 1.0, fog: 0x040a20, fogD: 0.022, exposure: 1.5 },
  tissue: { key: [3, 5, 4], keyC: 0xffd8c8, keyI: 3.0, rim: [-4, 1, -6], rimC: 0xff8a96, rimI: 3.6, fillC: 0x3a1a24, fillI: 0.8, fog: 0x1c0810, fogD: 0.036, exposure: 1.12 },
  outro: { key: [4, 7, 6], keyC: 0xffe6c4, keyI: 3.8, rim: [-6, 3, -6], rimC: 0x8fafff, rimI: 4.0, fillC: 0x3a4a70, fillI: 0.8, fog: 0x0a0c16, fogD: 0.024, exposure: 1.45 },
};

const _cA = new THREE.Color(), _cB = new THREE.Color();
function applyRig(name) {
  const r = RIGS[name] || RIGS.studio;
  key.position.set(...r.key);
  key.color.copy(_cA.set(r.keyC));
  key.intensity = r.keyI;
  rim.position.set(...r.rim);
  rim.color.copy(_cA.set(r.rimC));
  rim.intensity = r.rimI;
  fill.color.copy(_cA.set(r.fillC));
  fill.intensity = r.fillI;
  hemi.color.copy(_cA.set(r.rimC)).lerp(_cB.set(0xffffff), 0.55);
  scene.fog.color.copy(_cA.set(r.fog));
  scene.fog.density = r.fogD;
  scene.background.copy(_cA.set(r.fog)).multiplyScalar(0.35);
  renderer.toneMappingExposure = r.exposure;
  bloom.threshold = name === 'vessel' || name === 'heart' ? 0.78 : 0.85;
  bloom.radius = 0.5;
}

// ---------------------------------------------------------------- characters
function captainCell() {
  const g = new THREE.Group();

  // biconcave disc: two shallow spheres pinched at the centre
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xc41f28, roughness: 0.3, metalness: 0.02,
    map: scaleTex(TEX.fleshMap.clone(), 6, 3), normalMap: scaleTex(TEX.fleshNormal.clone(), 6, 3),
    normalScale: new THREE.Vector2(0.5, 0.5),
    emissive: 0x3a0508, emissiveIntensity: 0.4,
    clearcoat: 1.0, clearcoatRoughness: 0.18, envMapIntensity: 2.2,
  });
  const top = new THREE.Mesh(sphere(1, 48, 32), bodyMat);
  top.scale.set(1, 0.42, 1);
  top.position.y = 0.16;
  const bot = new THREE.Mesh(sphere(1, 48, 32), bodyMat);
  bot.scale.set(1, 0.42, 1);
  bot.position.y = -0.16;
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.16, 16, 64), mat(0xf04b52, { roughness: 0.38, metalness: 0.05 }));
  rimRing.rotation.x = Math.PI / 2;
  g.add(top, bot, rimRing);

  // tiny arms
  const armMat = mat(0xd1262b, { roughness: 0.38 });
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
  const white = mat(0xfdfdff, { roughness: 0.26 });
  const pupil = mat(0x121018, { roughness: 0.18 });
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
  const hatMat = new THREE.MeshPhysicalMaterial({ color: 0x11204a, roughness: 0.28, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.3, envMapIntensity: 1.4 });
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
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xb892e0, roughness: 0.26, metalness: 0.02,
    map: scaleTex(TEX.fleshMap.clone(), 5, 3), normalMap: scaleTex(TEX.fleshNormal.clone(), 5, 3),
    normalScale: new THREE.Vector2(0.4, 0.4),
    emissive: 0x5a2a8e, emissiveIntensity: 0.85,
    clearcoat: 0.9, clearcoatRoughness: 0.2, envMapIntensity: 2.2,
  });
  const soma = new THREE.Mesh(organSphere(0.62, 32, 24, 0.05, 2.4, 4), bodyMat);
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
    const myelin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 18), mat(0xe6dcff, { roughness: 0.55 }));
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
    const rimT = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 8, 28), glassMat);
    rimT.position.set(s * 0.24, 0.14, 0.58);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), lensMat);
    lens.position.set(s * 0.24, 0.14, 0.575);
    const eye = new THREE.Mesh(sphere(0.085, 20, 16), eyeWhite);
    eye.position.set(s * 0.24, 0.14, 0.52);
    eye.scale.set(1, 1, 0.6);
    const p = new THREE.Mesh(sphere(0.042, 14, 12), mat(0x0d0b12));
    p.position.set(s * 0.24, 0.14, 0.6);
    g.add(rimT, lens, eye, p);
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
  const white = new THREE.MeshPhysicalMaterial({
    color: 0xf2f4ff, roughness: 0.38, emissive: 0x232c52, emissiveIntensity: 0.3,
    map: scaleTex(TEX.fleshMap.clone(), 7, 4), normalMap: scaleTex(TEX.fleshNormal.clone(), 7, 4),
    normalScale: new THREE.Vector2(0.55, 0.55),
    clearcoat: 0.8, clearcoatRoughness: 0.25, envMapIntensity: 1.8,
  });
  const core = new THREE.Mesh(organSphere(0.68, 36, 26, 0.035, 3.2, 9), white);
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
  const eyeWhite = mat(0xffffff, { roughness: 0.24 });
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
  const green = new THREE.MeshPhysicalMaterial({
    color: 0x5fbb45, roughness: 0.22, emissive: 0x14280c, emissiveIntensity: 0.4,
    map: scaleTex(TEX.fleshMap.clone(), 5, 3), normalMap: scaleTex(TEX.fleshNormal.clone(), 5, 3),
    normalScale: new THREE.Vector2(0.8, 0.8),
    clearcoat: 1.0, clearcoatRoughness: 0.12, envMapIntensity: 2.0,
  });
  const rod = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.0, 14, 32), green);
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
  const crownMat = mat(0xe9b62c, { metalness: 0.78, roughness: 0.22 });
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
    color: 0xbfd8ff, transparent: true, opacity: 0.26, roughness: 0.08, metalness: 0.25,
    emissive: 0x5f8cff, emissiveIntensity: 2.6,
    side: THREE.DoubleSide, depthWrite: false,
    map: scaleTex(TEX.fiberMap.clone(), 5, 4),
    normalMap: scaleTex(TEX.fiberNormal.clone(), 5, 4), normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x7fb2ff, wireframe: true, transparent: true, opacity: 0.26 });
  const body = new THREE.Group();
  const torso = new THREE.Mesh(sphere(1, 26, 20), shellMat);
  torso.scale.set(1.15, 1.9, 0.72);
  torso.position.y = 0.2;
  const head = new THREE.Mesh(sphere(0.55, 22, 18), shellMat);
  head.position.y = 2.45;
  const wTorso = new THREE.Mesh(torso.geometry, wireMat); wTorso.scale.copy(torso.scale); wTorso.position.copy(torso.position);
  const wHead = new THREE.Mesh(head.geometry, wireMat); wHead.position.copy(head.position);

  // fresnel edge shells: crisp glowing outline on torso + head, no geometry cost
  const fTorso = new THREE.Mesh(torso.geometry, fresnelMat(0xa8ccff, 3.4, 2.0));
  fTorso.scale.copy(torso.scale).multiplyScalar(1.01); fTorso.position.copy(torso.position);
  const fHead = new THREE.Mesh(head.geometry, fresnelMat(0xa8ccff, 3.4, 2.0));
  fHead.scale.setScalar(1.02); fHead.position.copy(head.position);
  body.add(fTorso, fHead);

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
  const heart = new THREE.Mesh(sphere(0.26, 24, 18), glowMat(0xff3b4a, 5.0));
  heart.position.set(0.12, 1.0, 0.22); heart.scale.set(1, 1.25, 0.9);
  const lungL = new THREE.Mesh(sphere(0.3, 20, 16), glowMat(0xff8fa3, 3.6));
  lungL.position.set(-0.42, 1.1, 0.05); lungL.scale.set(0.8, 1.5, 0.7);
  const lungR = lungL.clone(); lungR.position.x = 0.5;
  const brain = new THREE.Mesh(sphere(0.3, 20, 16), glowMat(0x7fb4ff, 4.2));
  brain.position.set(0, 2.45, 0.1); brain.scale.set(1.2, 0.85, 1.0);
  const gut = new THREE.Mesh(new THREE.TorusKnotGeometry(0.16, 0.055, 90, 10), glowMat(0xffb36b, 2.8));
  gut.position.set(0, 0.2, 0.16); gut.scale.set(1, 0.8, 0.5);

  // spine + ribcage silhouettes for scale
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xcfe0ff, transparent: true, opacity: 0.22, roughness: 0.4,
    emissive: 0x4a7ad0, emissiveIntensity: 0.9, depthWrite: false,
  });
  for (let i = 0; i < 9; i++) {
    const v = new THREE.Mesh(sphere(0.1, 10, 8), boneMat);
    v.position.set(0, 1.75 - i * 0.32, -0.42);
    body.add(v);
  }
  for (let i = 0; i < 5; i++) {
    for (const s of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.34 + i * 0.05, 0.022, 6, 20, Math.PI * 0.9), boneMat);
      rib.position.set(0, 1.42 - i * 0.22, -0.1);
      rib.rotation.set(Math.PI / 2, 0, s > 0 ? 0.1 : Math.PI - 0.1);
      rib.scale.set(1.7, 1, 1);
      body.add(rib);
    }
  }
  body.add(heart, lungL, lungR, brain, gut);
  body.userData = { heart, lungL, lungR, brain, gut, shellMat };

  // inner volumetric glow around the organs so the torso reads lit from inside
  for (const [p, c, s] of [
    [[0.1, 1.0, 0.15], 0xff4050, 2.6], [[0, 2.45, 0.05], 0x5f9bff, 2.2], [[0, 0.1, 0.1], 0xffa060, 1.8],
  ]) {
    bodyGroup.add(hazeSprite(c, s, 0.12, new THREE.Vector3(...p)));
  }
  bodyGroup.add(body);

  // light pool under the figure + far haze curtain for depth separation
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({
    map: TEX.glow, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending,
    depthWrite: false, color: 0x2f5fbf,
  }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = -3.05;
  bodyGroup.add(pool);
  // shaft down the figure — the classic documentary key-light cone
  const shaft = lightShaft(0x7fafff, 6.5, 18, 0.14);
  shaft.position.set(1.5, 4.5, -1.5);
  shaft.rotation.z = -0.12;
  bodyGroup.add(shaft);
  bodyGroup.add(hazeSprite(0x6f9cff, 7, 0.1, new THREE.Vector3(1.5, 3.4, -1.5)));

  // one big soft backdrop glow far behind the figure (depth cue, not a column)
  bodyGroup.add(hazeSprite(0x1e3a7a, 30, 0.16, new THREE.Vector3(0, 2, -16)));
  bodyGroup.add(hazeSprite(0x2a4f9f, 14, 0.09, new THREE.Vector3(-7, -1, -10)));
  bodyGroup.add(hazeSprite(0x2a4f9f, 14, 0.09, new THREE.Vector3(7, 1, -10)));
  const motes = new THREE.Group();
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(sphere(0.02 + rnd(i) * 0.03, 6, 5), glowMat(0x9fc4ff, 1.6));
    m.position.set((rnd(i + 11) - 0.5) * 18, (rnd(i + 21) - 0.5) * 14, (rnd(i + 31) - 0.5) * 14);
    m.userData = { base: m.position.clone(), ph: rnd(i + 41) * TAU };
    motes.add(m);
  }
  bodyGroup.add(motes);
  bodyGroup.userData = { motes, body };
}
bodyGroup.visible = false;
scene.add(bodyGroup);

// ---- heart chamber set
const heartSet = new THREE.Group();
{
  // undulating inner wall: cylinder with per-vertex muscle bulge
  const wallGeo = new THREE.CylinderGeometry(9, 7.4, 14, 96, 40, true);
  const wp = wallGeo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < wp.count; i++) {
    v.fromBufferAttribute(wp, i);
    const ang = Math.atan2(v.z, v.x);
    const n = fbm((ang / TAU + 0.5) * 3.2, (v.y + 7) * 0.055, 4, 5);
    const band = Math.sin(ang * 9 + v.y * 0.9) * 0.06;
    const r = Math.hypot(v.x, v.z) * (1 + (n - 0.5) * 0.16 + band);
    v.x *= r / Math.hypot(v.x, v.z);
    v.z *= r / Math.hypot(v.x, v.z);
    wp.setXYZ(i, v.x, v.y, v.z);
  }
  wallGeo.computeVertexNormals();
  const wall = new THREE.Mesh(wallGeo, mat(0x6e1620, {
    roughness: 0.44, metalness: 0.06, side: THREE.BackSide,
    emissive: 0x6a0c14, emissiveIntensity: 0.7,
    map: scaleTex(TEX.fleshMap.clone(), 7, 5),
    normalMap: scaleTex(TEX.fleshNormal.clone(), 7, 5), normalScale: new THREE.Vector2(2.6, 2.6),
    roughnessMap: scaleTex(TEX.veinMap.clone(), 7, 5),
  }));
  heartSet.add(wall);

  // raised muscle bands running up the wall
  const muscle = mat(0xd8404a, {
    roughness: 0.4, metalness: 0.06, emissive: 0x3a0810, emissiveIntensity: 0.45,
    normalMap: scaleTex(TEX.fleshNormal.clone(), 2, 2), normalScale: new THREE.Vector2(1.2, 1.2),
    map: scaleTex(TEX.fleshMap.clone(), 2, 2),
  });
  const bands = new THREE.Group();
  // diagonal muscle strands, thicker and sparser so they read as fibres
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU;
    const band = new THREE.Mesh(new THREE.CapsuleGeometry(0.3 + rnd(i) * 0.34, 11, 8, 14), muscle);
    band.position.set(Math.cos(a) * 7.7, (rnd(i + 4) - 0.5) * 2.2, Math.sin(a) * 7.7);
    band.rotation.z = 0.7 + Math.cos(a) * 0.45 + (rnd(i + 8) - 0.5) * 0.3;
    band.rotation.x = 0.35 + Math.sin(a) * 0.45 + (rnd(i + 12) - 0.5) * 0.3;
    bands.add(band);
  }
  heartSet.add(bands);

  // branching veins (dark, slightly emissive) on the wall
  const veinMat = new THREE.MeshStandardMaterial({
    color: 0x3a0a12, roughness: 0.3, metalness: 0.05,
    emissive: 0xff2233, emissiveIntensity: 0.9,
  });
  const veins = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.2;
    const pts = [];
    let ang = a, y = -6;
    for (let j = 0; j < 10; j++) {
      const r = 8.6 - j * 0.05;
      pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
      ang += (rnd2(i, j) - 0.5) * 0.5; y += 1.2;
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.05 + rnd(i + 5) * 0.06, 6, false), veinMat);
    veins.add(tube);
  }
  heartSet.add(veins);

  // the "current"
  const current = new THREE.Group();
  for (let i = 0; i < 260; i++) {
    const p = new THREE.Mesh(sphere(0.09 + rnd(i) * 0.07, 8, 6), glowMat(i % 7 ? 0xff2d3a : 0xffc04d, 2.4));
    p.userData = { a: rnd(i + 11) * TAU, r: 2.4 + rnd(i + 22) * 4.2, y: (rnd(i + 33) - 0.5) * 8, s: 1.2 + rnd(i + 44) * 1.6 };
    current.add(p);
  }
  heartSet.add(current);


  // key shaft from the chamber opening
  const hShaft = lightShaft(0xff8f7a, 5.0, 18, 0.09);
  hShaft.position.set(-1.5, 6.5, -1.5);
  hShaft.rotation.z = 0.2;
  heartSet.add(hShaft);

  // haze pockets so the chamber floor falls into darkness
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    heartSet.add(hazeSprite(0xff3048, 8 + rnd(i) * 5, 0.05, new THREE.Vector3(Math.cos(a) * 6.5, -4 + rnd(i + 2) * 2, Math.sin(a) * 6.5)));
  }
  heartSet.add(hazeSprite(0xffb070, 12, 0.05, new THREE.Vector3(0, 6.5, 0)));

  heartSet.userData = { current, chamber: wall, veins, bands };
}
heartSet.visible = false;
scene.add(heartSet);

// ---- alveoli field
const lungSet = new THREE.Group();
{
  const balloonMat = new THREE.MeshStandardMaterial({
    color: 0xe08fa2, transparent: true, opacity: 0.34, roughness: 0.16,
    emissive: 0xb03a55, emissiveIntensity: 0.18, depthWrite: false,
    side: THREE.DoubleSide,
    map: scaleTex(TEX.veinMap.clone(), 2, 1),
    normalMap: scaleTex(TEX.fleshNormal.clone(), 2, 1), normalScale: new THREE.Vector2(1.0, 1.0),
  });
  const alveoli = [];
  // cluster centres give the field lobes instead of an even soup
  const lobes = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU + rnd(i) * 0.5;
    const rad = 4.5 + rnd(i + 30) * 8;
    lobes.push(new THREE.Vector3(Math.cos(a) * rad, (rnd(i + 50) - 0.5) * 7, Math.sin(a) * rad - 4));
  }
  for (let i = 0; i < 260; i++) {
    const r = 0.34 + rnd(i) * 0.78;
    const c = lobes[i % lobes.length];
    const b = new THREE.Mesh(organSphere(r, 20, 16, 0.09, 3.3, i * 0.7), balloonMat);
    const j = new THREE.Vector3(rnd(i + 5) - 0.5, rnd(i + 9) - 0.5, rnd(i + 13) - 0.5)
      .normalize().multiplyScalar(2.2 * Math.pow(rnd(i + 17), 0.7));
    b.position.copy(c).add(j);
    b.position.y *= 0.85;
    // keep a clear tunnel between lens and hero so bubbles don't stack on the lens
    if (Math.hypot(b.position.x, b.position.z - 5) < 3.0) continue;
    b.userData = { base: b.position.clone(), phase: rnd(i + 21) * TAU, r };
    lungSet.add(b);
    alveoli.push(b);
  }
  // ducts with textured walls
  const ductMat = mat(0xd98a99, {
    roughness: 0.4, metalness: 0.04,
    map: scaleTex(TEX.fleshMap.clone(), 2, 1), normalMap: scaleTex(TEX.fleshNormal.clone(), 2, 1),
    normalScale: new THREE.Vector2(0.8, 0.8),
  });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 9, 16), ductMat);
    tube.position.set(Math.cos(a) * 5, -2.5, Math.sin(a) * 5);
    tube.rotation.z = Math.cos(a) * 0.5;
    tube.rotation.x = Math.sin(a) * 0.5;
    lungSet.add(tube);
  }
  // depth haze: big soft pink blobs behind the field
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    lungSet.add(hazeSprite(0xff7fa0, 9 + rnd(i) * 8, 0.045,
      new THREE.Vector3(Math.cos(a) * 10, (rnd(i + 1) - 0.5) * 6, Math.sin(a) * 10 - 8)));
  }
  // fresnel rim shells on the largest balloons for silhouette separation
  {
    const rimMat = fresnelMat(0xffc0d0, 1.4, 2.8);
    for (const b of alveoli) {
      if (b.userData.r < 0.92) continue;
      const shell = new THREE.Mesh(b.geometry, rimMat);
      shell.scale.setScalar(1.03);
      b.add(shell);
    }
  }
  // backlit shafts through the alveoli field
  for (let i = 0; i < 3; i++) {
    const sh = lightShaft(0xffb0c8, 4.5 + i, 24, 0.07 - i * 0.012);
    sh.position.set(-5 + i * 6, 5, -9 - i * 2);
    sh.rotation.z = 0.5 - i * 0.32;
    sh.rotation.x = -0.5;
    lungSet.add(sh);
  }
  // backlit dust
  const dust = new THREE.Group();
  for (let i = 0; i < 80; i++) {
    const m = new THREE.Mesh(sphere(0.02 + rnd(i) * 0.025, 6, 5), glowMat(0xffd0dc, 1.4));
    m.position.set((rnd(i + 5) - 0.5) * 20, (rnd(i + 15) - 0.5) * 12, (rnd(i + 25) - 0.5) * 16 - 4);
    dust.add(m);
  }
  lungSet.add(dust);
  lungSet.userData = { alveoli, dust };
}
lungSet.visible = false;
scene.add(lungSet);

// ---- vessel highway
const vesselSet = new THREE.Group();
{
  // Wet inner vessel wall. UVs of TubeGeometry run u=length, v=around, so
  // repeat high on u (~every 2.5 units) to avoid smearing the texture.
  const tubeMat = new THREE.MeshPhysicalMaterial({
    color: 0x7a1522, roughness: 0.34, metalness: 0.02, side: THREE.BackSide,
    emissive: 0x3a0810, emissiveIntensity: 0.6, envMapIntensity: 1.6,
    clearcoat: 0.9, clearcoatRoughness: 0.22,
    map: scaleTex(TEX.fleshMap.clone(), 26, 3),
    normalMap: scaleTex(TEX.fiberNormal.clone(), 26, 3), normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: scaleTex(TEX.veinMap.clone(), 13, 3),
  });
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3, -9, 26), new THREE.Vector3(2, -4, 14), new THREE.Vector3(-2, 0, 2),
    new THREE.Vector3(3, 3, -10), new THREE.Vector3(-1, 6, -22), new THREE.Vector3(2, 8, -34),
  ]);
  // undulating road surface: displace along the radial direction
  const ROAD_SEG = 220, ROAD_RAD = 24;
  const roadGeo = new THREE.TubeGeometry(path, ROAD_SEG, 5.2, ROAD_RAD, false);
  const rp = roadGeo.attributes.position;
  // tube UVs: u along path, v around; compute displacement from uv
  const ruv = roadGeo.attributes.uv;
  const v3 = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) {
    v3.fromBufferAttribute(rp, i);
    const u = ruv.getX(i), vv = ruv.getY(i);
    const n = fbm(u * 18, vv * 3, 4, 3);
    const ridge = Math.sin(vv * TAU * 7 + u * 22) * 0.5 + 0.5;
    // find tube centre at this point: sample curve
    const c = path.getPointAt(u);
    const dir = v3.clone().sub(c);
    const len = dir.length();
    const rad = 5.2 * (1 + (n - 0.5) * 0.22 - ridge * 0.05);
    dir.setLength(rad).add(c);
    rp.setXYZ(i, dir.x, dir.y, dir.z);
  }
  roadGeo.computeVertexNormals();
  const road = new THREE.Mesh(roadGeo, tubeMat);
  vesselSet.add(road);

  // annular ribs: thin torus rings along the road give strong speed + scale cues
  const ribMat = mat(0x5e0f18, {
    roughness: 0.45, emissive: 0x33060c, emissiveIntensity: 0.7,
  });
  for (let i = 0; i < 26; i++) {
    const t = 0.02 + i * 0.038;
    const p = path.getPointAt(Math.min(t, 0.999));
    const tanP = path.getTangentAt(Math.min(t, 0.999));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.85, 0.18, 8, 40), ribMat);
    ring.position.copy(p);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tanP);
    vesselSet.add(ring);
  }

  // branching exits, capped so the tube never shows a raw hole
  const exitMat = mat(0x8a1622, {
    roughness: 0.5, emissive: 0x2a0408, emissiveIntensity: 0.5,
    normalMap: scaleTex(TEX.fleshNormal.clone(), 3, 3), normalScale: new THREE.Vector2(1.2, 1.2),
  });
  for (let i = 0; i < 9; i++) {
    const t = 0.1 + i * 0.09;
    const p = path.getPointAt(t);
    const a = (i % 2 ? 1 : -1) * (0.5 + rnd(i) * 0.6);
    const side = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 8, 20, 1, true), exitMat);
    side.position.copy(p).add(new THREE.Vector3(Math.cos(a) * 9, Math.sin(a) * 5, -1));
    side.rotation.z = Math.cos(a) * 1.1;
    side.rotation.x = Math.sin(a) * 0.8;
    side.material.side = THREE.DoubleSide;
    vesselSet.add(side);
  }
  // streaming cells
  const stream = new THREE.Group();
  for (let i = 0; i < 360; i++) {
    const c = new THREE.Mesh(sphere(0.07 + rnd(i) * 0.09, 8, 6), glowMat(i % 5 ? 0xff3742 : 0xfff0b8, 1.9));
    c.userData = { t: rnd(i), off: new THREE.Vector3((rnd(i + 3) - .5) * 4.2, (rnd(i + 7) - .5) * 4.2, (rnd(i + 9) - .5) * 4.2), s: 0.02 + rnd(i + 13) * 0.05 };
    stream.add(c);
  }
  vesselSet.add(stream);

  // tissue mass behind the tube so exits and the far wall read as flesh
  const tissue = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 5, 10, 18), mat(0x6a1b26, {
      roughness: 0.7, map: scaleTex(TEX.fleshMap.clone(), 2, 2),
    }));
    const t = (i / 10);
    const p = path.getPointAt(t);
    m.position.copy(p).add(new THREE.Vector3((i % 2 ? 1 : -1) * 6.4, -1 + rnd(i) * 2, 0));
    m.rotation.z = (i % 2 ? 1 : -1) * 1.35;
    tissue.add(m);
  }
  vesselSet.add(tissue);

  // haze along the highway: red pockets for depth
  for (let i = 0; i < 9; i++) {
    const t = 0.05 + i * 0.1;
    const p = path.getPointAt(Math.min(t, 1));
    vesselSet.add(hazeSprite(0xff2a3c, 8 + rnd(i) * 6, 0.1,
      p.clone().add(new THREE.Vector3((rnd(i + 3) - .5) * 5, 1.5 + rnd(i + 6) * 3, 0))));
  }
  vesselSet.userData = { path, stream, road, tissue };
}
vesselSet.visible = false;
scene.add(vesselSet);

// ---- brain control room
const brainSet = new THREE.Group();
{
  const bg = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32), new THREE.MeshStandardMaterial({
    color: 0x081228, emissive: 0x0c2458, emissiveIntensity: 1.15, side: THREE.BackSide, roughness: 1,
    map: scaleTex(TEX.fleshMap.clone(), 3, 3),
  }));
  brainSet.add(bg);

  // glowing synapse web + connective axons
  const web = new THREE.Group();
  const nodes = [];
  for (let i = 0; i < 80; i++) {
    const p = new THREE.Vector3((rnd(i) - .5) * 30, (rnd(i + 7) - .5) * 18, -4 - rnd(i + 13) * 20);
    const n = new THREE.Mesh(sphere(0.08 + rnd(i + 17) * 0.1, 8, 6), glowMat(i % 3 ? 0x5fa8ff : 0xa9e6ff, 2.8));
    n.position.copy(p);
    web.add(n);
    nodes.push(p);
  }
  const axonMat = new THREE.MeshStandardMaterial({
    color: 0x1a2f6e, emissive: 0x2a5ad0, emissiveIntensity: 0.45, roughness: 0.5,
    transparent: true, opacity: 0.35,
  });
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < Math.min(nodes.length, i + 5); j++) {
      if (rnd2(i, j) > 0.55) continue;
      const a = nodes[i], b = nodes[j];
      if (a.distanceTo(b) > 9) continue;
      const mid = a.clone().add(b).multiplyScalar(0.5);
      mid.x += (rnd2(j, i) - 0.5) * 2; mid.y += (rnd2(i, j + 9) - 0.5) * 2;
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      web.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.018, 5, false), axonMat));
    }
  }
  brainSet.add(web);

  // glowing floor pool + haze
  const pool = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({
    color: 0x2244aa, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = -4.2;
  brainSet.add(pool);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    brainSet.add(hazeSprite(0x2a4fd0, 12 + rnd(i) * 10, 0.1, new THREE.Vector3(Math.cos(a) * 10, 2 + rnd(i + 2) * 4, -8 - rnd(i + 4) * 8)));
  }
  // god-rays from above
  for (let i = 0; i < 4; i++) {
    const sh = lightShaft(0x4f7bff, 3.2 + i * 0.8, 30, 0.055);
    sh.position.set(-8 + i * 5.5, 9, -8 - i * 3);
    sh.rotation.z = 0.32 - i * 0.16;
    sh.rotation.x = -0.42;
    brainSet.add(sh);
  }
  brainSet.userData = { web };
}
brainSet.visible = false;
scene.add(brainSet);
// ---- tissue (immune fight)
const tissueSet = new THREE.Group();
{
  // meaty wall: big cylinder with per-vertex cellular bulge
  const wallGeo = new THREE.CylinderGeometry(10.5, 10.5, 16, 128, 48, true);
  const wp = wallGeo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < wp.count; i++) {
    v.fromBufferAttribute(wp, i);
    const ang = Math.atan2(v.z, v.x);
    const n = fbm((ang / TAU + 0.5) * 5.5, (v.y + 8) * 0.16, 4, 4);
    const cellBump = Math.pow(Math.abs(Math.sin(ang * 14) * Math.sin(v.y * 2.2 + Math.cos(ang * 6) * 1.5)), 0.6);
    const bump = (n - 0.5) * 0.55 + cellBump * 0.32;
    const rr = 10.5 + bump;
    v.x = Math.cos(ang) * rr; v.z = Math.sin(ang) * rr;
    wp.setXYZ(i, v.x, v.y, v.z);
  }
  wallGeo.computeVertexNormals();
  const wallTex = scaleTex(TEX.fleshMap.clone(), 4, 3);
  const wallMat = mat(0xa86270, {
    roughness: 0.42, metalness: 0.05, side: THREE.BackSide,
    emissive: 0x3c1018, emissiveIntensity: 0.5,
    map: wallTex,
    normalMap: scaleTex(TEX.fleshNormal.clone(), 9, 7), normalScale: new THREE.Vector2(2.8, 2.8),
    roughnessMap: scaleTex(TEX.veinMap.clone(), 9, 7),
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  tissueSet.add(wall);

  // clustered cells on the wall (nodules)
  const cells = new THREE.Group();
  const cellMat = mat(0xd98b98, {
    roughness: 0.38, metalness: 0.04, emissive: 0x3a1018, emissiveIntensity: 0.5,
    map: scaleTex(TEX.fleshMap.clone(), 3, 2),
    normalMap: scaleTex(TEX.fleshNormal.clone(), 3, 2), normalScale: new THREE.Vector2(1.4, 1.4),
  });
  for (let i = 0; i < 110; i++) {
    const a = rnd(i) * TAU;
    const y = (rnd(i + 3) - .5) * 13;
    const rr = 9.85 + rnd(i + 7) * 0.4;
    const cell = new THREE.Mesh(organSphere(0.55 + rnd(i + 11) * 0.5, 14, 10, 0.12, 3.7, i), cellMat);
    cell.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
    cells.add(cell);
  }
  tissueSet.add(cells);

  // vein network running down the wall, emissive
  const veinMat = new THREE.MeshStandardMaterial({
    color: 0x5a1520, emissive: 0xff3048, emissiveIntensity: 0.8, roughness: 0.35,
  });
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * TAU;
    const pts = [];
    let ang = a0, y = 7;
    for (let j = 0; j < 8; j++) {
      pts.push(new THREE.Vector3(Math.cos(ang) * 9.6, y, Math.sin(ang) * 9.6));
      ang += (rnd2(i, j) - 0.5) * 0.55; y -= 2.0;
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    tissueSet.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.05 + rnd(i + 9) * 0.05, 6, false), veinMat));
  }

  // damage glow
  const wound = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), glowMat(0x58ff6a, 4.5));
  wound.position.set(0, -0.1, -10.2);
  tissueSet.add(wound);
  const woundHaze = hazeSprite(0x58ff6a, 9, 0.22, new THREE.Vector3(0, -0.1, -9.0));
  tissueSet.add(woundHaze);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    tissueSet.add(hazeSprite(0xff4a5e, 9 + rnd(i) * 6, 0.06, new THREE.Vector3(Math.cos(a) * 7, -1 + rnd(i + 1) * 3, Math.sin(a) * 7 - 4)));
  }
  for (let i = 0; i < 3; i++) {
    const sh = lightShaft(0xff8f9a, 5 + i, 26, 0.07 - i * 0.015);
    sh.position.set(-6 + i * 6, 6, -7 - i * 2);
    sh.rotation.z = 0.45 - i * 0.4;
    sh.rotation.x = -0.35;
    tissueSet.add(sh);
  }
  // green bounce light from the wound onto the characters' backs
  const woundLight = new THREE.PointLight(0x54ff6a, 26, 16, 1.8);
  woundLight.position.set(0, 0, -8);
  tissueSet.add(woundLight);
  tissueSet.userData = { cells, wound, woundHaze };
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
    const rad = setName === 'outro' ? lerp(9.5, 17.0, easeOut(u)) : lerp(17.5, 9.0, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(2.8, 1.6, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(0, lerp(1.0, 0.7, smooth(u)), 0);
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
    const a = lerp(-0.22, 0.12, smooth(u));
    const rad = lerp(7.2, 6.4, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.3, 0.55, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(-0.2, 0.3, 0.6);
    camera.position.add(shake(0.06, 7.2));
  }
}

// ---------------------------------------------------------------- per-frame update
function update(t) {
  // pick shot
  let shot = SHOTS[SHOTS.length - 1];
  for (const s of SHOTS) if (t >= s.t0 && t < s.t1) { shot = s; break; }
  const u = clamp((t - shot.t0) / (shot.t1 - shot.t0));
  const local = t - shot.t0;

  // lighting + atmosphere per shot
  applyRig(shot.set);

  // show only the active set
  for (const s of [bodyGroup, heartSet, lungSet, vesselSet, brainSet, tissueSet]) s.visible = false;
  const active = setFor(shot.set);
  active.visible = true;
  for (const c of [CAP, NEU, SPK, GERM]) c.visible = false;

  // slow flash between scenes
  const cutFade = Math.min(smooth(local / 0.3), smooth((shot.t1 - t) / 0.3));
  bloom.strength = lerp(0.22, 0.42, cutFade);
  grade.uniforms.uTime.value = t;

  // ---------------- scene specifics
  if (shot.set === 'studio' || shot.set === 'outro') {
    const b = active.userData.body;
    b.rotation.y += 0.0035;
    const pulse = 1 + Math.sin(t * 6.4) * 0.09;
    b.userData.heart.scale.setScalar(pulse);
    b.userData.heart.scale.y *= 1.25;
    const breath = 1 + Math.sin(t * 1.6) * 0.035;
    b.userData.lungL.scale.set(0.8 * breath, 1.5 * breath, 0.7 * breath);
    b.userData.lungR.scale.copy(b.userData.lungL.scale);
    b.userData.gut.rotation.z += 0.012;
    b.userData.brain.rotation.y -= 0.004;
    // motes drift
    active.userData.motes.children.forEach((m, i) => {
      const d = m.userData;
      m.position.y = d.base.y + Math.sin(t * 0.5 + d.ph) * 0.35;
      m.position.x = d.base.x + Math.cos(t * 0.35 + d.ph) * 0.3;
    });

    // Captain Cell floats and tips hat in outro
    CAP.visible = true;
    const appear = shot.set === 'studio' ? smooth((u - 0.55) / 0.3) : 1;
    CAP.position.set(lerp(2.4, 1.15, smooth(u)), lerp(1.55, 1.02, smooth(u)), lerp(2.6, 1.5, smooth(u)));
    CAP.rotation.y = lerp(0.5, -0.35, smooth(u));
    CAP.scale.setScalar(lerp(0.001, 0.44, Math.max(appear, 0.001)));
    CAP.position.y += Math.sin(t * 2.2) * 0.05;

    active.userData.body.scale.setScalar(1);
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
      const { base, phase, r } = b.userData;
      const br = 1 + Math.sin(t * 1.9 + phase) * 0.09;
      b.scale.setScalar(br);
      b.position.copy(base).add(new THREE.Vector3(0, Math.sin(t * 0.9 + phase) * 0.12, 0));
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
    stream.children.forEach(c => {
      const { t: tt, off, s } = c.userData;
      const k = (tt + local * s) % 1;
      const p = path.getPointAt(k);
      c.position.copy(p).add(off);
      c.scale.setScalar(0.8 + Math.sin(local * 5 + tt * 12) * 0.25);
    });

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
    const web = active.userData.web;
    web.children.forEach((n, i) => {
      if (n.geometry?.type === 'TubeGeometry') return;
      const s = 0.7 + Math.sin(t * 5 + i * 1.7) * 0.4;
      n.scale.setScalar(Math.max(0.2, s));
    });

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
    const { wound } = active.userData;
    const hack = 1 + Math.sin(t * 9) * 0.12;
    wound.scale.setScalar(hack);

    // Portrait framing leaves ~27 deg of horizontal FOV, so both actors must
    // stay close to the view axis. Germ sits just left of centre, near the lens.
    GERM.visible = true;
    const gIn = smooth(local / 1.2);
    const germPos = new THREE.Vector3(lerp(-1.55, -1.05, easeOut(gIn)), 0.1 + Math.sin(local * 3.4) * 0.08, lerp(1.7, 1.0, gIn));
    GERM.position.copy(germPos);
    GERM.rotation.y = -0.9;
    GERM.rotation.z = Math.sin(local * 5.1) * 0.16;
    GERM.scale.setScalar(1.15);

    // Spike slides in from the right and engulfs
    SPK.visible = true;
    const sIn = smooth((local - 1.4) / 2.2);
    const engulf = smooth((local - 4.0) / 1.6);
    const from = new THREE.Vector3(1.9, 1.1, 3.2);
    const to = new THREE.Vector3(germPos.x + 0.75, germPos.y + 0.1, germPos.z);
    const target = from.clone().lerp(to, sIn);
    const wobble = new THREE.Vector3(Math.sin(local * 4) * 0.25, Math.cos(local * 3.2) * 0.2, 0);
    SPK.position.copy(target).add(wobble);
    SPK.rotation.y = lerp(2.6, 0.6, sIn);
    SPK.rotation.z = Math.sin(local * 3) * 0.2;
    const swell = 1 + engulf * 0.3;
    SPK.scale.setScalar(lerp(0.42, 0.52, sIn) * swell);
    SPK.userData.spikes.forEach((c, i) => {
      const base = 0.62 + 0.42;
      c.position.copy(c.position.clone().normalize().multiplyScalar(base + Math.sin(t * 6 + i) * 0.02 + engulf * 0.12));
    });
    // germ shrinks as it gets engulfed
    GERM.scale.setScalar(lerp(1.15, 0.42, engulf));
    GERM.position.x = lerp(germPos.x, SPK.position.x - 0.15, engulf);
    GERM.position.y = lerp(germPos.y, SPK.position.y, engulf);
  }

  // hero light follows whichever character carries the shot
  let hero = CAP.position;
  if (shot.set === 'brain') hero = NEU.position;
  else if (shot.set === 'tissue') hero = GERM.position;
  aimHero(hero, shot.set);

  // grade: per-shot tint and intensity
  const tintMap = {
    studio: [1.0, 1.0, 1.06], outro: [1.06, 1.0, 0.96],
    heart: [1.08, 0.94, 0.92], lung: [1.06, 0.96, 0.99],
    vessel: [1.1, 0.9, 0.9], brain: [0.94, 0.99, 1.1], tissue: [1.06, 0.94, 0.94],
  };
  const tint = tintMap[shot.set] || [1, 1, 1];
  grade.uniforms.uTint.value.setRGB(tint[0], tint[1], tint[2]);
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
