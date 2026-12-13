// A pastel toy town where umbrellas fall from the sky.
// Original character (Momo), original set. Blocky, rounded, high-key, for a
// young audience. Seeded and deterministic, so every render shard matches.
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
const lerp = (a, b, k) => a + (b - a) * clamp(k);

function mat(color, roughness = 0.62, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness, metalness: 0.04, ...extra });
}

function mesh(geo, m) {
  const o = new T.Mesh(geo, m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

function ball(r, m, seg = 20) { return mesh(new T.SphereGeometry(r, seg, seg), m); }

function roundBox(w, h, d, radius, m) {
  const shape = new T.BoxGeometry(w, h, d, 3, 3, 3);
  const p = shape.attributes.position;
  const hx = w / 2 - radius, hy = h / 2 - radius, hz = d / 2 - radius;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i,
      Math.max(-hx, Math.min(hx, p.getX(i))) + Math.sign(p.getX(i)) * radius * 0.55,
      Math.max(-hy, Math.min(hy, p.getY(i))) + Math.sign(p.getY(i)) * radius * 0.55,
      Math.max(-hz, Math.min(hz, p.getZ(i))) + Math.sign(p.getZ(i)) * radius * 0.55);
  }
  shape.computeVertexNormals();
  return mesh(shape, m);
}

// ---------------------------------------------------------------- umbrella
const UMBRELLA_COLORS = [0xef5b5b, 0x4f8ef7, 0x46c46d, 0xf2b23c, 0xb072e8, 0xff8fb0];

function buildUmbrella(color) {
  const g = new T.Group();
  const cloth = new T.MeshStandardMaterial({
    color, roughness: 0.55, side: T.DoubleSide,
  });
  const canopy = mesh(new T.SphereGeometry(0.52, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.05), cloth);
  canopy.scale.set(1, 0.62, 1);
  g.add(canopy);
  const rim = mesh(new T.TorusGeometry(0.52, 0.025, 8, 30), mat(0xffffff, 0.4));
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const pole = mesh(new T.CylinderGeometry(0.022, 0.022, 1.0, 8), mat(0xf4f1ea, 0.4));
  pole.position.y = -0.42;
  g.add(pole);
  const tip = ball(0.045, mat(0xf4f1ea, 0.4), 10);
  tip.position.y = 0.34;
  g.add(tip);
  const hook = mesh(new T.TorusGeometry(0.07, 0.022, 8, 14, Math.PI), mat(0xd9b26a, 0.35));
  hook.position.y = -0.94;
  g.add(hook);
  return g;
}

// ---------------------------------------------------------------- character
function buildMomo() {
  // A small round umbrella-keeper: soft cream body, big eyes, tiny feet.
  const g = new T.Group();
  const skin = mat(0xf9ead6, 0.6);
  const dark = mat(0x2a2436, 0.25);

  const hips = new T.Group();
  hips.position.y = 0;
  g.add(hips);

  const body = ball(0.42, skin, 32);
  body.position.y = 0.46;
  body.scale.set(1, 0.97, 0.97);
  hips.add(body);

  // a little cape collar, so the blob reads as a character, not a ball
  const collar = mesh(new T.TorusGeometry(0.30, 0.035, 8, 26),
    mat(0xf2b23c, 0.6));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.30;
  hips.add(collar);

  const head = new T.Group();
  head.position.y = 0.46;
  hips.add(head);

  const eyes = [];
  for (const dx of [-0.145, 0.145]) {
    const white = ball(0.105, mat(0xffffff, 0.2), 20);
    white.position.set(dx, 0.12, 0.315);
    head.add(white);
    const pupil = ball(0.05, dark, 14);
    pupil.position.set(dx, 0.105, 0.395);
    head.add(pupil);
    const glint = ball(0.016, mat(0xffffff, 0.1), 8);
    glint.position.set(dx + 0.018, 0.135, 0.432);
    head.add(glint);
    eyes.push({ white, pupil, glint });
  }
  for (const dx of [-0.245, 0.245]) {
    const cheek = ball(0.062, mat(0xf7a3a8, 0.5), 12);
    cheek.position.set(dx, -0.02, 0.285);
    cheek.scale.set(1, 0.7, 0.45);
    head.add(cheek);
  }
  const mouth = ball(0.032, mat(0x9c5a52, 0.5), 12);
  mouth.scale.set(1.7, 0.5, 0.4);
  mouth.position.set(0, -0.07, 0.365);
  head.add(mouth);

  const footMat = mat(0x6f9bd1, 0.55);
  const legL = ball(0.115, footMat, 14);
  legL.scale.set(1, 0.7, 1.15);
  legL.position.set(-0.16, 0.075, 0.02);
  hips.add(legL);
  const legR = ball(0.115, footMat, 14);
  legR.scale.set(1, 0.7, 1.15);
  legR.position.set(0.16, 0.075, 0.02);
  hips.add(legR);

  function arm(side) {
    const pivot = new T.Group();
    const part = mesh(new T.CapsuleGeometry(0.055, 0.16, 6, 12), skin);
    part.position.y = -0.1;
    pivot.add(part);
    const hand = ball(0.062, skin, 12);
    hand.position.y = -0.21;
    pivot.add(hand);
    pivot.position.set(side * 0.4, 0.46, 0);
    hips.add(pivot);
    return pivot;
  }
  const armL = arm(-1);
  const armR = arm(1);

  return { g, hips, head, legL, legR, armL, armR, eyes };
}

