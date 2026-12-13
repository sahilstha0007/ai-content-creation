// Bloxy: square blocky players, blocky game world, server room.
// Original characters. No logos, no real Roblox assets.
// Deterministic: seeded rng, all motion from (u,t) and shot state.
import * as T from 'three';

const clamp = x => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * clamp(k);
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mat(color, roughness = 0.7, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness, metalness: 0.02, ...extra });
}
function mesh(geo, m) {
  const o = new T.Mesh(geo, m);
  o.castShadow = true; o.receiveShadow = true;
  return o;
}
function box(w, h, d, color, rough = 0.7) {
  return mesh(new T.BoxGeometry(w, h, d), mat(color, rough));
}
function faceTexture(mood) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.clearRect(0, 0, 256, 256);
  const ink = '#1d1d27';
  g.fillStyle = ink;
  // square eyes: two filled rects
  if (mood === 'sleepy') {
    g.fillRect(52, 108, 42, 10); g.fillRect(162, 108, 42, 10);
  } else {
    g.fillRect(58, 92, 34, 44); g.fillRect(164, 92, 34, 44);
  }
  g.strokeStyle = ink; g.lineWidth = 9; g.lineCap = 'round';
  if (mood === 'wow') {
    g.beginPath(); g.ellipse(128, 186, 20, 26, 0, 0, Math.PI * 2); g.stroke();
  } else if (mood === 'sleepy') {
    g.beginPath(); g.moveTo(104, 196); g.lineTo(152, 196); g.stroke();
  } else if (mood === 'sad') {
    g.beginPath(); g.arc(128, 214, 34, Math.PI * 1.18, Math.PI * 1.82); g.stroke();
  } else {
    g.beginPath(); g.arc(128, 176, 36, Math.PI * 0.18, Math.PI * 0.82); g.stroke();
  }
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// One square blocky player. Head cube, torso cube, arms, legs. Face on front (+Z).
function buildBloxyPlayer(shirt, pants) {
  const g = new T.Group();
  const skin = mat(0xf5cd30, 0.55);
  const shirtM = mat(shirt, 0.65);
  const pantsM = mat(pants, 0.7);

  const body = new T.Group(); g.add(body);

  // legs
  const legL = box(0.34, 0.78, 0.38, pants); legL.material = pantsM; legL.position.set(-0.19, 0.39, 0); body.add(legL);
  const legR = box(0.34, 0.78, 0.38, pants); legR.material = pantsM; legR.position.set(0.19, 0.39, 0); body.add(legR);
  // torso
  const torso = box(0.86, 0.92, 0.46, shirt); torso.material = shirtM; torso.position.set(0, 1.24, 0); body.add(torso);
  // studs on torso top edge (blocky toy hint, simple cubes)
  // arms: pivot at shoulder
  function arm(side) {
    const pivot = new T.Group(); pivot.position.set(side * 0.60, 1.60, 0); body.add(pivot);
    const a = box(0.34, 0.92, 0.38, shirt); a.material = shirtM; a.position.set(0, -0.34, 0); pivot.add(a);
    const hand = box(0.32, 0.26, 0.36, 0xf5cd30); hand.material = skin; hand.position.set(0, -0.86, 0); pivot.add(hand);
    return pivot;
  }
  const armL = arm(-1), armR = arm(1);
  // head cube with face texture on front
  const faces = { happy: faceTexture('happy'), wow: faceTexture('wow'), sleepy: faceTexture('sleepy'), sad: faceTexture('sad') };
  const headFront = new T.MeshBasicMaterial({ map: faces.happy, transparent: true, toneMapped: false });
  const headMats = [skin, skin, skin, skin, headFront, skin];
  const head = mesh(new T.BoxGeometry(0.78, 0.72, 0.72), headMats);
  head.position.set(0, 2.06, 0); body.add(head);
  // hair cap: thin box on top/back
  const hair = box(0.82, 0.18, 0.76, 0x3a2a1a, 0.8); hair.position.set(0, 2.46, -0.02); body.add(hair);

  return { g, body, head, headFront, faces, armL, armR, legL, legR, torso };
}

function buildPlayer(shirt, pants, hairColor) {
  const p = buildBloxyPlayer(shirt, pants);
  // tint hair
  p.g.traverse(o => { if (o.isMesh && o.geometry && o.geometry.parameters && o.geometry.parameters.height === 0.18) o.material = mat(hairColor, 0.8); });
  return p;
}

