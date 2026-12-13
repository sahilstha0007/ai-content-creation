// A lamplighter on an old gas-lit street. Original character, original scene.
// Everything is procedural, seeded and deterministic, so every render shard
// draws the same frame.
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
const smooth = x => { const c = clamp(x); return c * c * (3 - 2 * c); };

function mat(color, roughness = 0.7, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness, metalness: 0.05, ...extra });
}

function glow(color, intensity = 1.6) {
  return new T.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: intensity,
    roughness: 0.4, toneMapped: false,
  });
}

function mesh(geo, m) {
  const o = new T.Mesh(geo, m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

function ball(r, m, seg = 20) { return mesh(new T.SphereGeometry(r, seg, seg), m); }

// ------------------------------------------------------------------ street
const LAMP_X = -1.7;
const LAMP_Z = [2.2, 0, -2.2, -4.4, -6.6, -8.8];

function buildStreet(r) {
  const g = new T.Group();

  const road = mesh(new T.PlaneGeometry(16, 30), mat(0x2b2c31, 0.95));
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  road.position.z = -6;
  g.add(road);

  const kerb = mesh(new T.BoxGeometry(0.5, 0.14, 30), mat(0x4a4a50, 0.85));
  kerb.position.set(-1.05, 0.07, -6);
  g.add(kerb);

  // paving slabs on the lamp side
  const paving = mesh(new T.PlaneGeometry(1.9, 30), mat(0x53545b, 0.9));
  paving.rotation.x = -Math.PI / 2;
  paving.position.set(-2.2, 0.145, -6);
  paving.receiveShadow = true;
  g.add(paving);

  // two rows of old brick facades
  const brick = [0x6b4a3c, 0x7a5646, 0x5f4034, 0x84604c];
  const win = glow(0xffc47a, 0.55);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const w = 4.2 + r() * 0.7;
      const h = 5.4 + r() * 2.2;
      const z = 3.4 - i * 4.6;
      const b = mesh(new T.BoxGeometry(3.2, h, w), mat(brick[i % 4], 0.9));
      b.position.set(side * 4.3, h / 2, z);
      g.add(b);
      for (let k = 0; k < 3; k++) {
        const lit = r() < 0.42;
        const frame = new T.Mesh(new T.PlaneGeometry(0.62, 0.86),
          lit ? win : mat(0x14161c, 0.4));
        frame.rotation.y = side * -Math.PI / 2;
        frame.position.set(side * 2.68, 1.9 + k * 1.5, z - 0.9 + (k % 2) * 1.5);
        g.add(frame);
      }
    }
  }
  return { g };
}

function buildLamp(lit) {
  const g = new T.Group();
  const iron = mat(0x1c1d22, 0.55, { metalness: 0.55 });
  const post = mesh(new T.CylinderGeometry(0.055, 0.08, 3.1, 12), iron);
  post.position.y = 1.55;
  g.add(post);
  const base = mesh(new T.CylinderGeometry(0.17, 0.22, 0.36, 14), iron);
  base.position.y = 0.18;
  g.add(base);
  const collar = mesh(new T.CylinderGeometry(0.09, 0.09, 0.08, 12), iron);
  collar.position.y = 3.02;
  g.add(collar);

  const cage = new T.Group();
  const glass = mesh(new T.BoxGeometry(0.34, 0.44, 0.34),
    new T.MeshStandardMaterial({
      color: 0xffd9a0, emissive: 0xffb45a, emissiveIntensity: 0.02,
      roughness: 0.25, transparent: true, opacity: 0.55, toneMapped: false,
    }));
  glass.position.y = 3.3;
  cage.add(glass);
  // a hot filament inside so the lantern reads as a lamp, not a box
  const filament = ball(0.055, glow(0xffb45a, 0.2), 10);
  filament.position.y = 3.3;
  cage.add(filament);
  const cap = mesh(new T.ConeGeometry(0.3, 0.2, 4), iron);
  cap.position.y = 3.62;
  cap.rotation.y = Math.PI / 4;
  cage.add(cap);
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
    const bar = mesh(new T.CylinderGeometry(0.016, 0.016, 0.46, 6), iron);
    bar.position.set(x, 3.3, z);
    cage.add(bar);
  }
  g.add(cage);

  const light = new T.PointLight(0xffb45a, 0, 9, 2);
  light.position.y = 3.3;
  g.add(light);
  return { g, glass, filament, light, lit };
}