// ------------------------------------------------------------------- town
function buildTown(r) {
  const g = new T.Group();

  const ground = mesh(new T.PlaneGeometry(40, 40), mat(0x8ccfa2, 0.85));
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);

  const road = mesh(new T.PlaneGeometry(7.5, 26), mat(0xb4bdc9, 0.9));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.01, -3);
  g.add(road);

  const kerbL = roundBox(0.35, 0.16, 26, 0.05, mat(0xffffff, 0.6));
  kerbL.position.set(-3.9, 0.08, -3);
  g.add(kerbL);
  const kerbR = roundBox(0.35, 0.16, 26, 0.05, mat(0xffffff, 0.6));
  kerbR.position.set(3.9, 0.08, -3);
  g.add(kerbR);

  const houses = [
    [-6.4, -2.0, 0.0, 0xff9aa2, 0xf7f2e7],
    [-6.6, -8.0, 0.2, 0x9ad3f0, 0xf7f2e7],
    [-6.2, 3.6, -0.1, 0xf6c1d6, 0xf7f2e7],
    [6.4, -1.4, 0.0, 0xa7e8c1, 0xf7f2e7],
    [6.7, -7.4, -0.2, 0xffd6a0, 0xf7f2e7],
    [6.3, 3.9, 0.15, 0xc9b7f0, 0xf7f2e7],
  ];
  for (const [x, z, yaw, wallCol, roofCol] of houses) {
    const h = new T.Group();
    h.position.set(x, 0, z);
    h.rotation.y = yaw;
    const w = 3.0 + r() * 0.7, d = 3.0 + r() * 0.6, ht = 2.3 + r() * 0.7;
    const wall = roundBox(w, ht, d, 0.12, mat(wallCol, 0.75));
    wall.position.y = ht / 2;
    h.add(wall);
    const roof = mesh(new T.ConeGeometry(w * 0.78, 1.1, 4), mat(roofCol, 0.7));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = ht + 0.55;
    h.add(roof);
    const door = roundBox(0.5, 0.8, 0.08, 0.05, mat(0x8a6a52, 0.6));
    door.position.set(0, 0.4, d / 2 + 0.02);
    h.add(door);
    for (const wx of [-0.75, 0.75]) {
      const win = roundBox(0.55, 0.55, 0.08, 0.05,
        new T.MeshStandardMaterial({
          color: 0xfff4cf, emissive: 0xffdca8, emissiveIntensity: 0.5,
          roughness: 0.35, toneMapped: false,
        }));
      win.position.set(wx, ht * 0.62, d / 2 + 0.02);
      h.add(win);
    }
    const chim = roundBox(0.3, 0.7, 0.3, 0.04, mat(0xf3efe6, 0.7));
    chim.position.set(w * 0.24, ht + 0.75, -d * 0.2);
    h.add(chim);
    g.add(h);
  }

  const puddleMat = new T.MeshStandardMaterial({
    color: 0x8fd0f2, roughness: 0.08, metalness: 0.35,
    transparent: true, opacity: 0.85,
  });
  for (const [x, z, s] of [[-1.5, 1.8, 1.0], [1.9, -1.0, 0.75], [-0.6, -4.4, 1.2], [2.2, 2.6, 0.6]]) {
    const p = mesh(new T.CircleGeometry(s, 26), puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.025, z);
    p.scale.set(1.35, 1, 1);
    g.add(p);
  }

  const clouds = [];
  for (let i = 0; i < 5; i++) {
    const c = new T.Group();
    c.position.set((r() - 0.5) * 14, 6.2 + r() * 1.6, -10 - r() * 6);
    for (let k = 0; k < 4; k++) {
      const puff = ball(0.7 + r() * 0.5, mat(0xffffff, 0.9, { transparent: true, opacity: 0.9 }), 14);
      puff.position.set((k - 1.5) * 0.75, (r() - 0.5) * 0.3, (r() - 0.5) * 0.5);
      c.add(puff);
    }
    g.add(c);
    clouds.push(c);
  }
  return { g, clouds };
}

