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

// generated studio environment so MeshStandard materials get real reflections
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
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
    color: 0xbcd8ff, transparent: true, opacity: 0.2, roughness: 0.18, metalness: 0.1,
    emissive: 0x2a4a8a, emissiveIntensity: 0.5,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x9dc4ff, wireframe: true, transparent: true, opacity: 0.65 });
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
  body.userData = { heart, lungL, lungR, brain, gut };
  bodyGroup.add(body);
}
bodyGroup.visible = false;
scene.add(bodyGroup);

// ---- heart chamber set
const heartSet = new THREE.Group();
{
  const wall = mat(0xc02a3a, { roughness: 0.62, side: THREE.BackSide, emissive: 0x4a0810, emissiveIntensity: 0.7 });
  const chamber = new THREE.Mesh(new THREE.CylinderGeometry(9, 7.4, 14, 40, 6, true), wall);
  chamber.position.y = 0;
  heartSet.add(chamber);
  // muscle bands
  const muscle = mat(0xe0454f, { roughness: 0.55, emissive: 0x3a0810, emissiveIntensity: 0.5 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const band = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 9, 8, 14), muscle);
    band.position.set(Math.cos(a) * 8.1, 0, Math.sin(a) * 8.1);
    band.rotation.z = Math.cos(a) * 0.35;
    band.rotation.x = Math.sin(a) * 0.35;
    heartSet.add(band);
  }
  // the "current"
  const current = new THREE.Group();
  for (let i = 0; i < 220; i++) {
    const p = new THREE.Mesh(sphere(0.09 + rnd(i) * 0.07, 8, 6), glowMat(i % 7 ? 0xff2d3a : 0xffc04d, 2.0));
    p.userData = { a: rnd(i + 11) * TAU, r: 2.4 + rnd(i + 22) * 4.2, y: (rnd(i + 33) - 0.5) * 8, s: 1.2 + rnd(i + 44) * 1.6 };
    current.add(p);
  }
  heartSet.add(current);
  heartSet.userData = { current, chamber };
}
heartSet.visible = false;
scene.add(heartSet);

// ---- alveoli field
const lungSet = new THREE.Group();
{
  const balloonMat = new THREE.MeshStandardMaterial({
    color: 0xffc0cb, transparent: true, opacity: 0.42, roughness: 0.25,
    emissive: 0xff7f94, emissiveIntensity: 0.65, depthWrite: false,
  });
  const alveoli = [];
  for (let i = 0; i < 120; i++) {
    const r = 0.5 + rnd(i) * 1.1;
    const b = new THREE.Mesh(sphere(r, 18, 14), balloonMat);
    const a = rnd(i + 5) * TAU, rad = 3 + rnd(i + 9) * 9;
    b.position.set(Math.cos(a) * rad, (rnd(i + 13) - 0.5) * 9, Math.sin(a) * rad - 3);
    b.userData = { base: b.position.clone(), phase: rnd(i + 21) * TAU, r };
    lungSet.add(b);
    alveoli.push(b);
  }
  // ducts
  const ductMat = mat(0xd98a99, { roughness: 0.5 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 8, 12), ductMat);
    tube.position.set(Math.cos(a) * 5, -2, Math.sin(a) * 5);
    tube.rotation.z = Math.cos(a) * 0.5;
    tube.rotation.x = Math.sin(a) * 0.5;
    lungSet.add(tube);
  }
  lungSet.userData = { alveoli };
}
lungSet.visible = false;
scene.add(lungSet);