function posePlayer(p, t, o = {}) {
  const mood = o.mood || 'happy';
  if (p.headFront.map !== p.faces[mood]) { p.headFront.map = p.faces[mood]; p.headFront.needsUpdate = true; }
  const bob = o.walk ? Math.abs(Math.sin(t * 7)) * 0.06 : Math.sin(t * 2 + (o.phase || 0)) * 0.02;
  p.body.position.y = (o.slump ? 0 : bob + (o.jump || 0));
  const swing = o.walk ? Math.sin(t * 7) * 0.7 : 0;
  p.armL.rotation.x = swing + (o.armLift || 0);
  p.armR.rotation.x = -swing - (o.armLift || 0);
  // arms up pose
  if (o.armsUp) { p.armL.rotation.z = 2.4; p.armR.rotation.z = -2.4; }
  else { p.armL.rotation.z = 0.08; p.armR.rotation.z = -0.08; }
  p.legL.rotation.x = o.walk ? Math.sin(t * 7) * 0.65 : 0;
  p.legR.rotation.x = o.walk ? Math.sin(t * 7 + Math.PI) * 0.65 : 0;
  p.body.rotation.y = o.yaw || 0;
  p.body.rotation.z = o.tilt || 0;
  // seated / frozen slump
  if (o.slump) { p.body.rotation.x = 0.18; p.head.position.y = 1.98; }
  else { p.body.rotation.x = 0; p.head.position.y = 2.06; }
}

// ---------------------------------------------------------------- world
function buildWorld(r) {
  const g = new T.Group();
  // studded baseplate: big slab + instanced studs in near field
  const base = box(40, 0.5, 40, 0x5dbb4a, 0.85); base.position.y = -0.25; g.add(base);
  const studGeo = new T.CylinderGeometry(0.16, 0.16, 0.08, 12);
  const studMat = mat(0x54ad42, 0.85);
  const studs = new T.InstancedMesh(studGeo, studMat, 320);
  const dummy = new T.Object3D(); let idx = 0;
  for (let i = -8; i <= 8 && idx < 320; i++) for (let j = -6; j <= 6 && idx < 320; j++) {
    dummy.position.set(i * 1.0, 0.04, j * 1.0); dummy.updateMatrix();
    studs.setMatrixAt(idx++, dummy.matrix);
  }
  studs.count = idx; studs.receiveShadow = true; g.add(studs);

  // blocky houses: cube walls, prism roofs (boxes rotated), door, windows
  function house(x, z, wallCol, roofCol, yaw) {
    const h = new T.Group(); h.position.set(x, 0, z); h.rotation.y = yaw;
    const w = 2.6 + r() * 0.6, d = 2.6 + r() * 0.5, ht = 2.2 + r() * 0.5;
    const wall = box(w, ht, d, wallCol, 0.75); wall.position.y = ht / 2;
    h.add(wall);
    const roof = box(w * 1.15, 0.18, d * 0.62, roofCol, 0.7);
    roof.position.set(0, ht + 0.45, -d * 0.24); roof.rotation.x = 0.62; h.add(roof);
    const roof2 = box(w * 1.15, 0.18, d * 0.62, roofCol, 0.7);
    roof2.position.set(0, ht + 0.45, d * 0.24); roof2.rotation.x = -0.62; h.add(roof2);
    const door = box(0.62, 1.15, 0.08, 0x7a4a2b, 0.7); door.position.set(0, 0.58, d / 2 + 0.04); h.add(door);
    const winMat = new T.MeshStandardMaterial({ color: 0xbfe8ff, roughness: 0.25, metalness: 0.1, emissive: 0x9fd4ff, emissiveIntensity: 0.25 });
    for (const wx of [-w * 0.28, w * 0.28]) {
      const win = mesh(new T.BoxGeometry(0.55, 0.55, 0.08), winMat);
      win.position.set(wx, ht * 0.65, d / 2 + 0.04); h.add(win);
    }
    g.add(h);
    return h;
  }
  house(-4.5, -4, 0xf2f0e6, 0xc0392b, 0.15);
  house(4.6, -4.5, 0xd6eaf8, 0x2471a3, -0.1);
  house(-5, 1.5, 0xfdebd0, 0xe67e22, 0.3);
  house(5.2, 1, 0xd5f5e3, 0x229954, -0.25);
  house(-4.8, -9.5, 0xf5b7b1, 0x922b21, 0.05);
  house(4.8, -10, 0xd6eaf8, 0x5b2c6f, 0.2);

  // blocky trees: cube trunk + cube leaves
  function tree(x, z, s) {
    const t = new T.Group(); t.position.set(x, 0, z); t.scale.setScalar(s);
    const trunk = box(0.35, 1.1, 0.35, 0x7a4a2b, 0.8); trunk.position.y = 0.55; t.add(trunk);
    const leaves = box(1.5, 1.4, 1.5, 0x2e9e4f, 0.8); leaves.position.y = 1.8; t.add(leaves);
    const top = box(1.0, 0.8, 1.0, 0x38b65e, 0.8); top.position.y = 2.7; t.add(top);
    g.add(t);
  }
  tree(-2.8, -2.5, 1); tree(3, -3, 1.15); tree(-3.2, -7.5, 0.9); tree(3.4, -8, 1);

  // grey road strip
  const road = box(3.2, 0.06, 22, 0x616a72, 0.9); road.position.set(0, 0.03, -4); g.add(road);
  for (let i = 0; i < 7; i++) {
    const dash = box(0.28, 0.07, 1.2, 0xf7dc6f, 0.7); dash.position.set(0, 0.07, 3 - i * 2.6); g.add(dash);
  }
  // blocky clouds: white cubes clusters
  const clouds = [];
  for (let i = 0; i < 5; i++) {
    const c = new T.Group(); c.position.set((r() - 0.5) * 16, 6.5 + r() * 1.5, -12 - r() * 5);
    for (let k = 0; k < 3; k++) {
      const b = box(1.6 - k * 0.3, 0.7, 1.1, 0xffffff, 0.9);
      b.material = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      b.castShadow = false;
      b.position.set((k - 1) * 1.2, (r() - 0.5) * 0.3, 0); c.add(b);
    }
    c.userData.baseX = c.position.x; g.add(c); clouds.push(c);
  }
  // sun cube block (toy-like)
  const sun = box(1.4, 1.4, 1.4, 0xffd93d, 0.5);
  sun.material = new T.MeshBasicMaterial({ color: 0xffd93d, toneMapped: false });
  sun.position.set(-7, 7, -14); sun.castShadow = false; g.add(sun);
  return { g, clouds, sun };
}