// ------------------------------------------------------------------ block
export const blocks = {
  toytown: {
    views: ['sky', 'street', 'momo', 'catch', 'lift'],
    defaults: {},
  },
};

export function createBlock(THREE, root, spec) {
  const r = rng(31415926);
  const town = buildTown(r);
  root.add(town.g);

  const momo = buildMomo();
  root.add(momo.g);

  const umbrellas = [];
  for (let i = 0; i < 14; i++) {
    const u = buildUmbrella(UMBRELLA_COLORS[i % UMBRELLA_COLORS.length]);
    u.visible = false;
    root.add(u);
    umbrellas.push({
      g: u,
      x: (r() - 0.5) * 11,
      z: -9 + r() * 12,
      phase: r(),
      speed: 0.06 + r() * 0.05,
      spin: (r() - 0.5) * 1.2,
      tilt: (r() - 0.5) * 0.5,
      scale: 0.85 + r() * 0.4,
    });
  }

  // the small yellow umbrella that finds Momo
  const hero = buildUmbrella(0xf2b23c);
  hero.visible = false;
  root.add(hero);

  const sky = document.createElement('canvas');
  sky.width = 64;
  sky.height = 160;
  const ctx = sky.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0.0, '#7fc9f2');
  grad.addColorStop(0.45, '#b9e4f7');
  grad.addColorStop(0.72, '#ffe6c8');
  grad.addColorStop(1.0, '#ffd9c0');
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

  function face(look) {
    // Big eyes follow a little, and blink now and then.
    const blink = Math.sin(look.stop) > 0.985 ? 0.1 : 1;
    for (const e of momo.eyes) {
      e.white.scale.y = blink;
      e.pupil.scale.y = blink;
      e.pupil.position.x = Math.sign(e.pupil.position.x) * 0.145 + (look.yaw || 0) * 0.018;
      e.pupil.position.y = 0.02 + (look.pitch || 0) * 0.02;
    }
  }

  function poseMomo({ rise = 0, arms = 0, walk = 0, t = 0, look = {} }) {
    momo.g.position.set(0, rise, 0);
    momo.g.rotation.y = 0;
    const hop = walk > 0 ? Math.abs(Math.sin(t * 3.4)) * 0.05 : Math.sin(t * 1.7) * 0.012;
    momo.hips.position.y = hop;
    momo.legL.position.y = 0.075 + Math.sin(t * 6) * 0.03 * walk;
    momo.legR.position.y = 0.075 - Math.sin(t * 6) * 0.03 * walk;
    momo.armL.rotation.z = 0.35 + arms * 1.25;
    momo.armR.rotation.z = -0.35 - arms * 1.25;
    momo.armL.rotation.x = Math.sin(t * 6) * 0.3 * walk;
    momo.armR.rotation.x = -Math.sin(t * 6) * 0.3 * walk;
    momo.head.rotation.x = -0.22 * (look.up || 0);
    momo.g.rotation.z = Math.sin(t * 1.4) * 0.02;
    face({ stop: t * 1.6, yaw: look.yaw || 0, pitch: look.pitch || 0 });
  }

  function fall(time, from, to, speed, offset) {
    const span = from - to;
    const p = ((time * speed + offset) % 1 + 1) % 1;
    return from - span * p;
  }

  return function pose(view, u, t, camera, state = {}) {
    const rise = state.rise ?? 0;
    const spin = t * 0.5;

    momo.g.visible = true;
    for (const item of umbrellas) item.g.visible = false;
    hero.visible = false;
    town.clouds.forEach((c, i) => { c.position.x += Math.sin(t * 0.25 + i) * 0.004; });

    if (view === 'sky') {
      for (const item of umbrellas) {
        item.g.visible = true;
        item.g.position.set(item.x, fall(t, 10, 3.2, item.speed * 2.2, item.phase), item.z);
        item.g.rotation.set(item.tilt, spin + item.phase * 6.28, item.tilt * 0.6);
        item.g.scale.setScalar(item.scale);
      }
      poseMomo({ t, look: { up: 1, yaw: 0.2 } });
      momo.g.visible = false;
      return { keyTarget: [0, 5.2, -1], background: pastel, fog: 0xbfe4f5, focus: aim(camera, [0.3, 1.1, 4.4], [0, 5.2, -1.2], 52), span: 5.2 };
    }

    if (view === 'street') {
      for (const item of umbrellas) {
        item.g.visible = true;
        item.g.position.set(item.x, fall(t, 6.6, 1.9, item.speed * 1.6, item.phase), item.z);
        item.g.rotation.set(item.tilt, spin + item.phase * 6.28, item.tilt * 0.6);
        item.g.scale.setScalar(item.scale);
      }
      poseMomo({ t, look: { up: 0.7, yaw: 0.1 } });
      return { keyTarget: [0, 0.75, 0], background: pastel, fog: 0xbfe4f5, focus: aim(camera, [0.55, 1.25, 5.4 - 0.4 * u], [0, 0.78, -0.2], 42), span: 4.2 };
    }

    if (view === 'momo') {
      poseMomo({ t, walk: 0.25, look: { up: 0.9, yaw: 0.15 } });
      return { keyTarget: [0, 0.62, 0], background: pastel, fog: 0xbfe4f5, focus: aim(camera, [0.42, 0.78, 1.75], [0, 0.6, 0], 34), span: 2.2 };
    }

    if (view === 'catch') {
      hero.visible = true;
      hero.position.set(0.03, 1.55 + 0.1 * (1 - u), -0.55);
      hero.rotation.set(0.06, 0.12, 0.03);
      hero.scale.setScalar(0.42 + 0.3 * u);
      poseMomo({ t, arms: 1, look: { up: 0.85, yaw: 0 } });
      return { keyTarget: [0, 0.85, 0], background: pastel, fog: 0xbfe4f5, focus: aim(camera, [0.4, 0.95, 2.3], [0, 0.82, 0], 40), span: 2.6 };
    }

    // lift: Momo floats up above the town
    const up = clamp(rise);
    for (const item of umbrellas) {
      item.g.visible = true;
      item.g.position.set(item.x, fall(t, 8.5, 2.2, item.speed * 0.8, item.phase), item.z);
      item.g.rotation.set(item.tilt, spin + item.phase * 6.28, item.tilt * 0.6);
      item.g.scale.setScalar(item.scale);
    }
    hero.visible = true;
    const lift = 2.6 * up;
    hero.position.set(0, 1.7 + lift, -0.08);
    hero.scale.setScalar(0.8);
    hero.rotation.set(0.05, 0.1 + 0.3 * up, 0.04);
    poseMomo({ t, rise: lift, arms: 1, look: { up: 0.5 } });
    const camY = 1.3 + 1.9 * up;
    return { keyTarget: [0, 0.9 + lift, 0], background: pastel, fog: 0xbfe4f5, focus: aim(camera, [0.9, camY, 6.8 - 1.2 * up], [0, 0.85 + lift, -0.4], 42), span: 4.6 };
  };
}