// ---- vessel highway
const vesselSet = new THREE.Group();
{
  const tubeMat = mat(0x9e1b2a, { roughness: 0.5, side: THREE.DoubleSide });
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3, -9, 26), new THREE.Vector3(2, -4, 14), new THREE.Vector3(-2, 0, 2),
    new THREE.Vector3(3, 3, -10), new THREE.Vector3(-1, 6, -22), new THREE.Vector3(2, 8, -34),
  ]);
  const road = new THREE.Mesh(new THREE.TubeGeometry(path, 120, 5.2, 24, false), tubeMat);
  vesselSet.add(road);

  // branching exits
  for (let i = 0; i < 7; i++) {
    const t = 0.16 + i * 0.11;
    const p = path.getPointAt(t);
    const a = (i % 2 ? 1 : -1) * (0.5 + rnd(i) * 0.6);
    const side = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 7, 16), tubeMat);
    side.position.copy(p).add(new THREE.Vector3(Math.cos(a) * 7, Math.sin(a) * 4, -1));
    side.rotation.z = Math.cos(a) * 1.1;
    side.rotation.x = Math.sin(a) * 0.8;
    vesselSet.add(side);
  }
  // streaming cells
  const stream = new THREE.Group();
  for (let i = 0; i < 320; i++) {
    const c = new THREE.Mesh(sphere(0.07 + rnd(i) * 0.09, 8, 6), glowMat(i % 5 ? 0xff3742 : 0xfff0b8, 1.8));
    c.userData = { t: rnd(i), off: new THREE.Vector3((rnd(i + 3) - .5) * 4.2, (rnd(i + 7) - .5) * 4.2, (rnd(i + 9) - .5) * 4.2), s: 0.02 + rnd(i + 13) * 0.05 };
    stream.add(c);
  }
  vesselSet.add(stream);
  // tissue silhouettes passing by
  const tissue = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 5, 10, 18), mat(0x7a1f2c, { roughness: 0.7 }));
    const t = (i / 8);
    const p = path.getPointAt(t);
    m.position.copy(p).add(new THREE.Vector3((i % 2 ? 1 : -1) * 6.4, -1 + rnd(i) * 2, 0));
    m.rotation.z = (i % 2 ? 1 : -1) * 1.35;
    tissue.add(m);
  }
  vesselSet.add(tissue);
  vesselSet.userData = { path, stream, road };
}
vesselSet.visible = false;
scene.add(vesselSet);

// ---- brain control room
const brainSet = new THREE.Group();
{
  const bg = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 24), new THREE.MeshStandardMaterial({
    color: 0x0a1636, emissive: 0x0b1a44, emissiveIntensity: 1.0, side: THREE.BackSide, roughness: 1,
  }));
  brainSet.add(bg);
  // glowing synapse web
  const web = new THREE.Group();
  for (let i = 0; i < 60; i++) {
    const p = new THREE.Vector3((rnd(i) - .5) * 26, (rnd(i + 7) - .5) * 16, -6 - rnd(i + 13) * 16);
    const n = new THREE.Mesh(sphere(0.08 + rnd(i + 17) * 0.1, 8, 6), glowMat(i % 3 ? 0x5fa8ff : 0xa9e6ff, 2.6));
    n.position.copy(p);
    web.add(n);
  }
  brainSet.add(web);
  brainSet.userData = { web };
}
brainSet.visible = false;
scene.add(brainSet);

// ---- tissue (immune fight)
const tissueSet = new THREE.Group();
{
  const wallMat = mat(0xe08a9a, { roughness: 0.72, side: THREE.DoubleSide, emissive: 0x3a1218, emissiveIntensity: 0.6 });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 16, 48, 4, true), wallMat);
  tissueSet.add(wall);
  const cells = new THREE.Group();
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * TAU * 3;
    const cell = new THREE.Mesh(sphere(0.55 + rnd(i) * 0.35, 12, 10), mat(0xd98b98, { roughness: 0.66 }));
    cell.position.set(Math.cos(a) * 10.2, (rnd(i + 3) - .5) * 12, Math.sin(a) * 10.2);
    cells.add(cell);
  }
  tissueSet.add(cells);
  // damage glow
  const wound = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32), glowMat(0x58ff6a, 1.1));
  wound.position.set(0, 0, -10.6);
  wound.rotation.y = Math.PI;
  tissueSet.add(wound);
  tissueSet.userData = { cells, wound };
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
    const rad = setName === 'outro' ? lerp(9.5, 17.0, easeOut(u)) : lerp(19, 10.5, smooth(u));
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
    const a = lerp(-0.5, 0.35, smooth(u));
    const rad = lerp(6.2, 5.0, smooth(u));
    camera.position.set(Math.sin(a) * rad, lerp(1.1, 0.15, smooth(u)), Math.cos(a) * rad);
    camera.lookAt(-0.35, -0.1, 2.0);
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

  // show only the active set
  for (const s of [bodyGroup, heartSet, lungSet, vesselSet, brainSet, tissueSet]) s.visible = false;
  const active = setFor(shot.set);
  active.visible = true;
  for (const c of [CAP, NEU, SPK, GERM]) c.visible = false;

  // slow flash between scenes
  const cutFade = Math.min(smooth(local / 0.35), smooth((shot.t1 - t) / 0.35));
  bloom.strength = lerp(0.35, 0.62, cutFade);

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
