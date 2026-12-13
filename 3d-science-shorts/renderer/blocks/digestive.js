// Stylized digestive-system block: Bo the Bolus touring mouth, throat,
// stomach, gut, liver, colon and the whole body. Cartoon 3D, procedural
// geometry only - no external assets. Deterministic (seeded) so every
// render shard draws identical frames.
import * as T from 'three';

const unit = x => Math.min(1, Math.max(0, x));

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mat(color, roughness = 0.55, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness, metalness: 0.04, ...extra });
}

function glow(color, intensity = 1.2) {
  return new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.35 });
}

function mesh(geo, m) {
  const o = new T.Mesh(geo, m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

function ball(r, m, seg = 20) {
  return mesh(new T.SphereGeometry(r, seg, seg), m);
}

function buildBo() {
  const g = new T.Group();
  const body = ball(1, mat(0xf9a52d, 0.38), 32);
  body.scale.set(1, 0.94, 0.92);
  g.add(body);
  const white = mat(0xffffff, 0.2);
  const dark = mat(0x140d06, 0.2);
  const eyes = [];
  for (const dx of [-0.32, 0.32]) {
    const e = ball(0.21, white, 16);
    e.position.set(dx, 0.2, 0.78);
    g.add(e);
    const p = ball(0.1, dark, 12);
    p.position.set(dx, 0.2, 0.95);
    g.add(p);
    eyes.push(p);
  }
  const smile = mesh(new T.TorusGeometry(0.16, 0.03, 8, 20, Math.PI), mat(0x5a2a10, 0.5));
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.16, 0.92);
  g.add(smile);
  const pack = mesh(new T.BoxGeometry(0.5, 0.55, 0.32), mat(0x6b4423, 0.85));
  pack.position.set(0, 0.02, -0.86);
  g.add(pack);
  const flap = mesh(new T.BoxGeometry(0.36, 0.28, 0.12), mat(0x8a5a30, 0.85));
  flap.position.set(0, 0.24, -0.98);
  g.add(flap);
  return { group: g, eyes };
}

function buildMouth(r) {
  const g = new T.Group();
  const room = ball(6, mat(0x4a1220, 0.9, { side: T.BackSide }), 32);
  room.castShadow = false;
  g.add(room);
  const teeth = mat(0xf2e6d8, 0.35);
  const upper = new T.Group();
  const lower = new T.Group();
  for (let i = 0; i < 7; i++) {
    const x = -1.8 + i * 0.6;
    const tu = mesh(new T.BoxGeometry(0.5, 0.7, 0.4, 3, 3, 3), teeth);
    tu.position.set(x, 1.15, 0.4);
    upper.add(tu);
    const tl = mesh(new T.BoxGeometry(0.5, 0.7, 0.4, 3, 3, 3), teeth);
    tl.position.set(x, -1.15, 0.4);
    lower.add(tl);
  }
  g.add(upper, lower);
  const tongue = ball(1, mat(0xc4576e, 0.6));
  tongue.scale.set(1.6, 0.5, 1.2);
  tongue.position.set(0, -1.55, 0.2);
  g.add(tongue);
  const drops = [];
  const dropMat = mat(0x9fd8ff, 0.15, { transparent: true, opacity: 0.8 });
  for (let i = 0; i < 14; i++) {
    const d = ball(0.05 + r() * 0.06, dropMat, 8);
    d.position.set((r() - 0.5) * 2.6, (r() - 0.5) * 1.6, 1.2 + r());
    g.add(d);
    drops.push({ m: d, v: 0.4 + r() });
  }
  return { g, upper, lower, tongue, drops };
}

function buildThroat(r) {
  const g = new T.Group();
  const tube = mesh(new T.CylinderGeometry(2.1, 2.1, 14, 32, 1, true), mat(0x8a4a5e, 0.8, { side: T.BackSide }));
  tube.castShadow = false;
  tube.position.y = -3;
  g.add(tube);
  const rings = [];
  for (let i = 0; i < 9; i++) {
    const ring = mesh(new T.TorusGeometry(2.0, 0.13, 10, 40), mat(0xaa6a80, 0.6));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 3 - i * 1.2;
    g.add(ring);
    rings.push(ring);
  }
  return { g, rings };
}

function buildStomach(r) {
  const g = new T.Group();
  const room = ball(7, mat(0x5a1a10, 0.9, { side: T.BackSide }), 32);
  room.castShadow = false;
  g.add(room);
  const acidGeo = new T.PlaneGeometry(14, 14, 30, 30);
  const acid = mesh(acidGeo, mat(0xff7a20, 0.25, { transparent: true, opacity: 0.6, side: T.DoubleSide, emissive: 0xff5500, emissiveIntensity: 0.35 }));
  acid.rotation.x = -Math.PI / 2;
  acid.position.y = -1.4;
  g.add(acid);
  const bubbles = [];
  const bubbleMat = mat(0xffb060, 0.1, { transparent: true, opacity: 0.75 });
  for (let i = 0; i < 22; i++) {
    const b = ball(0.06 + r() * 0.12, bubbleMat, 10);
    g.add(b);
    bubbles.push({ m: b, x: (r() - 0.5) * 9, z: (r() - 0.5) * 9, p: r(), s: 0.5 + r() });
  }
  // Mr. Acid - grumpy mustachioed droplet
  const acidGuy = new T.Group();
  const drop = ball(0.75, mat(0xe4572e, 0.25), 32);
  drop.scale.set(1, 1.2, 1);
  acidGuy.add(drop);
  const white = mat(0xffffff, 0.2);
  const dark = mat(0x1a0d08, 0.2);
  for (const dx of [-0.22, 0.22]) {
    const e = ball(0.14, white, 12);
    e.position.set(dx, 0.28, 0.62);
    acidGuy.add(e);
    const p = ball(0.07, dark, 8);
    p.position.set(dx, 0.28, 0.74);
    acidGuy.add(p);
    const brow = mesh(new T.BoxGeometry(0.3, 0.06, 0.06), dark);
    brow.position.set(dx, 0.48, 0.68);
    brow.rotation.z = dx < 0 ? -0.35 : 0.35;
    acidGuy.add(brow);
  }
  for (const s of [-1, 1]) {
    const m = mesh(new T.CapsuleGeometry(0.05, 0.3, 4, 8), dark);
    m.position.set(s * 0.18, -0.02, 0.72);
    m.rotation.z = s * 0.5;
    acidGuy.add(m);
  }
  acidGuy.position.set(2.4, 1.1, -1.5);
  acidGuy.rotation.y = -0.5;
  g.add(acidGuy);
  return { g, acid, bubbles, acidGuy };
}

function buildGut(r) {
  const g = new T.Group();
  const room = ball(8, mat(0x4a1830, 0.9, { side: T.BackSide }), 32);
  room.castShadow = false;
  g.add(room);
  const villusGeo = new T.CylinderGeometry(0.06, 0.09, 1.3, 8);
  const villusMat = mat(0xf07fa8, 0.5);
  const count = 110;
  const inst = new T.InstancedMesh(villusGeo, villusMat, count);
  inst.castShadow = true;
  g.add(inst);
  const dummy = new T.Object3D();
  const base = [];
  for (let i = 0; i < count; i++) {
    const x = (r() - 0.5) * 9;
    const z = -6 + r() * 8;
    const up = r() < 0.5 ? 1 : -1;
    base.push({ x, z, up, ph: r() * 6.28 });
  }
  const nutrients = [];
  const nMat = glow(0xffd75e, 1.6);
  for (let i = 0; i < 26; i++) {
    const n = ball(0.05 + r() * 0.05, nMat, 8);
    g.add(n);
    nutrients.push({ m: n, x: (r() - 0.5) * 6, y: (r() - 0.5) * 3, z: -1 + r() * 3, v: 0.3 + r() * 0.5 });
  }
  return { g, inst, dummy, base, nutrients };
}

function buildLiver(r) {
  const g = new T.Group();
  const room = ball(8, mat(0x0c2418, 0.95, { side: T.BackSide }), 32);
  room.castShadow = false;
  g.add(room);
  const liverMat = mat(0x9a5a3a, 0.5);
  const blobs = [];
  for (const [x, y, z, s] of [[-2.6, 0.6, -3.4, 1.5], [-1.2, 0.1, -3.8, 1.2], [0.3, 0.9, -4.2, 1.3], [-2.0, -0.8, -4.0, 1.0]]) {
    const b = ball(s, liverMat, 24);
    b.position.set(x, y, z);
    b.scale.set(1.3, 0.85, 0.9);
    g.add(b);
    blobs.push(b);
  }
  const gall = ball(0.55, mat(0x3a7a2a, 0.35), 20);
  gall.position.set(-1.1, -1.3, -3.2);
  g.add(gall);
  // Bile character with sunglasses
  const bile = new T.Group();
  const bd = ball(0.7, mat(0x7ac74f, 0.2), 32);
  bd.scale.set(1, 1.15, 1);
  bile.add(bd);
  const black = mat(0x0a0a0a, 0.1);
  for (const dx of [-0.24, 0.24]) {
    const lens = mesh(new T.BoxGeometry(0.3, 0.16, 0.06), black);
    lens.position.set(dx, 0.26, 0.63);
    bile.add(lens);
  }
  const bridge = mesh(new T.BoxGeometry(0.16, 0.04, 0.05), black);
  bridge.position.set(0, 0.28, 0.64);
  bile.add(bridge);
  bile.position.set(2.2, 0.6, -0.8);
  g.add(bile);
  const fats = [];
  const fatMat = glow(0xffe08a, 0.9);
  for (let i = 0; i < 24; i++) {
    const f = ball(0.05 + r() * 0.08, fatMat, 8);
    g.add(f);
    fats.push({ m: f, p: r(), sp: 0.4 + r() * 0.7, y: (r() - 0.5) * 1.4, z: (r() - 0.5) });
  }
  return { g, bile, blobs, fats };
}

function buildColon(r) {
  const g = new T.Group();
  const room = ball(8, mat(0x3a2c14, 0.95, { side: T.BackSide }), 32);
  room.castShadow = false;
  g.add(room);
  const tube = mesh(new T.CylinderGeometry(2.4, 2.4, 16, 32, 1, true), mat(0x6a5330, 0.8, { side: T.BackSide }));
  tube.castShadow = false;
  tube.rotation.z = Math.PI / 2;
  tube.position.set(0, 0, -2);
  g.add(tube);
  const bacteria = [];
  const bMat = mat(0xc9a227, 0.5);
  const coat = mat(0xf0f0f0, 0.4);
  for (let i = 0; i < 16; i++) {
    const b = new T.Group();
    const body = mesh(new T.CapsuleGeometry(0.09, 0.22, 4, 8), bMat);
    b.add(body);
    if (i % 3 === 0) {
      const c = mesh(new T.CylinderGeometry(0.11, 0.12, 0.16, 8), coat);
      b.add(c);
    }
    b.position.set((r() - 0.5) * 7, (r() - 0.5) * 3.5, -2 + (r() - 0.5) * 2);
    g.add(b);
    bacteria.push({ m: b, ph: r() * 6.28 });
  }
  const water = [];
  const wMat = mat(0x9ad0ff, 0.1, { transparent: true, opacity: 0.85 });
  for (let i = 0; i < 18; i++) {
    const w = ball(0.05 + r() * 0.05, wMat, 8);
    g.add(w);
    water.push({ m: w, x: (r() - 0.5) * 6, y: (r() - 0.5) * 3, z: (r() - 0.5) * 2, s: 0.3 + r() });
  }
  return { g, bacteria, water };
}

function buildBody(r) {
  const g = new T.Group();
  const room = ball(30, mat(0x0a0c14, 1.0, { side: T.BackSide }), 32);
  room.castShadow = false;
  g.add(room);
  const dots = [];
  const dMat = glow(0xffa040, 1.8);
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    const d = ball(0.05, dMat, 8);
    const x = 1.1 * Math.sin(t * Math.PI * 4.2);
    const y = 2.6 - 5.2 * t;
    d.position.set(x, y, -2.5);
    g.add(d);
    dots.push({ m: d, ph: t * 6.28 });
  }
  return { g, dots };
}