// --------------------------------------------------------------- character
function buildMan() {
  const g = new T.Group();
  const coat = mat(0x24503c, 0.78);
  const coatDark = mat(0x1a3a2c, 0.8);
  const skin = mat(0xc08a63, 0.62);
  const boot = mat(0x14161a, 0.6);
  const brass = mat(0xb08a3a, 0.35, { metalness: 0.7 });

  const hips = new T.Group();
  hips.position.y = 0.80;
  g.add(hips);

  const torso = mesh(new T.CapsuleGeometry(0.25, 0.44, 8, 18), coat);
  torso.position.y = 0.28;
  hips.add(torso);

  const skirt = mesh(new T.CylinderGeometry(0.28, 0.34, 0.26, 18, 1, true), coatDark);
  skirt.position.y = -0.02;
  hips.add(skirt);

  // scarf
  const scarf = mesh(new T.TorusGeometry(0.17, 0.06, 8, 18), mat(0x9c3a2e, 0.85));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.56;
  hips.add(scarf);

  const head = new T.Group();
  head.position.y = 0.72;
  hips.add(head);
  const skull = ball(0.17, skin, 22);
  head.add(skull);
  const nose = mesh(new T.ConeGeometry(0.035, 0.09, 8), skin);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.01, 0.17);
  head.add(nose);
  for (const dx of [-0.055, 0.055]) {
    const eye = ball(0.022, mat(0x101014, 0.25), 10);
    eye.position.set(dx, 0.03, 0.152);
    head.add(eye);
  }
  const hat = mesh(new T.CylinderGeometry(0.17, 0.18, 0.17, 16), mat(0x2c2a2e, 0.85));
  hat.position.y = 0.14;
  head.add(hat);
  const brim = mesh(new T.CylinderGeometry(0.25, 0.25, 0.02, 18), mat(0x232126, 0.85));
  brim.position.y = 0.055;
  head.add(brim);

  function limb(len, radius, color) {
    const pivot = new T.Group();
    const part = mesh(new T.CapsuleGeometry(radius, len, 6, 12), color);
    part.position.y = -len / 2 - radius * 0.4;
    pivot.add(part);
    return pivot;
  }

  const legL = limb(0.58, 0.082, boot);
  legL.position.set(-0.12, 0.0, 0);
  hips.add(legL);
  const legR = limb(0.58, 0.082, boot);
  legR.position.set(0.12, 0.0, 0);
  hips.add(legR);

  const armL = limb(0.36, 0.07, coat);
  armL.position.set(-0.27, 0.5, 0);
  hips.add(armL);
  const armR = limb(0.36, 0.07, coat);
  armR.position.set(0.27, 0.5, 0);
  hips.add(armR);

  const hand = ball(0.075, skin, 14);
  hand.position.y = -0.4;
  armR.add(hand);

  // lighting pole, carried in the right hand
  const pole = new T.Group();
  pole.position.y = -0.4;
  armR.add(pole);
  const shaft = mesh(new T.CylinderGeometry(0.017, 0.017, 2.05, 8), brass);
  shaft.position.y = 1.02;
  pole.add(shaft);
  const hook = mesh(new T.TorusGeometry(0.05, 0.014, 6, 12, Math.PI), brass);
  hook.position.y = 2.02;
  pole.add(hook);
  const wick = ball(0.04, glow(0xffd9a0, 0.4), 10);
  wick.position.y = 2.08;
  pole.add(wick);
  const wickLight = new T.PointLight(0xffc880, 0, 2.2, 2);
  wickLight.position.y = 2.08;
  pole.add(wickLight);

  return { g, hips, head, legL, legR, armL, armR, pole, wick, wickLight };
}

// ------------------------------------------------------------------ block
export const blocks = {
  lamplighter: {
    views: ['street', 'walk', 'lamp', 'row'],
    defaults: { lamps: 6 },
  },
};