function buildServerRoom(r) {
  const g = new T.Group();
  const floor = box(30, 0.4, 26, 0x2e3440, 0.85); floor.position.y = -0.2; g.add(floor);
  const back = box(30, 14, 0.5, 0x39424f, 0.85); back.position.set(0, 7, -11); g.add(back);
  const racks = [];
  const rackCols = [0x232a33, 0x2b3440];
  for (let i = 0; i < 5; i++) {
    const rack = new T.Group(); rack.position.set(-7 + i * 3.5, 0, -6.5); g.add(rack);
    const body = box(2.2, 5.2, 1.2, rackCols[i % 2], 0.6); body.position.y = 2.6; rack.add(body);
    const lights = [];
    for (let j = 0; j < 8; j++) {
      const lm = new T.MeshBasicMaterial({ color: 0x2ecc71, toneMapped: false });
      const li = mesh(new T.BoxGeometry(0.22, 0.22, 0.06), lm);
      li.position.set(-0.7 + (j % 3) * 0.5, 0.7 + Math.floor(j / 3) * 1.1, 0.63);
      li.castShadow = false; rack.add(li); lights.push(lm);
    }
    racks.push({ lights, phase: r() * 10 });
  }
  // central console desk with big screen (plain glowing panel, no text/logo)
  const desk = box(4.5, 1.0, 1.4, 0x1f2733, 0.6); desk.position.set(4.4, 0.5, -2.6); desk.rotation.y = -0.25; g.add(desk);
  const screenMat = new T.MeshBasicMaterial({ color: 0x1a3a4a, toneMapped: false });
  const screen = mesh(new T.BoxGeometry(2.8, 1.5, 0.12), screenMat);
  screen.position.set(4.4, 2.3, -3.0); screen.rotation.set(-0.12, -0.25, 0); g.add(screen);
  return { g, racks, screenMat };
}