export const blocks = {
  digestive: {
    views: ['mouth', 'throat', 'stomach', 'gut', 'liver', 'colon', 'body'],
    defaults: {},
  },
};

export function createBlock(THREE, root, spec) {
  const r = rng(20261213);
  const bo = buildBo();
  root.add(bo.group);
  const mouth = buildMouth(r);
  const throat = buildThroat(r);
  const stomach = buildStomach(r);
  const gut = buildGut(r);
  const liver = buildLiver(r);
  const colon = buildColon(r);
  const body = buildBody(r);
  const groups = [mouth.g, throat.g, stomach.g, gut.g, liver.g, colon.g, body.g];
  for (const g of groups) root.add(g);
  const tmp = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpP = new T.Vector3(), tmpS = new T.Vector3();

  function aim(camera, pos, target, fov) {
    camera.position.set(pos[0], pos[1], pos[2]);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.lookAt(target[0], target[1], target[2]);
    const dx = pos[0] - target[0], dy = pos[1] - target[1], dz = pos[2] - target[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  return function pose(view, u, t, camera, state) {
    for (const g of groups) g.visible = false;
    bo.group.position.set(0, 0, 0);
    bo.group.rotation.set(0, 0, 0);
    bo.group.scale.setScalar(1);
    let focus = 4;

    if (view === 'mouth') {
      mouth.g.visible = true;
      const chomp = Math.abs(Math.sin(t * 2.2));
      mouth.upper.position.y = 0.25 * chomp;
      mouth.lower.position.y = -0.25 * chomp;
      mouth.tongue.position.y = -1.55 + 0.1 * Math.sin(t * 3);
      for (const d of mouth.drops) {
        d.m.position.y -= d.v * 0.016;
        if (d.m.position.y < -1.6) d.m.position.y = 1.4;
      }
      bo.group.position.set(0, 0.1, 0.6);
      bo.group.scale.set(1, 0.85 + 0.15 * chomp, 1);
      bo.group.rotation.z = 0.15 * Math.sin(t * 3.1);
      focus = aim(camera, [0, 0.35, 4.6 - 0.5 * u], [0, 0, 0.4], 42);
    } else if (view === 'throat') {
      throat.g.visible = true;
      const boY = 2.6 - 4.6 * u;
      throat.rings.forEach((ring, i) => {
        const s = 1 + 0.09 * Math.sin(t * 4 - i * 0.9);
        ring.scale.set(s, s, 1);
        ring.position.z = 0;
      });
      bo.group.position.set(0.15 * Math.sin(t * 1.8), boY, 0);
      bo.group.rotation.z = 0.2 * Math.sin(t * 2.4);
      focus = aim(camera, [0.8, boY + 1.1, 1.7], [0, boY, 0], 62);
    } else if (view === 'stomach') {
      stomach.g.visible = true;
      const pos = stomach.acid.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        pos.setZ(i, 0.25 * Math.sin(x * 0.9 + t * 2.2) + 0.2 * Math.cos(y * 0.8 + t * 1.7));
      }
      pos.needsUpdate = true;
      stomach.acid.geometry.computeVertexNormals();
      for (const b of stomach.bubbles) {
        const p = ((t * b.s * 0.25 + b.p) % 1);
        b.m.position.set(b.x + Math.sin(t + b.p * 6) * 0.3, -1.4 + p * 4.2, b.z);
        b.m.scale.setScalar(0.8 + p);
      }
      stomach.acidGuy.position.y = 1.1 + 0.15 * Math.sin(t * 1.7);
      stomach.acidGuy.rotation.z = 0.08 * Math.sin(t * 1.3);
      bo.group.position.set(-0.4 + 0.3 * Math.sin(t * 1.5), 0.2 + 0.25 * Math.sin(t * 2.1), 0.9);
      bo.group.rotation.set(0.2 * Math.sin(t * 1.9), 0.3 * Math.sin(t * 1.4), 0.5 * Math.sin(t * 2.6));
      focus = aim(camera, [0.1, 0.9, 5.6 - 0.6 * u], [0, 0.1, -0.5], 46);
    } else if (view === 'gut') {
      gut.g.visible = true;
      gut.base.forEach((b, i) => {
        const sw = 0.25 * Math.sin(t * 2 + b.ph);
        tmpP.set(b.x, b.up * (1.1 + 0.2 * Math.sin(t * 3 + b.ph)), b.z);
        tmpQ.setFromEuler(new T.Euler(sw, 0, sw * 0.6));
        tmpS.set(1, 1 + 0.18 * Math.sin(t * 3 + b.ph), 1);
        tmp.compose(tmpP, tmpQ, tmpS);
        gut.inst.setMatrixAt(i, tmp);
      });
      gut.inst.instanceMatrix.needsUpdate = true;
      for (const n of gut.nutrients) {
        n.m.position.set(n.x + Math.sin(t + n.y) * 0.2, n.y + Math.cos(t * n.v) * 0.2, n.z);
      }
      bo.group.position.set(-1.2 + 2.4 * u, 0.3 + 0.15 * Math.sin(t * 2), 1.0);
      bo.group.rotation.y = 0.3 * Math.sin(t * 1.2);
      focus = aim(camera, [0, 0.6, 4.2], [0, 0, -0.5], 50);
    } else if (view === 'liver') {
      liver.g.visible = true;
      liver.blobs.forEach((b, i) => b.scale.setScalar(1 + 0.03 * Math.sin(t * 1.5 + i)));
      for (const f of liver.fats) {
        const p = ((t * f.sp * 0.4 + f.p) % 1);
        f.m.position.set(2.2 - p * 5.0, 0.6 + f.y + 0.3 * Math.sin(t + f.p * 6), -0.8 + f.z + 0.2 * Math.sin(p * 6));
        f.m.scale.setScalar(1 - p * 0.5);
      }
      liver.bile.position.y = 0.6 + 0.12 * Math.sin(t * 2);
      bo.group.position.set(-1.6, 0.1, 0.8);
      bo.group.rotation.y = -0.3;
      focus = aim(camera, [0, 0.8, 4.8], [0, 0.2, 0], 48);
    } else if (view === 'colon') {
      colon.g.visible = true;
      colon.bacteria.forEach((b, i) => {
        b.m.rotation.set(0.6 * Math.sin(t * 2 + b.ph), 0, 0.8 * Math.cos(t * 1.7 + b.ph));
      });
      colon.water.forEach((w) => {
        w.m.position.y = w.y + ((t * w.s * 0.6) % 3.5) - 1.7;
        w.m.position.x = w.x + 0.15 * Math.sin(t * 2 + w.s);
        w.m.position.z = w.z;
      });
      bo.group.position.set(-1.0 + 2.0 * u, 0.1, 1.0);
      focus = aim(camera, [0, 0.5, 4.4], [0, 0, 0], 50);
    } else {
      body.g.visible = true;
      body.dots.forEach((d, i) => {
        const s = 0.8 + 0.7 * Math.sin(t * 2.5 - d.ph * 3);
        d.m.scale.setScalar(Math.max(0.4, s));
      });
      bo.group.position.set(0, -0.4 + 0.1 * Math.sin(t * 1.8), 0.6);
      bo.group.rotation.z = 0.12 * Math.sin(t * 3);
      focus = aim(camera, [0, 0.2, 4.0 + 5.5 * u], [0, 0, -1], 40);
    }
    return { keyTarget: [0, 0, 0], focus: Math.max(0.5, focus), span: 4.5 };
  };
}