export function createBlock(THREE, root, spec) {
  const r = rng(20261214);
  const street = buildStreet(r);
  root.add(street.g);

  const lamps = LAMP_Z.map((z, i) => {
    const lamp = buildLamp(i === 5);
    lamp.g.position.set(LAMP_X, 0, z);
    root.add(lamp.g);
    return lamp;
  });

  const man = buildMan();
  root.add(man.g);

  // Dusk sky for this block only. The engine uses it as the scene background.
  const sky = document.createElement('canvas');
  sky.width = 64;
  sky.height = 160;
  const ctx = sky.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0.0, '#070c1c');
  grad.addColorStop(0.34, '#182040');
  grad.addColorStop(0.58, '#3b3458');
  grad.addColorStop(0.74, '#8c5a52');
  grad.addColorStop(0.86, '#d98a4a');
  grad.addColorStop(1.0, '#2a1a22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 160);
  const dusk = new T.CanvasTexture(sky);
  dusk.colorSpace = T.SRGBColorSpace;

  function aim(camera, pos, target, fov) {
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.lookAt(target[0], target[1], target[2]);
    const dx = pos[0] - target[0], dy = pos[1] - target[1], dz = pos[2] - target[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  // Pose the man. walk 0..1 = stride, raise 0..1 = pole lifted to the lantern.
  function poseMan(walk, raise, yaw, bob) {
    const stride = 0.5 * walk;
    const ph = bob;
    man.legL.rotation.x = Math.sin(ph) * stride;
    man.legR.rotation.x = -Math.sin(ph) * stride;
    man.armL.rotation.x = -Math.sin(ph) * stride * 0.7;
    man.armR.rotation.x = -0.25 - 2.3 * raise + Math.sin(ph) * stride * 0.25;
    man.armR.rotation.z = -0.12 - 0.16 * raise;
    man.head.rotation.y = yaw;
    man.hips.position.y = 0.80 + 0.035 * Math.abs(Math.cos(ph)) * walk;
    man.hips.rotation.z = 0.03 * Math.sin(ph) * walk;
    // Keep the pole upright while the arm swings or lifts.
    man.pole.rotation.x = -man.armR.rotation.x;
  }

  function setLit(amount) {
    // Only the lamp beside the man lights up; the rest stay dark.
    const a = clamp(amount);
    lamps.forEach((lamp, i) => {
      const on = i === 1 ? a : 0;
      lamp.glass.material.emissiveIntensity = 0.02 + 2.6 * on;
      lamp.filament.material.emissiveIntensity = 0.2 + 3.4 * on;
      lamp.light.intensity = 26 * on;
    });
    man.wick.material.emissiveIntensity = 0.4 + 1.4 * (1 - a);
    man.wickLight.intensity = 1.6 * (1 - a);
  }

  // Lamp rows: which lamps are already burning depends on the shot state.
  function setRow(count) {
    for (let i = 0; i < lamps.length; i++) {
      const on = i < count ? 1 : 0;
      lamps[i].glass.material.emissiveIntensity = 0.02 + 2.6 * on;
      lamps[i].filament.material.emissiveIntensity = 0.2 + 3.4 * on;
      lamps[i].light.intensity = 26 * on;
    }
  }

  return function pose(view, u, t, camera, state = {}) {
    const lit = state.lit ?? 0;
    const row = state.row ?? 0;
    const yaw = state.look ?? 0;
    man.g.visible = true;

    if (view === 'street') {
      setRow(row);
      man.g.position.set(-0.2, 0, -1.2);
      man.g.rotation.y = 0.85;
      poseMan(0.15, 0, yaw, t * 3.4);
      return { keyTarget: [0.2, 1.15, -1.2], background: dusk, fog: 0x51506a, focus: aim(camera, [1.35, 2.3, 7.6 - 0.7 * u], [-0.1, 1.2, -1.4], 42), span: 4.4 };
    }

    if (view === 'walk') {
      setRow(row);
      man.g.position.set(0.2, 0, 0.2);
      man.g.rotation.y = 0.6;
      poseMan(1, 0, yaw, t * 6.2);
      return { keyTarget: [0.2, 1.05, 0.2], background: dusk, fog: 0x51506a, focus: aim(camera, [3.4, 1.5, 3.0], [0.2, 1.0, 0.2], 42), span: 3.2 };
    }

    if (view === 'lamp') {
      const k = clamp(lit);
      setLit(k);
      man.g.position.set(-0.95, 0, 0.18);
      man.g.rotation.y = -Math.PI / 2;
      poseMan(0, 0.5 + 0.4 * k, 0.15, t * 2.2);
      return { keyTarget: [-1.5, 3.0, 0.05], background: dusk, fog: 0x51506a, focus: aim(camera, [0.85, 2.6, 2.25], [-1.5, 3.0, 0.05], 47), span: 2.6 };
    }

    // row: long look down the street, man small at the far end
    setRow(row);
    man.g.position.set(0.15, 0, -4.6);
    man.g.rotation.y = Math.PI;
    poseMan(0.08, 0, 0, t * 2.4);
    return { keyTarget: [0, 1.8, -6], background: dusk, fog: 0x51506a, focus: aim(camera, [-0.35, 1.55, 5.4 + 2.2 * u], [0, 1.75, -7], 44), span: 3.6 };
  };
}