function buildPortal(r) {
  const g = new T.Group();
  const base = box(26, 0.5, 22, 0x8a8f98, 0.85); base.position.y = -0.25; g.add(base);
  // arch frame
  const frameMat = mat(0x3d4b5c, 0.5);
  const postL = box(0.7, 4.6, 0.7, 0x3d4b5c, 0.5); postL.material = frameMat; postL.position.set(-2.2, 2.3, -4); g.add(postL);
  const postR = box(0.7, 4.6, 0.7, 0x3d4b5c, 0.5); postR.material = frameMat; postR.position.set(2.2, 2.3, -4); g.add(postR);
  const topBar = box(5.4, 0.7, 0.7, 0x3d4b5c, 0.5); topBar.material = frameMat; topBar.position.set(0, 4.9, -4); g.add(topBar);
  // inner glow plane (state-driven)
  const glowMat = new T.MeshBasicMaterial({ color: 0x27d3ff, transparent: true, opacity: 0.85, toneMapped: false, side: T.DoubleSide });
  const glow = mesh(new T.PlaneGeometry(3.8, 4.4), glowMat);
  glow.position.set(0, 2.3, -4); glow.castShadow = false; g.add(glow);
  // queue barriers: posts + bars
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
    const post = box(0.18, 0.9, 0.18, 0xe74c3c, 0.6); post.position.set(sx * 1.6, 0.45, 1.5 - i * 1.6); g.add(post);
  }
  return { g, glowMat, glow };
}

