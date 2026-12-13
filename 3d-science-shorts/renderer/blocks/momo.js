// Momo: a vinyl-toy character in a pastel park, built to the toy-character rules.
//  - head is about 70% of the height
//  - the face is drawn on a canvas texture, not modelled
//  - vinyl material: roughness 0.42, clearcoat 0.3, metalness 0
//  - soft contact shadow that reacts to height
//  - every action uses anticipation, move, overshoot, settle
// Seeded and deterministic.
import * as T from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = x => Math.min(1, Math.max(0, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const backOut = (x, s = 1.7) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const pulse = (t, a, b) => Math.sin(Math.PI * seg(t, a, b));

function vinyl(color, rough = 0.42) {
  return new T.MeshPhysicalMaterial({
    color, roughness: rough, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.4,
  });
}

function mesh(geo, m) {
  const o = new T.Mesh(geo, m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

function ball(r, m, x, y, z, sx = 1, sy = 1, sz = 1) {
  const o = mesh(new T.SphereGeometry(r, 40, 28), m);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
}

// ------------------------------------------------------------- face texture
function faceTexture(mood) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  const ink = '#2a120d';

  const eye = (x, y, rx, ry, pupilY) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = '#fffdf8';
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = ink;
    g.stroke();
    g.beginPath();
    g.ellipse(x, y + pupilY, rx * 0.52, ry * 0.56, 0, 0, Math.PI * 2);
    g.fillStyle = '#241a14';
    g.fill();
    g.beginPath();
    g.arc(x - rx * 0.22, y - ry * 0.24, rx * 0.17, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.beginPath();
    g.arc(x + rx * 0.2, y + ry * 0.2, rx * 0.09, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
  };

  if (mood === 'sleepy') {
    g.lineWidth = 14;
    g.strokeStyle = ink;
    g.lineCap = 'round';
    for (const x of [188, 328]) {
      g.beginPath();
      g.arc(x, 300, 52, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
  } else {
    eye(188, 294, 80, 88, 10);
    eye(332, 300, 72, 80, 12);
  }

  // cheeks: warm pink, low and wide
  for (const x of [126, 392]) {
    const grad = g.createRadialGradient(x, 392, 2, x, 392, 44);
    grad.addColorStop(0, 'rgba(255,120,120,0.40)');
    grad.addColorStop(1, 'rgba(255,120,120,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, 392, 44, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = ink;
  g.fillStyle = ink;
  if (mood === 'wow') {
    g.beginPath();
    g.ellipse(258, 400, 30, 34, 0, 0, Math.PI * 2);
    g.fillStyle = '#7a3a35';
    g.fill();
    g.lineWidth = 7;
    g.stroke();
  } else if (mood === 'sleepy') {
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(232, 402);
    g.quadraticCurveTo(258, 410, 284, 402);
    g.stroke();
  } else {
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(220, 390);
    g.quadraticCurveTo(258, 420, 296, 390);
    g.stroke();
  }

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- character
function buildMomo() {
  const g = new T.Group();
  const hero = new T.Group();
  g.add(hero);

  const C = { body: 0x4fc3b8, belly: 0xd8f6ef, foot: 0x3aa79d };
  const headR = 0.62;

  // head = most of the body, slightly wider than tall
  const head = ball(headR, vinyl(C.body), 0, 0, 0, 1.02, 0.97, 0.95);
  hero.add(head);

  // face patch that hugs the head surface
  const faceGeo = new T.PlaneGeometry(0.92, 0.92, 10, 10);
  const pos = faceGeo.attributes.position;
  const R = headR * 0.995;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const z = Math.sqrt(Math.max(0.0004, R * R - x * x * 0.98 - y * y * 0.98));
    pos.setZ(i, z);
  }
  faceGeo.computeVertexNormals();
  const faces = {
    happy: faceTexture('happy'),
    wow: faceTexture('wow'),
    sleepy: faceTexture('sleepy'),
  };
  const faceMat = new T.MeshBasicMaterial({
    map: faces.happy, transparent: true, depthWrite: false, toneMapped: false,
  });
  const face = new T.Mesh(faceGeo, faceMat);
  face.position.y = -0.02;
  hero.add(face);

  // small body under the head
  const body = ball(0.34, vinyl(C.belly, 0.46), 0, -0.66, 0, 1, 0.72, 0.95);
  hero.add(body);

  // floating mitten hands and stubby feet (the gap is part of the toy look)
  const handL = ball(0.135, vinyl(C.body, 0.4), -0.52, -0.6, 0.06, 1, 0.9, 0.9);
  const handR = ball(0.135, vinyl(C.body, 0.4), 0.52, -0.6, 0.06, 1, 0.9, 0.9);
  hero.add(handL, handR);
  const footL = ball(0.17, vinyl(C.foot, 0.45), -0.22, -0.92, 0.12, 1, 0.6, 1.15);
  const footR = ball(0.17, vinyl(C.foot, 0.45), 0.22, -0.92, 0.12, 1, 0.6, 1.15);
  hero.add(footL, footR);

  // a tiny scarf: the one asymmetry
  const scarf = mesh(new T.TorusGeometry(0.25, 0.055, 10, 26), vinyl(0xf5a25c, 0.5));
  scarf.rotation.x = Math.PI / 2.35;
  scarf.position.set(0, -0.5, 0.02);
  hero.add(scarf);

  return { g, hero, head, faceMat, faces, handL, handR, footL, footR, body };
}

// -------------------------------------------------------------------- park
function buildPark(r) {
  const g = new T.Group();

  const ground = mesh(new T.PlaneGeometry(50, 50), vinyl(0xa8dcb0, 0.62));
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);

  // soft hills: big flattened spheres in the background
  for (const [x, z, s, col] of [[-9, -14, 8, 0x9bd6a6], [8, -17, 10, 0x93cf9f], [0, -22, 13, 0x8cc79a]]) {
    const hill = ball(s, vinyl(col, 0.7), x, -s * 0.68, z, 1.6, 0.8, 1);
    hill.castShadow = false;
    g.add(hill);
  }

  // a puddle for Momo to wait by
  const puddle = new T.Mesh(
    new T.CircleGeometry(0.55, 40),
    new T.MeshPhysicalMaterial({ color: 0x9ad3e2, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0.05, 0.006, 0.62);
  puddle.scale.set(1.3, 0.85, 1);
  g.add(puddle);

  // small flowers near the camera, for depth
  const petals = [0xffd45e, 0xff9fb1, 0xffffff, 0xc7a6ff];
  for (let i = 0; i < 14; i++) {
    const fx = -2.2 + r() * 4.4;
    const fz = -0.5 - r() * 2.2;
    if (Math.abs(fx) < 0.7 && fz > -1.4) continue;
    const head2 = ball(0.055 + r() * 0.03, vinyl(petals[i % petals.length], 0.55), fx, 0.09, fz);
    head2.castShadow = false;
    g.add(head2);
    const stem = mesh(new T.CylinderGeometry(0.009, 0.009, 0.12, 6), vinyl(0x5aa86d, 0.7));
    stem.position.set(fx, 0.055, fz);
    stem.castShadow = false;
    g.add(stem);
  }

  // rounded trees, close enough to frame the shot
  const trunkMat = vinyl(0xc09a72, 0.6);
  const leafMat = vinyl(0x5fbf7d, 0.55);
  for (const [x, z, s] of [[-2.5, -3.0, 1.15], [2.6, -3.6, 1.3], [3.6, 0.6, 0.9]]) {
    const t = new T.Group();
    t.position.set(x, 0, z);
    t.scale.setScalar(s);
    const trunk = mesh(new T.CylinderGeometry(0.13, 0.17, 0.9, 14), trunkMat);
    trunk.position.y = 0.45;
    t.add(trunk);
    const crown = ball(0.62, leafMat, 0, 1.35, 0, 1, 0.92, 1);
    t.add(crown);
    const crown2 = ball(0.4, leafMat, 0.3, 1.05, 0.22, 1, 0.9, 1);
    t.add(crown2);
    g.add(t);
  }

  // clouds that drift, high and small
  const clouds = [];
  const cloudMat = new T.MeshBasicMaterial({ color: 0xfdfdff, toneMapped: false });
  for (let i = 0; i < 6; i++) {
    const c = new T.Group();
    c.position.set(-10 + i * 4.0 + r() * 1.0, 3.3 + r() * 1.2, -12 - r() * 5);
    for (let k = 0; k < 4; k++) {
      const puff = new T.Mesh(new T.SphereGeometry(0.5 + r() * 0.28, 16, 12), cloudMat);
      puff.position.set((k - 1.5) * 0.46, (r() - 0.5) * 0.16, 0);
      puff.scale.set(1, 0.68, 1);
      c.add(puff);
    }
    g.add(c);
    clouds.push(c);
  }
  return { g, clouds };
}

// ---------------------------------------------------------------- umbrella
function buildUmbrella(color) {
  const g = new T.Group();
  const cloth = vinyl(color, 0.5);
  cloth.side = T.DoubleSide;
  const canopy = mesh(new T.SphereGeometry(0.5, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2.05), cloth);
  canopy.scale.set(1, 0.6, 1);
  g.add(canopy);
  const rim = mesh(new T.TorusGeometry(0.5, 0.022, 8, 32), vinyl(0xfffdf8, 0.4));
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const shaft = mesh(new T.CylinderGeometry(0.02, 0.02, 1.0, 8), vinyl(0xf3efe6, 0.4));
  shaft.position.y = -0.42;
  g.add(shaft);
  const tip = ball(0.04, vinyl(0xf3efe6, 0.4), 0, 0.34, 0);
  g.add(tip);
  const hook = mesh(new T.TorusGeometry(0.065, 0.02, 8, 14, Math.PI), vinyl(0xd9b26a, 0.35));
  hook.position.y = -0.94;
  g.add(hook);
  return g;
}

// distance from the group origin down to the lowest point of the feet
const BASE = 1.09;

export const blocks = {
  momo: { views: ['park', 'face', 'catch', 'fly'], defaults: {} },
};

export function createBlock(THREE, root, spec) {
  const r = rng(90210);
  const park = buildPark(r);
  root.add(park.g);

  const momo = buildMomo();
  root.add(momo.g);

  // soft contact shadow
  const blobCanvas = document.createElement('canvas');
  blobCanvas.width = blobCanvas.height = 128;
  const bg = blobCanvas.getContext('2d');
  const rad = bg.createRadialGradient(64, 64, 0, 64, 64, 64);
  rad.addColorStop(0, 'rgba(60,80,70,0.55)');
  rad.addColorStop(0.55, 'rgba(60,80,70,0.22)');
  rad.addColorStop(1, 'rgba(60,80,70,0)');
  bg.fillStyle = rad;
  bg.fillRect(0, 0, 128, 128);
  const blobTex = new T.CanvasTexture(blobCanvas);
  const blobMat = new T.MeshBasicMaterial({
    map: blobTex, transparent: true, depthWrite: false, toneMapped: false,
  });
  const blob = new T.Mesh(new T.PlaneGeometry(2.1, 1.5), blobMat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.012;
  root.add(blob);

  const COLORS = [0xef6b6b, 0x5b8def, 0x54c47a, 0xf3b13f];
  const umbrellas = [];
  for (let i = 0; i < 7; i++) {
    const u = buildUmbrella(COLORS[i % COLORS.length]);
    root.add(u);
    umbrellas.push({
      g: u,
      x: (r() - 0.5) * 9,
      z: -8 + r() * 5.5,
      phase: r(),
      speed: 0.05 + r() * 0.04,
      spin: (r() - 0.5) * 1.0,
      tilt: (r() - 0.5) * 0.4,
      scale: 0.55 + r() * 0.3,
    });
  }
  const hero = buildUmbrella(0xf3b13f);
  root.add(hero);

  const sky = document.createElement('canvas');
  sky.width = 64;
  sky.height = 160;
  const ctx = sky.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#8fd0f0');
  grad.addColorStop(0.55, '#c8e9f6');
  grad.addColorStop(0.8, '#f6f5e4');
  grad.addColorStop(1, '#f3efe0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 160);
  const pastel = new T.CanvasTexture(sky);
  pastel.colorSpace = T.SRGBColorSpace;

  function aim(camera, pos, target, fov) {
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.lookAt(target[0], target[1], target[2]);
    const dx = pos[0] - target[0], dy = pos[1] - target[1], dz = pos[2] - target[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  const blinkAt = (t, a) => Math.max(0, seg(t, a, a + 0.08) - seg(t, a + 0.08, a + 0.16));

  function poseMomo({ t, hop = 0, squash = 0, arms = 0, tilt = 0, mood = 'happy', faceUp = 0 }) {
    const b = Math.max(blinkAt(t, 2.3), blinkAt(t, 5.1), blinkAt(t, 7.7), blinkAt(t, 10.4));
    const breath = Math.sin(t * 2.1) * 0.015;
    const sy = 1 - squash + 0.06 * hop + breath;
    const sxz = 1 + squash * 0.55 - 0.03 * hop;
    momo.hero.scale.set(sxz, sy, sxz);
    momo.g.position.y = BASE + hop;
    // hands lift with the arms, offset a frame or two from the body
    const armLift = arms * 0.95;
    momo.handL.position.set(-0.52, -0.6 + armLift, 0.06 + arms * 0.14);
    momo.handR.position.set(0.52, -0.6 + armLift, 0.06 + arms * 0.14);
    momo.handL.rotation.z = arms * 0.5;
    momo.handR.rotation.z = -arms * 0.5;
    momo.footL.position.y = -0.92 - hop * 0.25;
    momo.footR.position.y = -0.92 - hop * 0.25;
    momo.g.rotation.z = tilt;
    momo.head.rotation.x = -0.12 * faceUp + Math.sin(t * 1.7) * 0.012;
    if (momo.faceMat.userData.mood !== mood) {
      momo.faceMat.map = momo.faces[mood];
      momo.faceMat.needsUpdate = true;
      momo.faceMat.userData.mood = mood;
    }
    momo.faceMat.opacity = 1 - b * 0.85;
  }

  function placeBlob(hop, scale) {
    blob.position.y = 0.012;
    const k = 1 / (1 + 1.1 * hop);
    blob.scale.set(scale * k, scale * k, 1);
    blobMat.opacity = 0.35 + 0.65 * k;
  }

  function fall(time, from, to, speed, offset) {
    const p = ((time * speed + offset) % 1 + 1) % 1;
    return from - (from - to) * p;
  }

  function showField(t, from, to) {
    for (const u of umbrellas) {
      u.g.visible = true;
      u.g.position.set(u.x, fall(t, from, to, u.speed * 1.6, u.phase), u.z);
      u.g.rotation.set(u.tilt, t * 0.35 + u.phase * 6.28, u.tilt * 0.6);
      u.g.scale.setScalar(u.scale);
    }
  }

  return function pose(view, u, t, camera, state = {}) {
    const rise = state.rise ?? 0;
    const mood = state.mood ?? 'happy';
    hero.visible = false;
    park.clouds.forEach((c, i) => { c.position.x += Math.sin(t * 0.2 + i) * 0.006; });

    if (view === 'park') {
      showField(t, 6.2, 2.4);
      const hop = Math.abs(Math.sin(t * 1.9)) * 0.05;
      poseMomo({ t, hop, squash: 0.02, mood, faceUp: 0.4 });
      placeBlob(hop, 1);
      return { keyTarget: [0, 0.95, 0], background: pastel, fog: 0xe9f6fb, focus: aim(camera, [0.55, 1.7, 7.2 - 0.6 * u], [0, 0.95, 0], 34), span: 4.0 };
    }

    if (view === 'face') {
      poseMomo({ t, hop: 0, squash: 0, mood, tilt: Math.sin(t * 0.9) * 0.06, faceUp: 0.6 });
      placeBlob(0, 1);
      return { keyTarget: [0, 1.1, 0], background: pastel, fog: 0xe9f6fb, focus: aim(camera, [0.2, 1.55, 4.3], [0, 1.2, 0], 30), span: 1.8 };
    }

    if (view === 'catch') {
      const drop = 1 - seg(t, 0, 1.6);
      hero.visible = true;
      hero.position.set(0.55, 1.98 + 1.05 * drop, 0.3);
      hero.rotation.set(0.05, 0.12, -0.06);
      hero.scale.setScalar(0.5);
      const arms = seg(t, 0.2, 1.1);
      const hop = pulse(t, 1.5, 1.75) * 0.07;
      poseMomo({ t, hop, squash: 0.06 * pulse(t, 1.72, 1.86), arms, mood, faceUp: 0.85 });
      placeBlob(hop, 1);
      return { keyTarget: [0, 1.05, 0], background: pastel, fog: 0xe9f6fb, focus: aim(camera, [0.4, 1.6, 5.4], [0, 1.05, 0], 34), span: 2.6 };
    }

    // fly: Momo rises under the umbrella, park shrinks below
    showField(t, 7.4, 3.0);
    const lift = 2.4 * clamp(rise);
    const hop = clamp(rise) > 0.05 ? 0 : Math.abs(Math.sin(t * 1.9)) * 0.03;
    poseMomo({ t, hop, squash: 0, arms: 1, mood: clamp(rise) > 0.6 ? 'wow' : 'happy', faceUp: 0.3 });
    momo.g.position.y = BASE + lift;
    hero.visible = true;
    hero.position.set(0.5, 1.98 + lift, 0.3);
    hero.rotation.set(0.04, 0.1 + 0.25 * rise, -0.06);
    hero.scale.setScalar(0.5);
    blob.scale.set(1.5, 1.5, 1);
    blobMat.opacity = 0.24;
    return { keyTarget: [0, 1.0 + lift, 0], background: pastel, fog: 0xe9f6fb, focus: aim(camera, [0.8, 2.0 + 2.4 * clamp(rise), 9.0 - 2.2 * clamp(rise)], [0, 0.95 + lift, 0], 36), span: 4.2 };
  };
}