function aim(camera, pos, target, fov) {
  camera.position.set(pos[0], pos[1], pos[2]); camera.fov = fov; camera.updateProjectionMatrix();
  camera.lookAt(target[0], target[1], target[2]);
  const dx = pos[0] - target[0], dy = pos[1] - target[1], dz = pos[2] - target[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

const PLAYER_DEFS = [
  { shirt: 0xe74c3c, pants: 0x2471a3, hair: 0x3a2a1a },
  { shirt: 0x2e86de, pants: 0x222f3e, hair: 0x111111 },
  { shirt: 0xff9f43, pants: 0x5f27cd, hair: 0x8a5a2b },
  { shirt: 0x1dd1a1, pants: 0x576574, hair: 0xc0392b },
  { shirt: 0xf368e0, pants: 0x2f3542, hair: 0x222222 },
  { shirt: 0xfeca57, pants: 0x8395a7, hair: 0x3a2a1a },
];

export const blocks = {
  bloxy: {
    views: ['world', 'band', 'join', 'queue', 'try', 'portal', 'engineers', 'fix', 'discover', 'return', 'celebrate'],
    defaults: {},
  },
};

export function createBlock(THREE, root, spec) {
  const r = rng(20211028);
  const world = buildWorld(r); root.add(world.g);
  const server = buildServerRoom(r); server.g.visible = false; root.add(server.g);
  const portal = buildPortal(r); portal.g.visible = false; root.add(portal.g);

  const players = PLAYER_DEFS.map(d => { const p = buildPlayer(d.shirt, d.pants, d.hair); root.add(p.g); return p; });
  // hero engineer: white shirt, glasses hint = dark band box on head front
  const engineer = buildPlayer(0xf5f6fa, 0x353b48, 0x222222);
  root.add(engineer.g);
  const glasses = box(0.7, 0.16, 0.06, 0x111111, 0.4);
  glasses.position.set(0, 2.16, 0.38); engineer.body.add(glasses);

  const skyC = document.createElement('canvas'); skyC.width = 64; skyC.height = 160;
  const sctx = skyC.getContext('2d');
  const grad = sctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#4aa3e8'); grad.addColorStop(0.5, '#8ec9f2'); grad.addColorStop(0.8, '#cfe9f7'); grad.addColorStop(1, '#e8f4fb');
  sctx.fillStyle = grad; sctx.fillRect(0, 0, 64, 160);
  const daySky = new THREE.CanvasTexture(skyC); daySky.colorSpace = THREE.SRGBColorSpace;

  // queue positions along road toward portal (portal at z=-4, players walk +z toward camera? keep simple: line along x? Use line toward portal)
  function clearAll() {
    world.g.visible = false; server.g.visible = false; portal.g.visible = false;
    players.forEach(p => p.g.visible = false); engineer.g.visible = false;
  }
  function showWorld() { world.g.visible = true; }
  function showServer() { server.g.visible = true; }
  function showPortal() { portal.g.visible = true; }
  function showPlayer(i, x, z, yaw) { const p = players[i]; p.g.visible = true; p.g.position.set(x, 0, z); p.g.rotation.y = yaw; return p; }

  return function pose(view, u, t, camera, state = {}) {
    clearAll();
    world.clouds.forEach((c, i) => { c.position.x = c.userData.baseX + Math.sin(t * 0.25 + i * 1.7) * 0.35; });
    world.sun.rotation.y = t * 0.05; world.sun.rotation.x = t * 0.03;

    if (view === 'world') {
      showWorld();
      // hero walks toward camera down road
      const hero = showPlayer(0, 0, lerp(-3, 2.5, easeOut(u)), 0);
      posePlayer(hero, t, { walk: 1, mood: 'happy' });
      const p2 = showPlayer(1, -2.2, -1.5, 0.3); posePlayer(p2, t, { mood: 'happy', phase: 1 });
      const p3 = showPlayer(2, 2.3, -2, -0.3); posePlayer(p3, t, { mood: 'happy', phase: 2, armsUp: u > 0.6 });
      const p4 = showPlayer(3, -1.2, -5, 0.1); posePlayer(p4, t, { mood: 'happy', phase: 3 });
      const p5 = showPlayer(4, 1.4, -6, -0.1); posePlayer(p5, t, { walk: 1, mood: 'happy', phase: 4 });
      return { keyTarget: [0, 1.2, -1], background: daySky, fog: 0xbfe3f5, focus: aim(camera, [0.6, 2.2, 7.5 - 1.2 * u], [0, 1.1, -1.5], 44), span: 6.0 };
    }

    if (view === 'band') {
      showWorld();
      for (let i = 0; i < 5; i++) {
        const p = showPlayer(i, -2.4 + i * 1.2, -1 + Math.sin(i) * 0.2, 0);
        posePlayer(p, t, { mood: 'happy', phase: i, armsUp: state.wave ? true : false, walk: state.wave ? 0 : 0, jump: state.bounce ? Math.abs(Math.sin(t * 5 + i)) * 0.12 : 0 });
        if (state.wave) { p.armL.rotation.z = 2.2 + Math.sin(t * 6 + i) * 0.3; p.armR.rotation.z = -2.2 - Math.sin(t * 6 + i) * 0.3; }
      }
      return { keyTarget: [0, 1.3, -1], background: daySky, fog: 0xbfe3f5, focus: aim(camera, [0.4, 1.9, 6.8], [0, 1.2, -1], 42), span: 5.5 };
    }

    if (view === 'join') {
      showPortal();
      // hero taps portal: progress 0->1, glow dims as fail approaches
      portal.glowMat.opacity = lerp(0.9, 0.25, seg(u, 0.4, 0.9));
      const hero = showPlayer(0, 0, lerp(2.5, -1.2, easeOut(seg(u, 0, 0.7))), Math.PI);
      const tapping = u > 0.3 && u < 0.85;
      posePlayer(hero, t, { mood: u > 0.8 ? 'sad' : 'happy', walk: u < 0.35 ? 1 : 0, armLift: tapping ? -1.2 : 0 });
      if (tapping) hero.armR.rotation.x = -1.4 + Math.sin(t * 9) * 0.25;
      const p2 = showPlayer(1, -1.3, 1.8, Math.PI + 0.2); posePlayer(p2, t, { mood: 'happy', phase: 1 });
      return { keyTarget: [0, 1.8, -2], background: daySky, fog: 0xcfe6f2, focus: aim(camera, [1.2, 2.4, 4.5], [0, 1.7, -2], 44), span: 5.0 };
    }

    if (view === 'queue') {
      showPortal();
      portal.glowMat.opacity = 0.22;
      for (let i = 0; i < 5; i++) {
        const p = showPlayer(i, (i % 2 ? 1.1 : -1.1), 1.8 - i * 1.05, Math.PI);
        const mood = state.frozen ? 'sleepy' : 'sad';
        posePlayer(p, t, { mood, phase: i, slump: state.frozen ? 1 : 0, walk: state.frozen ? 0 : (i === 0 ? 1 : 0) });
        if (i === 0) p.armR.rotation.x = -0.9 + Math.sin(t * 3) * 0.15;
      }
      return { keyTarget: [0, 1.2, 0], background: daySky, fog: 0xcfe6f2, focus: aim(camera, [2.2, 2.0, 6.5], [0, 1.1, -1], 46), span: 5.5 };
    }

    if (view === 'try') {
      showPortal();
      portal.glowMat.opacity = 0.3 + 0.15 * Math.sin(t * 4);
      const hero = showPlayer(0, 0, 0.6, Math.PI);
      posePlayer(hero, t, { mood: 'wow' });
      hero.armR.rotation.x = -1.5 + Math.sin(t * 10) * 0.3;
      hero.armL.rotation.x = -0.6;
      const p2 = showPlayer(1, -1.4, 1.4, Math.PI); posePlayer(p2, t, { mood: 'sad', phase: 1, slump: 1 });
      const p3 = showPlayer(2, 1.4, 1.6, Math.PI); posePlayer(p3, t, { mood: 'sleepy', phase: 2, slump: 1 });
      return { keyTarget: [0, 1.6, -1], background: daySky, fog: 0xcfe6f2, focus: aim(camera, [1.2, 2.4, 5.6], [0, 1.5, -1], 42), span: 5.5 };
    }

    if (view === 'portal') {
      // overhead-ish / wide: portal + long queue line, world behind
      showPortal(); showWorld();
      portal.glowMat.opacity = 0.18;
      for (let i = 0; i < 6; i++) {
        const p = showPlayer(i, (i - 2.5) * 0.15, 2.2 - i * 1.1, Math.PI);
        posePlayer(p, t, { mood: i < 2 ? 'sad' : 'sleepy', phase: i, slump: 1 });
      }
      return { keyTarget: [0, 1.5, -2], background: daySky, fog: 0xcfe6f2, focus: aim(camera, [3.5, 6.5, 7], [0, 0.8, -2], 48), span: 9.0 };
    }

    if (view === 'engineers') {
      showServer();
      // A failed state stays on screen for the whole shot.
      const failed = !!state.failed;
      const flick = Math.sin(t * 7 + 1.3) > 0.2;
      for (const rack of server.racks) {
        for (const lm of rack.lights) lm.color.setHex(failed ? (flick ? 0xe74c3c : 0x7b241c) : 0x2ecc71);
      }
      server.screenMat.color.setHex(failed ? 0x6e1423 : 0x1a3a4a);
      engineer.g.visible = true; engineer.g.position.set(-0.6, 0, 1.2); engineer.g.rotation.y = 0.45;
      posePlayer(engineer, t, { mood: failed ? 'wow' : 'happy', armLift: -0.8 });
      engineer.armL.rotation.x = -1.1; engineer.armR.rotation.x = -1.3 + Math.sin(t * 2) * 0.2;
      if (!failed) { engineer.armL.rotation.x = -0.7; engineer.armR.rotation.x = -0.9; }
      const e2 = showPlayer(1, -3.0, 0.6, Math.PI - 0.5); posePlayer(e2, t, { mood: failed ? 'sad' : 'happy', slump: 0 });
      const e3 = showPlayer(2, 2.8, 0.6, Math.PI + 0.5); posePlayer(e3, t, { mood: failed ? 'sad' : 'happy' });
      return { keyTarget: [0, 1.9, -2], background: 0x1c2530, fog: 0x2a3644, focus: aim(camera, [2.6, 3.2, 8.8], [0, 1.9, -2.5], 46), span: 9.0 };
    }

    if (view === 'fix') {
      showServer();
      const failed = !!state.failed;
      for (const rack of server.racks) {
        const on = Math.sin(t * 6 + rack.phase) > -0.3;
        for (const lm of rack.lights) lm.color.setHex(failed ? (on ? 0xe74c3c : 0x7b241c) : (on ? 0x2ecc71 : 0x27ae60));
      }
      server.screenMat.color.setHex(failed ? 0x6e1423 : 0x145a3a);
      engineer.g.visible = true; engineer.g.position.set(-1.2, 0, 0.8); engineer.g.rotation.y = 0.5;
      posePlayer(engineer, t, { mood: failed ? 'sad' : 'happy', armLift: -1.2 });
      engineer.armR.rotation.x = -1.6; engineer.armL.rotation.x = -0.7;
      if (failed) { engineer.armR.rotation.x = -0.4; }
      const e2 = showPlayer(3, 1.4, 1.0, -0.35); posePlayer(e2, t, { mood: failed ? 'sad' : 'happy', slump: failed ? 1 : 0, armsUp: !failed && u > 0.6 });
      engineer.g.rotation.y = 0.5 - seg(u, 0, 1) * 0.9;
      return { keyTarget: [0, 1.8, -2], background: 0x1c2530, fog: 0x2a3644, focus: aim(camera, [3.0, 3.0, 8.2], [0, 1.8, -2], 44), span: 8.0 };
    }

    if (view === 'discover') {
      showServer();
      const point = smooth(seg(u, 0.15, 0.55));
      for (const rack of server.racks) {
        const flick = Math.sin(t * 7 + rack.phase) > 0.2;
        for (const lm of rack.lights) lm.color.setHex(point > 0.5 ? 0xe74c3c : (flick ? 0x2ecc71 : 0x1e8449));
      }
      server.screenMat.color.setHex(point > 0.5 ? 0x6e1423 : 0x1a3a4a);
      engineer.g.visible = true; engineer.g.position.set(lerp(-0.4, -1.6, point), 0, lerp(1.4, 0.2, point)); engineer.g.rotation.y = lerp(0.3, Math.PI - 0.7, point);
      posePlayer(engineer, t, { mood: point > 0.5 ? 'wow' : 'sad', walk: point > 0 && point < 1 ? 1 : 0 });
      engineer.armR.rotation.x = lerp(-0.5, -1.7, point) + Math.sin(t * 3) * 0.08;
      engineer.armL.rotation.x = lerp(-0.2, -0.6, point);
      const e2 = showPlayer(1, -3.0, 0.6, Math.PI - 0.5); posePlayer(e2, t, { mood: point > 0.5 ? 'wow' : 'sad' });
      const e3 = showPlayer(2, 2.6, 0.6, Math.PI + 0.4); posePlayer(e3, t, { mood: 'sad' });
      return { keyTarget: [0, 1.9, -2], background: 0x1c2530, fog: 0x2a3644, focus: aim(camera, [2.4, 3.1, 8.6], [-0.3, 1.9, -2.2], 45), span: 8.5 };
    }

    if (view === 'return') {
      showPortal();
      const open = easeOut(seg(u, 0.05, 0.85));
      portal.glowMat.opacity = lerp(0.2, 0.95, open);
      portal.glowMat.color.setHex(open > 0.9 ? 0x7dffb0 : 0x27d3ff);
      for (let i = 0; i < 5; i++) {
        const stepIn = seg(u, i * 0.14, i * 0.14 + 0.3);
        const startZ = state.smallWave ? 2.0 : 2.0 - i * 1.0;
        const z = lerp(startZ, -4.2, easeOut(stepIn));
        const p = showPlayer(i, (i % 2 ? 0.7 : -0.7), z, Math.PI);
        posePlayer(p, t, { mood: 'happy', walk: stepIn > 0 && stepIn < 1 ? 1 : 0, phase: i });
        if (stepIn >= 1) p.g.visible = false;
      }
      return { keyTarget: [0, 1.8, -2], background: daySky, fog: 0xcfe6f2, focus: aim(camera, [1.4, 2.6, 6.8], [0, 1.6, -2], 46), span: 7.0 };
    }

    // celebrate
    showWorld();
    for (let i = 0; i < 6; i++) {
      const p = showPlayer(i, -2.5 + i * 1.0, -0.5 + (i % 2) * 0.8, 0);
      posePlayer(p, t, { mood: 'happy', phase: i, jump: Math.abs(Math.sin(t * 4 + i * 0.9)) * 0.22 });
      p.armL.rotation.z = 2.3 + Math.sin(t * 5 + i) * 0.4;
      p.armR.rotation.z = -2.3 - Math.cos(t * 5 + i) * 0.4;
    }
    return { keyTarget: [0, 1.3, -1], background: daySky, fog: 0xbfe3f5, focus: aim(camera, [0.5, 2.0, 7.2 - 0.8 * u], [0, 1.2, -1], 44), span: 6.0 };
  };
}
