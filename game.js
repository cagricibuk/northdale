import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

{
const $ = s => document.querySelector(s);
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let seed = 7;
const srand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ============================================================ Ayarlar

const LOOP = new Set(['Idle', 'Idle_Gun', 'Idle_2', 'Idle_Attack', 'Run', 'Run_Gun', 'Run_Arms', 'Walk', 'Walk_Gun', 'Crawl', 'Jump_Idle']);

// Yakın dövüş silahları. dur = kaç isabetli saldırıda kırılır.
const WEAPONS = {
  Fists:            { dmg: .6,  spd: 1.25, rng: .8,  kb: .9,  chain: 3, label: 'Yumruk',         color: 0xffffff, dur: Infinity },
  Knife:            { dmg: .7,  spd: 1.35, rng: .85, kb: .7,  chain: 5, label: 'Bıçak',          color: 0x9fe8ff, dur: 70 },
  Axe:              { dmg: 1.4, spd: .8,   rng: 1,   kb: 1.1, chain: 3, label: 'Balta',          color: 0xff8a3d, dur: 35 },
  WoodenBat_Barbed: { dmg: 1,   spd: 1,    rng: 1,   kb: 1.4, chain: 3, label: 'Dikenli sopa',   color: 0xffd23d, dur: 45 },
  WoodenBat_Saw:    { dmg: 1.15,spd: .95,  rng: 1,   kb: 1.1, chain: 3, label: 'Testereli sopa', color: 0xff4d5e, dur: 40, ab: true },
  Spear:            { dmg: .95, spd: .95,  rng: 1.5, kb: .9,  chain: 3, label: 'Mızrak',         color: 0xb7ff6b, dur: 50 },
  Guitar:           { dmg: 1.2, spd: .85,  rng: 1.1, kb: 1.3, chain: 3, label: 'Gitar',          color: 0xd88bff, dur: 30 },
};
const WEAPON_ORDER = ['Knife', 'Axe', 'WoodenBat_Barbed', 'WoodenBat_Saw', 'Spear', 'Guitar'];
// Ateşli silahlar: sınırlı mermi, melee'yi gölgelemeyecek hasar.
const GUNS = {
  Pistol:  { label: 'Tabanca', dmg: 10,  rate: .26,  ammo: 30, spread: .03, pellets: 1, range: 14, kb: 1.5, pierce: 1, auto: false, shake: .06 },
  SMG:     { label: 'SMG',     dmg: 5.5, rate: .085, ammo: 80, spread: .09, pellets: 1, range: 12, kb: .8,  pierce: 1, auto: true,  shake: .035 },
  Rifle:   { label: 'Tüfek',   dmg: 26,  rate: .55,  ammo: 16, spread: .01, pellets: 1, range: 20, kb: 4,   pierce: 3, auto: false, shake: .14 },
  Shotgun: { label: 'Pompalı', dmg: 7,   rate: .8,   ammo: 12, spread: .3,  pellets: 7, range: 8,  kb: 5,   pierce: 1, auto: false, shake: .22 },
};
const WEAPON_NODES = ['Axe', 'Guitar', 'Knife', 'Pistol', 'Rifle', 'Shotgun', 'SMG', 'Spear', 'WoodenBat_Barbed', 'WoodenBat_Saw'];

// anim, hız, hitStart, hitEnd, komboAçık, bitiş, hasar, knockback, lunge(m), hitstop(s), shake
const A = (anim, speed, hs, he, co, end, dmg, kb, lunge, stop, shake, x = {}) =>
  ({ anim, speed, hs, he, co, end, dmg, kb, lunge, stop, shake, range: 1.4, radius: 1.0, launch: 0, ...x });
// Tüm saldırıların ileri atılma mesafesi bu çarpanla ölçeklenir.
const LUNGE_SCALE = 0.75;
// Güçlü hareketlerin bekleme süreleri (sn)
const COOLDOWNS = { uppercut: 4, charged: 3.5, slam: 3, dashStrike: 1.5 };
const CD_LABELS = { uppercut: 'Uppercut', charged: 'Şarjlı', slam: 'Yere çakma', dashStrike: 'Dash vuruşu' };
const ATK = {
  chain: [
    A('Punch', 1.6, .22, .45, .30, .72, 8, 1.5, .7, .045, .08),
    A('Slash', 1.5, .22, .48, .32, .75, 10, 2, .9, .05, .1),
    A('Stab',  1.3, .28, .52, 1,   .90, 16, 9, 1.4, .1, .3),
  ],
  launcher:  A('Stab', 1.4, .25, .5, 1, .85, 10, 1.5, .8, .08, .2, { launch: 9.5 }),
  heavy:     A('Stab', 1.0, .3, .55, 1, .9, 18, 6, 1.2, .08, .2, { ab: true }),
  charged:   A('Stab', 1.4, .25, .55, 1, .95, 35, 12, 2.4, .14, .45, { ab: true, radius: 1.35 }),
  dashSlash: A('Run_Slash', 1.2, .2, .6, 1, .85, 14, 6, 4, .06, .15, { radius: 1.15 }),
  dashStab:  A('Run_Stab', 1.2, .2, .55, 1, .85, 16, 4, 5, .06, .15, { range: 1.7 }),
  airSlam:   A('Slash', 1.3, 0, 1, 1, 1, 18, 7, 0, .1, .4, { aoe: true, radius: 2.8, launch: 4 }),
  finisher:  A('Stab', 1.1, .3, .55, 1, .9, 999, 3, .4, .15, .35, { fin: true }),
  dashStrike: A('Run_Slash', 1.5, .15, .55, 1, .8, 15, 5, 2.2, .07, .18, { radius: 1.2 }),
  spin:      A('Slash', 1.4, 0, 1, 1, 1, 10, 4, 0, .04, .12, { aoe: true, radius: 2.5, noAdr: true }),
  spinLast:  A('Slash', 1.4, 0, 1, 1, 1, 12, 6, 0, .08, .25, { aoe: true, radius: 2.7, launch: 7, noAdr: true }),
  rage:      A('Stab', 1, 0, 1, 1, 1, 40, 9, 0, .2, .75, { aoe: true, radius: 5.5, launch: 8, ab: true, noAdr: true }),
};

// wind = saldırı öncesi uyarı süresi, style = swipe (önüne savurma) / lunge (atılma) / slam (alan darbesi)
const ZTYPES = {
  Zombie_Ribcage: { hp: 14,  speed: 4.0, r: .32, move: 'Run',      moveSpd: 1.1, atk: 'Jump',  dmg: 6,  kb: 3, range: 3.0, cd: 1.4, wind: .4,  style: 'lunge', reach: 3.2, aoe: .7 },
  Zombie_Basic:   { hp: 32,  speed: 2.1, r: .38, move: 'Run_Arms', moveSpd: .8,  atk: 'Punch', dmg: 9,  kb: 3, range: 1.3, cd: 1.3, wind: .5,  style: 'swipe', reach: 1.0, aoe: 1.0 },
  Zombie_Chubby:  { hp: 70,  speed: 1.7, r: .5,  move: 'Walk',     moveSpd: 1.2, atk: 'Punch', dmg: 14, kb: 7, range: 1.6, cd: 1.8, wind: .8,  style: 'slam',  reach: .7,  aoe: 2.2 },
  Zombie_Arm:     { hp: 220, speed: 1.9, r: .65, move: 'Walk',     moveSpd: 1,   atk: 'Punch', dmg: 22, kb: 9, range: 2.2, cd: 2.0, wind: .9,  style: 'slam',  reach: 1.4, aoe: 3.0, armor: true },
};
const CHAR_FILES = ['Characters_Lis', 'Vehicle_Pickup', 'Vehicle_Pickup_Armored', ...Object.keys(ZTYPES), ...[...WEAPON_ORDER, ...Object.keys(GUNS)].map(n => 'Wpn_' + n)];
const ENV_FILES = ['Street_T', 'Street_Turn', 'Street_Straight', 'Street_Straight_Crack1', 'Street_Straight_Crack2', 'Street_4Way', 'Container_Red', 'Container_Green',
  'Barrel', 'Pallet', 'Pallet_Broken', 'Wheels_Stack', 'Couch', 'TrashBag_1', 'TrashBag_2', 'Chest', 'FireHydrant', 'CinderBlock',
  'TrafficBarrier_1', 'TrafficBarrier_2', 'PlasticBarrier', 'TrafficCone_1', 'TrafficCone_2', 'WaterTower', 'StreetLights',
  'TrafficLight_1', 'TownSign', 'Blood_1', 'Blood_2', 'Blood_3'];

// ============================================================ Renderer / sahne

const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const renderer = new THREE.WebGLRenderer({ antialias: !TOUCH || devicePixelRatio < 2 });
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.domElement.tabIndex = 0;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1e25);
scene.fog = new THREE.Fog(0x1b1e25, 30, 62);
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);

scene.add(new THREE.HemisphereLight(0xc9dcff, 0x3b3226, 1.3));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ============================================================ Yükleme

const G = {};
/// Modeller .json olarak gelir: {gltf, bin(base64)}. Bellekte GLB'ye çevirip parse ediyoruz
/// (data: URI fetch'i gerekmesin diye).
function toGLB(gltf, bin) {
  const enc = new TextEncoder();
  let js = enc.encode(JSON.stringify(gltf));
  const jsPad = (4 - (js.length % 4)) % 4, binPad = (4 - (bin.length % 4)) % 4;
  const total = 12 + 8 + js.length + jsPad + 8 + bin.length + binPad;
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, js.length + jsPad, true); dv.setUint32(16, 0x4E4F534A, true);
  out.set(js, 20); out.fill(0x20, 20 + js.length, 20 + js.length + jsPad);
  const o = 20 + js.length + jsPad;
  dv.setUint32(o, bin.length + binPad, true); dv.setUint32(o + 4, 0x004E4942, true);
  out.set(bin, o + 8);
  return out.buffer;
}

function b64ToBytes(b64) {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function fetchWithProgress(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  if (!res.body) return res.text();
  const reader = res.body.getReader(), chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length; onBytes(got);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
}

async function loadFiles(files, show) {
  const loader = new GLTFLoader();
  const bytes = {};
  let done = 0;
  const upd = () => show && show(done, files.length, Object.values(bytes).reduce((a, b) => a + b, 0) / 1048576);
  upd();
  await Promise.all(files.map(async n => {
    if (G[n]) { done++; upd(); return; }
    try {
      const text = await fetchWithProgress(`assets/${n}.json`, b => { bytes[n] = b; upd(); });
      const { gltf, bin } = JSON.parse(text);
      G[n] = await loader.parseAsync(toGLB(gltf, b64ToBytes(bin)), '');
    } catch (err) {
      console.error('Yüklenemedi:', n, err);
    }
    done++; upd();
  }));
}
async function loadAll() {
  await loadFiles([...CHAR_FILES, ...ENV_FILES], (d, n, mb) => { $('#load').textContent = `${d} / ${n} model · ${mb.toFixed(1)} MB`; });
}
/// Çok oyunculu karakter modelleri ihtiyaç olunca yüklenir.
async function ensureModels(list) {
  const need = list.filter(n => !G[n]);
  if (need.length) await loadFiles(need, (d, n) => netStatus(`Karakterler yükleniyor ${d}/${n}`));
}

function inst(name) {
  const o = SkeletonUtils.clone(G[name].scene);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return o;
}

// ============================================================ Dünya

const colliders = [];
const WORLD = { x: 6.5, z: 70 };
let roadLen = 0;
let START_Z = 0;

function placeStatic(name, x, z, yaw, collide = true, shrink = 0.12) {
  if (!G[name]) return null;
  const o = inst(name);
  o.rotation.y = yaw;
  scene.add(o);
  o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o);
  const c = b.getCenter(new V3());
  o.position.x += x - c.x;
  o.position.z += z - c.z;
  o.position.y -= b.min.y;
  o.updateMatrixWorld(true);
  if (collide) {
    b.setFromObject(o);
    const sx = (b.max.x - b.min.x) * shrink / 2, sz = (b.max.z - b.min.z) * shrink / 2;
    const col = { minX: b.min.x + sx, maxX: b.max.x - sx, minZ: b.min.z + sz, maxZ: b.max.z - sz };
    colliders.push(col);
    o.userData.col = col;
  }
  return o;
}

// ============================================================ Şehir labirenti

const TILE = 8, NX = 6, NZ = 8;                    // 6 x 8 kavşak
const TX = (NX - 1) * 3 + 1, TZ = (NZ - 1) * 3 + 1; // kavşaklar arası 2 yol karosu
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];    // K D G B  (z+, x+, z-, x-)
const city = { tiles: new Map(), walk: [], adj: [], path: [], start: 0, exit: 0, buildings: [], disc: new Set(), cps: [], deadEnds: [] };
const tkey = (i, j) => i + ',' + j;
const tileW = (i, j) => ({ x: (i - (TX - 1) / 2) * TILE, z: (j - (TZ - 1) / 2) * TILE });
const worldT = (x, z) => [Math.round(x / TILE + (TX - 1) / 2), Math.round(z / TILE + (TZ - 1) / 2)];
const nodeId = (a, b) => b * NX + a;
const nodeAB = id => [id % NX, Math.floor(id / NX)];
const nodePos = id => { const [a, b] = nodeAB(id); return tileW(a * 3, b * 3); };

/// Rastgele yayılan ağaç (Kruskal): her kavşağa tek yoldan ulaşılır, bol çıkmaz sokak.
function genMaze() {
  const parent = [...Array(NX * NZ).keys()];
  const find = x => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const all = [];
  for (let b = 0; b < NZ; b++)
    for (let a = 0; a < NX; a++) {
      if (a < NX - 1) all.push([nodeId(a, b), nodeId(a + 1, b)]);
      if (b < NZ - 1) all.push([nodeId(a, b), nodeId(a, b + 1)]);
    }
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(srand() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  city.adj = Array.from({ length: NX * NZ }, () => []);
  for (const [u, v] of all) {
    const ru = find(u), rv = find(v);
    if (ru !== rv) { parent[ru] = rv; city.adj[u].push(v); city.adj[v].push(u); }
  }
  city.start = nodeId(Math.floor(srand() * NX), 0);
  const prev = bfs(city.start);
  // Çıkış: en üst sıradaki en uzak kavşak
  let best = -1, bd = -1;
  for (let a = 0; a < NX; a++) { const id = nodeId(a, NZ - 1); if (prev.dist[id] > bd) { bd = prev.dist[id]; best = id; } }
  city.exit = best;
  city.path = routeNodes(city.start);
}

function bfs(src) {
  const dist = Array(NX * NZ).fill(-1), from = Array(NX * NZ).fill(-1), q = [src];
  dist[src] = 0;
  while (q.length) {
    const u = q.shift();
    for (const v of city.adj[u]) if (dist[v] < 0) { dist[v] = dist[u] + 1; from[v] = u; q.push(v); }
  }
  return { dist, from };
}

/// Bir kavşaktan çıkışa giden kavşak listesi.
function routeNodes(src, dst = city.exit) {
  const { from } = bfs(dst);
  const out = [src];
  let u = src;
  while (u !== dst && from[u] >= 0) { u = from[u]; out.push(u); }
  return out;
}

function nearestNode(x, z) {
  const [i, j] = worldT(x, z);
  return nodeId(clamp(Math.round(i / 3), 0, NX - 1), clamp(Math.round(j / 3), 0, NZ - 1));
}

/// Kenar (u-v) üzerindeki iki yol karosu.
function edgeTiles(u, v) {
  const [a1, b1] = nodeAB(u), [a2, b2] = nodeAB(v);
  const di = Math.sign(a2 - a1), dj = Math.sign(b2 - b1);
  return [[a1 * 3 + di, b1 * 3 + dj], [a1 * 3 + 2 * di, b1 * 3 + 2 * dj]];
}

const ROAD_BASE = { Street_Straight: [0, 2], Street_T: [0, 2, 3], Street_Turn: [0, 1], Street_4Way: [0, 1, 2, 3] };
function roadFor(open) {
  const want = [0, 1, 2, 3].filter(d => open[d]);
  let name;
  if (want.length >= 4) name = 'Street_4Way';
  else if (want.length === 3) name = 'Street_T';
  else if (want.length === 2) name = (want[0] + 2) % 4 === want[1] ? 'Street_Straight' : 'Street_Turn';
  else { name = 'Street_Straight'; want.push((want[0] + 2) % 4); }
  const set = new Set(want);
  for (let k = 0; k < 4; k++) if (ROAD_BASE[name].every(b => set.has((b + k) % 4))) return { name, k };
  return { name, k: 0 };
}

// Bina malzemeleri: renk başına normal + saydam sürüm (kamerayı kapatınca)
const BCOLORS = [0xa8553f, 0xd9c7a3, 0x4f8a8b, 0xd4a640, 0x8a8f99, 0x5b7db1, 0x7d5a8c];
let BMATS = null;
function buildingMats() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#323b47';
  for (const [x, y] of [[9, 10], [39, 10], [9, 40], [39, 40]]) g.fillRect(x, y, 16, 15);
  g.fillStyle = 'rgba(255,255,255,.35)';
  for (const [x, y] of [[9, 10], [39, 10], [9, 40], [39, 40]]) g.fillRect(x + 2, y + 2, 4, 11);
  g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 59, 64, 5);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const roof = new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 1 });
  const roofF = new THREE.MeshStandardMaterial({ color: 0x3a3d44, transparent: true, opacity: 0.18, depthWrite: false });
  BMATS = BCOLORS.map(col => {
    const w = new THREE.MeshStandardMaterial({ color: col, map: tex, roughness: 0.95 });
    const wf = new THREE.MeshStandardMaterial({ color: col, map: tex, transparent: true, opacity: 0.18, depthWrite: false });
    return { norm: [w, w, roof, roof, w, w], fade: [wf, wf, roofF, roofF, wf, wf] };
  });
}

function addBuilding(i, j, h, colliding) {
  const c = tileW(i, j);
  const geo = new THREE.BoxGeometry(TILE, h, TILE);
  const uv = geo.attributes.uv;
  for (let k = 0; k < uv.count; k++) {
    const face = Math.floor(k / 4);
    if (face === 2 || face === 3) continue;
    uv.setXY(k, uv.getX(k) * 2, uv.getY(k) * h / 3.6);
  }
  geo.translate(0, h / 2, 0);
  const ci = Math.floor(srand() * BCOLORS.length);
  const mesh = new THREE.Mesh(geo, BMATS[ci].norm);
  mesh.position.set(c.x, 0, c.z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  city.buildings.push({ mesh, ci, faded: false, cx: c.x, cz: c.z, h, box: new THREE.Box3(new V3(c.x - TILE / 2, 0, c.z - TILE / 2), new V3(c.x + TILE / 2, h, c.z + TILE / 2)) });
  if (colliding) colliders.push({ minX: c.x - TILE / 2, maxX: c.x + TILE / 2, minZ: c.z - TILE / 2, maxZ: c.z + TILE / 2 });
}

function buildWorld(s) {
  seed = s; // her oyunda farklı şehir; çok oyunculuda herkes host'un tohumunu kullanır
  buildingMats();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x4b4f46, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  scene.add(ground);
  WORLD.x = (TX + 2) * TILE / 2;
  WORLD.z = (TZ + 2) * TILE / 2;

  genMaze();
  // Yürünebilir karolar
  const walk = new Set();
  for (let id = 0; id < NX * NZ; id++) { const [a, b] = nodeAB(id); walk.add(tkey(a * 3, b * 3)); }
  for (let u = 0; u < NX * NZ; u++)
    for (const v of city.adj[u]) if (u < v) for (const [i, j] of edgeTiles(u, v)) walk.add(tkey(i, j));

  // Yol karoları: komşulara göre düz / dönemeç / T / dört yol
  for (const key of walk) {
    const [i, j] = key.split(',').map(Number);
    const open = DIRS.map(([di, dj]) => walk.has(tkey(i + di, j + dj)));
    const { name, k } = roadFor(open);
    const nm = name === 'Street_Straight' && open.filter(Boolean).length === 2 && srand() < 0.4 ? (srand() < 0.5 ? 'Street_Straight_Crack1' : 'Street_Straight_Crack2') : name;
    const t = inst(G[nm] ? nm : name);
    const c = tileW(i, j);
    t.position.set(c.x, 0, c.z);
    t.rotation.y = k * Math.PI / 2;
    t.traverse(m => { if (m.isMesh) m.castShadow = false; });
    scene.add(t);
    city.tiles.set(key, { i, j, open, x: c.x, z: c.z });
    city.walk.push({ x: c.x, z: c.z, i, j });
  }

  // Binalar: yol olmayan her karo (ve dış çerçeve). Kenarlar daha yüksek.
  for (let i = -1; i <= TX; i++)
    for (let j = -1; j <= TZ; j++) {
      if (walk.has(tkey(i, j))) continue;
      const border = i < 0 || j < 0 || i >= TX || j >= TZ;
      const nearRoad = DIRS.some(([di, dj]) => walk.has(tkey(i + di, j + dj)));
      const h = border ? 6 + srand() * 4 : 2.6 + srand() * 3.2;
      addBuilding(i, j, h, nearRoad || border);
    }
  // Birkaç çatıya su kulesi
  for (const b of city.buildings) if (b.h > 4.6 && srand() < 0.07) { const o = placeStatic('WaterTower', b.cx, b.cz, srand() * 6.28, false); if (o) { o.scale.multiplyScalar(0.55); o.position.y = b.h; } }

  // Kaldırım dekoru: kapalı kenarlara yakın küçük objeler; yolda çarpışmasız koniler
  const deco = [['Barrel', true], ['TrashBag_1', false], ['TrashBag_2', false], ['FireHydrant', true], ['CinderBlock', true], ['Pallet', true], ['Wheels_Stack', true]];
  for (const t of city.tiles.values()) {
    for (let d = 0; d < 4; d++) {
      if (t.open[d] || srand() > 0.35) continue;
      const [di, dj] = DIRS[d], along = (srand() - 0.5) * 5;
      const x = t.x + di * 3.45 + (di === 0 ? along : 0), z = t.z + dj * 3.45 + (dj === 0 ? along : 0);
      const [name, col] = deco[Math.floor(srand() * deco.length)];
      placeStatic(name, x, z, srand() * 6.28, col);
    }
    if (srand() < 0.12) placeStatic(srand() < 0.5 ? 'TrafficCone_1' : 'TrafficCone_2', t.x + (srand() - 0.5) * 4, t.z + (srand() - 0.5) * 4, srand() * 6.28, false);
    if (srand() < 0.18) {
      const d = [0, 1, 2, 3].find(q => !t.open[q]);
      if (d !== undefined) placeStatic('StreetLights', t.x + DIRS[d][0] * 3.6, t.z + DIRS[d][1] * 3.6, Math.atan2(-DIRS[d][0], -DIRS[d][1]), false);
    }
  }

  // Barikatlar: çıkış yolundaki kenarlara eşit aralıkla. Her biri bir bölge sınırı.
  const pe = city.path.length - 1;
  const nb = Math.min(6, Math.max(2, Math.floor(pe / 2.5)));
  for (let q = 0; q < nb; q++) {
    const e = Math.min(pe - 1, Math.round((q + 0.6) * pe / nb));
    const u = city.path[e], v = city.path[e + 1];
    const [[i, j]] = edgeTiles(u, v);
    const c = tileW(i, j), [a1] = nodeAB(u), [a2] = nodeAB(v), alongX = a1 !== a2;
    city.cps.push({ x: c.x, z: c.z, edge: e, key: tkey(i, j) });
    for (let n = 0; n < 6; n++) {
      const off = -TILE / 2 + 0.78 + n * ((TILE - 1.56) / 5);
      const o = placeStatic(srand() < 0.75 ? 'TrafficBarrier_1' : 'TrafficBarrier_2', alongX ? c.x : c.x + off, alongX ? c.z + off : c.z, alongX ? Math.PI / 2 : 0, true, 0.02);
      if (o) addBreakable(o, 'barrier', 3);
    }
  }

  // Çıkmaz sokaklar: ganimetli sandık + bekçi zombiler (sonra eklenir)
  for (let id = 0; id < NX * NZ; id++) {
    if (city.adj[id].length !== 1 || id === city.start || id === city.exit) continue;
    const p = nodePos(id), v = nodePos(city.adj[id][0]);
    const dx = Math.sign(p.x - v.x), dz = Math.sign(p.z - v.z);
    const o = placeStatic('Chest', p.x + dx * 2.2, p.z + dz * 2.2, srand() * 6.28);
    if (o) addBreakable(o, 'chest', 3, srand() < 0.5 ? Object.keys(GUNS)[Math.floor(srand() * 4)] : null);
    city.deadEnds.push({ x: p.x, z: p.z });
  }
  // Başlangıçta tabancalı sandık ve birkaç rastgele sandık
  const sp = nodePos(city.start);
  { const o = placeStatic('Chest', sp.x - 3.2, sp.z - 3.2, 0.4); if (o) addBreakable(o, 'chest', 3, 'Pistol'); }
  for (let n = 0; n < 4; n++) {
    const t = city.walk[Math.floor(srand() * city.walk.length)];
    const tt = city.tiles.get(tkey(t.i, t.j)), d = [0, 1, 2, 3].find(q => !tt.open[q]);
    if (d === undefined || Math.hypot(t.x - sp.x, t.z - sp.z) < 10) continue;
    const o = placeStatic('Chest', t.x + DIRS[d][0] * 3.1, t.z + DIRS[d][1] * 3.1, srand() * 6.28);
    if (o) addBreakable(o, 'chest', 3);
  }
  // Çıkış: tabela + yeşil ışık sütunu
  const ex = nodePos(city.exit);
  placeStatic('TownSign', ex.x + 3.3, ex.z + 3.3, Math.PI, false);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 30, 24, 1, true).translate(0, 15, 0),
    new THREE.MeshBasicMaterial({ color: 0x7dff8a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(ex.x, 0, ex.z);
  scene.add(beam);
}

/// Kaldırımlar 12 cm yüksek: köşeler ve kapalı kenarlar.
function groundY(x, z) {
  const [i, j] = worldT(x, z);
  const t = city.tiles.get(tkey(i, j));
  if (!t) return 0;
  const lx = x - t.x, lz = z - t.z;
  if (Math.abs(lx) >= 3 && Math.abs(lz) >= 3) return 0.12;
  if ((lz >= 3 && !t.open[0]) || (lx >= 3 && !t.open[1]) || (lz <= -3 && !t.open[2]) || (lx <= -3 && !t.open[3])) return 0.12;
  return 0;
}

/// Kamerayla karakter arasına giren binaları saydamlaştır.
const _ray = new THREE.Ray(), _hit = new V3();
function updateOcclusion(target) {
  const from = camera.position;
  const pts = [new V3(target.x, target.y + 1.3, target.z), new V3(target.x, target.y + 0.2, target.z)];
  for (const b of city.buildings) {
    let f = false;
    if (Math.abs(b.cx - target.x) < 24 && Math.abs(b.cz - target.z) < 24) {
      for (const p of pts) {
        const dir = p.clone().sub(from), len = dir.length();
        _ray.set(from, dir.normalize());
        if (_ray.intersectBox(b.box, _hit) && _hit.distanceTo(from) < len - 0.3) { f = true; break; }
      }
    }
    if (f !== b.faded) { b.faded = f; b.mesh.material = f ? BMATS[b.ci].fade : BMATS[b.ci].norm; }
  }
}

// ---- Mini harita: gezdikçe açılır, ekrandaki kamera açısına göre döndürülmüş
const minimap = {
  t: 0,
  update(rdt) {
    this.t -= rdt;
    if (this.t > 0) return;
    this.t = 0.15;
    for (const c of [player.pos, vehicle.pos, ...[...net.remotes.values()].map(r => r.pos)]) {
      const [ci, cj] = worldT(c.x, c.z);
      for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) if (city.tiles.has(tkey(i, j))) city.disc.add(tkey(i, j));
    }
    const cv = $('#minimap'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    const s = W / ((TX + TZ) / Math.SQRT2 + 2), k = s / Math.SQRT2;
    // dünya (x, z) [karo biriminde] -> ekran: kamera yaw 225° ile aynı yön
    g.setTransform(-k, -k, k, -k, W / 2, H / 2);
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.fillRect(-TX / 2 - 0.5, -TZ / 2 - 0.5, TX + 1, TZ + 1);
    g.fillStyle = '#9aa0ab';
    for (const key of city.disc) { const t = city.tiles.get(key); g.fillRect(t.x / TILE - 0.5, t.z / TILE - 0.5, 1, 1); }
    const dot = (p, col, r) => { g.fillStyle = col; g.beginPath(); g.arc(p.x / TILE, p.z / TILE, r, 0, Math.PI * 2); g.fill(); };
    const ex = nodePos(city.exit);
    if (!city.exitFound) {
      const [ei, ej] = worldT(ex.x, ex.z);
      if (city.disc.has(tkey(ei, ej))) { city.exitFound = true; banner('ÇIKIŞ BULUNDU!', '#7dff8a'); SFX.pickup(); }
    }
    if (city.exitFound) dot(ex, '#7dff8a', 0.75);
    for (const cp of city.cps) if (!cp.passed && city.disc.has(cp.key)) { g.fillStyle = '#ff5a5f'; g.fillRect(cp.x / TILE - 0.45, cp.z / TILE - 0.45, 0.9, 0.9); }
    dot(vehicle.pos, '#5aa9ff', 0.6);
    for (const r of net.remotes.values()) if (r.has) dot(r.pos, TAG_COLORS[r.slot], 0.45);
    dot(player.pos, '#ffcf1a', 0.5);
  },
};

/// Çember-AABB çarpışması. Bir şeye çarptıysa true döner.
function moveCircle(p, r, dx, dz) {
  p.x += dx;
  p.z += dz;
  let hit = false;
  for (const c of colliders) {
    const cx = clamp(p.x, c.minX, c.maxX), cz = clamp(p.z, c.minZ, c.maxZ);
    const ox = p.x - cx, oz = p.z - cz, d2 = ox * ox + oz * oz;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      p.x = cx + ox / d * r;
      p.z = cz + oz / d * r;
    } else {
      const l = p.x - c.minX, rr = c.maxX - p.x, t = p.z - c.minZ, b = c.maxZ - p.z, m = Math.min(l, rr, t, b);
      if (m === l) p.x = c.minX - r; else if (m === rr) p.x = c.maxX + r; else if (m === t) p.z = c.minZ - r; else p.z = c.maxZ + r;
    }
  }
  const bx = WORLD.x - r, bz = WORLD.z - r;
  if (p.x < -bx) { p.x = -bx; hit = true; } else if (p.x > bx) { p.x = bx; hit = true; }
  if (p.z < -bz) { p.z = -bz; hit = true; } else if (p.z > bz) { p.z = bz; hit = true; }
  return hit;
}

// ============================================================ Input

/// Dokunmatik durum: sanal joystick + basılı tutulan butonlar.
const touch = { x: 0, y: 0, id: null, ox: 0, oy: 0, held: new Set() };

const input = {
  keys: new Set(), buf: { light: -9, heavy: -9, jump: -9, dodge: -9, pickup: -9, fire: -9, special: -9 }, mouseHeavy: false, mouseLeft: false,
  padPrev: [], pad: null, swap: false, mouseNdc: new THREE.Vector2(), mouseT: -99,
  // Tampon oyun zamanıyla tutulur: hitstop ve düşük FPS'te girdi kaybolmaz
  press(a) { this.buf[a] = gt; },
  consume(a, win = 0.3) { if (gt - this.buf[a] <= win) { this.buf[a] = -9; return true; } return false; },
  move() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (Math.hypot(touch.x, touch.y) > 0.15) { x += touch.x; y += touch.y; }
    if (this.pad) {
      const ax = this.pad.axes[0] || 0, ay = this.pad.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.2) { x += ax; y -= ay; }
    }
    const m = Math.hypot(x, y);
    return m > 1 ? { x: x / m, y: y / m } : { x, y };
  },
  fireHeld() { return this.keys.has('KeyJ') || this.mouseLeft || touch.held.has('light') || !!(this.pad && (this.pad.buttons[2]?.pressed || this.pad.buttons[7]?.pressed)); },
  heavyHeld() { return this.keys.has('KeyK') || this.mouseHeavy || touch.held.has('heavy') || !!(this.pad && this.pad.buttons[3]?.pressed); },
  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    this.pad = null;
    for (const p of pads) if (p && p.connected) { this.pad = p; break; }
    if (!this.pad) return;
    const b = this.pad.buttons.map(x => x.pressed);
    const edge = i => b[i] && !this.padPrev[i];
    if (edge(2)) this.press('light');
    if (edge(3)) this.press('heavy');
    if (edge(0)) this.press('jump');
    if (edge(1)) this.press('dodge');
    if (edge(4)) this.swap = true;
    if (edge(5)) this.press('pickup');
    if (edge(7)) this.press('fire');
    if (edge(6)) this.press('special');
    this.padPrev = b;
  },
};
addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  input.keys.add(e.code);
  if (e.code === 'KeyJ') input.press('light');
  if (e.code === 'KeyK') input.press('heavy');
  if (e.code === 'Space') input.press('jump');
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.press('dodge');
  if (e.code === 'KeyQ') input.swap = true;
  if (e.code === 'KeyE') input.press('pickup');
  if (e.code === 'KeyF') input.press('special');
  if (e.code === 'KeyH') $('#help').hidden = !$('#help').hidden;
  if (e.code === 'KeyT' && net.active) net.enableMic().then(refreshLobby).catch(err => floatText(player.headPos(), err.message, '#ff5a5f', 15));
});
addEventListener('keyup', e => input.keys.delete(e.code));
addEventListener('blur', () => { input.keys.clear(); input.mouseHeavy = false; input.mouseLeft = false; });
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse') return;
  if (e.button === 0) { input.press('light'); input.mouseLeft = true; }
  if (e.button === 2) { input.press('heavy'); input.mouseHeavy = true; }
});
addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') return; if (e.button === 2) input.mouseHeavy = false; if (e.button === 0) input.mouseLeft = false; });
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  input.mouseNdc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  input.mouseT = performance.now() / 1000;
});
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());

// ---- Dokunmatik kontroller
function setupTouch() {
  const zone = $('#stickZone'), base = $('#stickBase'), knob = $('#stickKnob');
  const R = 56;
  const reset = () => { touch.id = null; touch.x = touch.y = 0; base.style.opacity = '0'; knob.style.transform = 'translate(-50%,-50%)'; };
  zone.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (touch.id !== null) return;
    touch.id = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY;
    zone.setPointerCapture(e.pointerId);
    base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.style.opacity = '1';
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== touch.id) return;
    let dx = e.clientX - touch.ox, dy = e.clientY - touch.oy;
    const m = Math.hypot(dx, dy);
    if (m > R) { dx = dx / m * R; dy = dy / m * R; }
    touch.x = dx / R; touch.y = -dy / R;
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  });
  for (const ev of ['pointerup', 'pointercancel']) zone.addEventListener(ev, e => { if (e.pointerId === touch.id) reset(); });
  reset();

  for (const b of document.querySelectorAll('#btns .b')) {
    const act = b.dataset.act;
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      b.classList.add('down');
      touch.held.add(act);
      if (act === 'swap') input.swap = true; else input.press(act);
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (_) {}
    });
    const up = () => { b.classList.remove('down'); touch.held.delete(act); };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
  }
  addEventListener('contextmenu', e => e.preventDefault());
}

let lastTouchUI = '';
/// Butonların etiket/görünürlüğünü duruma göre güncelle (sadece değişince DOM'a yazar).
function updateTouchUI() {
  const inV = player.inVehicle;
  const ctx = inV ? 'İn' : player.nearItem ? 'Al' : player.nearVehicle ? 'Bin' : '';
  const key = [inV, ctx, !!player.gun, player.adr >= 33, player.adr >= 100, player.mode].join('|');
  if (key === lastTouchUI) return;
  lastTouchUI = key;
  $('#bPick').textContent = ctx;
  $('#bPick').hidden = !ctx;
  $('#bSwap').hidden = !player.gun || inV;
  $('#bSwap').textContent = player.mode === 'gun' ? 'Yakın' : 'Silah';
  $('#bLight').textContent = inV || player.mode === 'gun' ? 'Ateş' : 'Vur';
  $('#bHeavy').textContent = inV ? 'Korna' : 'Ağır';
  for (const id of ['#bDodge', '#bJump', '#bSpec']) $(id).hidden = inV;
  $('#bSpec').classList.toggle('ready', player.adr >= 33);
  $('#bSpec').classList.toggle('full', player.adr >= 100);
}

// ============================================================ Ses (WebAudio sentez)

const SFX = {
  ctx: null, master: null, noise: null,
  init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  },
  burst(freq, q, dur, vol, type = 'lowpass') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rand(0.85, 1.15);
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  },
  thump(f0, dur, vol) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(40, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },
  hit(p = 0.6) { this.burst(rand(1100, 1800) * (0.7 + p * 0.4), 0.8, 0.14, 0.5 * p + 0.25); this.thump(rand(110, 160), 0.13, 0.55 * p); },
  swing() { this.burst(rand(2200, 3200), 1.5, 0.12, 0.12, 'bandpass'); },
  slam() { this.thump(90, 0.35, 0.9); this.burst(500, 0.7, 0.35, 0.6); },
  hurt() { this.thump(220, 0.2, 0.5); this.burst(700, 1, 0.18, 0.3); },
  shot(type) {
    if (type === 'Shotgun') { this.burst(1800, 0.6, 0.28, 0.9, 'lowpass'); this.thump(120, 0.2, 0.9); }
    else if (type === 'Rifle') { this.burst(3500, 0.5, 0.2, 0.8, 'highpass'); this.thump(160, 0.15, 0.7); }
    else if (type === 'SMG') { this.burst(3000, 0.7, 0.06, 0.4, 'highpass'); this.thump(200, 0.05, 0.3); }
    else { this.burst(2600, 0.7, 0.1, 0.6, 'highpass'); this.thump(180, 0.09, 0.55); }
  },
  tone(f, dur, vol, type = 'square', delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  horn() { this.tone(370, 0.35, 0.18, 'sawtooth'); this.tone(466, 0.35, 0.14, 'sawtooth'); },
  pickup() { this.tone(660, 0.08, 0.12); this.tone(990, 0.12, 0.12, 'square', 0.07); },
  empty() { this.tone(180, 0.05, 0.15, 'square'); },
  breakIt() { this.burst(3200, 2, 0.3, 0.7, 'bandpass'); this.thump(140, 0.2, 0.6); this.tone(220, 0.25, 0.08, 'sawtooth'); },
};

// ============================================================ Efektler

class Particles {
  constructor(max, additive) {
    this.max = max; this.next = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max); this.base = new Float32Array(max); this.a0 = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rgba', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } },
      vertexShader: `attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float uScale;
        void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.35, d); if (a * vC.a < 0.01) discard; gl_FragColor = vec4(vC.rgb, vC.a * a); }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const pts = new THREE.Points(g, this.mat);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    scene.add(pts);
  }
  emit(p, dir, n, o) {
    const c = new THREE.Color(o.color);
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % this.max;
      const d = new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(o.spread).add(dir).normalize();
      const sp = rand(o.speed[0], o.speed[1]);
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.vel.set([d.x * sp, d.y * sp, d.z * sp], i * 3);
      this.life[i] = this.maxLife[i] = rand(o.life * 0.6, o.life);
      const j = rand(0.85, 1.1);
      this.col.set([c.r * j, c.g * j, c.b * j, o.alpha ?? 1], i * 4);
      this.a0[i] = o.alpha ?? 1;
      this.base[i] = rand(o.size[0], o.size[1]);
      this.grav[i] = o.grav;
    }
  }
  update(dt) {
    this.mat.uniforms.uScale.value = innerHeight * camera.projectionMatrix.elements[5] * 0.5;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= this.grav[i] * 9.8 * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.pos[j + 1] < 0.03) { this.pos[j + 1] = 0.03; this.vel[j + 1] *= -0.25; this.vel[j] *= 0.6; this.vel[j + 2] *= 0.6; }
      const t = Math.max(0, this.life[i] / this.maxLife[i]);
      this.col[i * 4 + 3] = this.a0[i] * t;
      this.size[i] = this.base[i] * (0.35 + 0.65 * t);
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.rgba.needsUpdate = this.geo.attributes.size.needsUpdate = true;
  }
}

const FX = {
  sparks: null, soft: null, decals: [],
  init() { this.sparks = new Particles(700, true); this.soft = new Particles(900, false); },
  hit(p, dir, big) {
    const up = dir.clone().setY(0.35).normalize();
    this.sparks.emit(p, up, big ? 26 : 12, { color: 0xffd27a, speed: [5, 12], spread: 0.6, life: 0.22, size: [0.06, 0.12], grav: 0.6 });
    this.soft.emit(p, up, big ? 16 : 7, { color: 0x8a0f19, speed: [2, 6], spread: 0.8, life: 0.55, size: [0.12, 0.22], grav: 2.2 });
    if (big) this.decal(p);
  },
  dust(p, n = 18) {
    this.soft.emit(new V3(p.x, 0.15, p.z), new V3(0, 1, 0), n, { color: 0xbfb4a0, speed: [1.5, 4], spread: 2.2, life: 0.7, size: [0.45, 0.9], grav: -0.05, alpha: 0.55 });
  },
  shockwave(p) {
    this.dust(p, 45);
    this.sparks.emit(new V3(p.x, 0.6, p.z), new V3(0, 1, 0), 30, { color: 0xfff0b0, speed: [6, 14], spread: 1.6, life: 0.3, size: [0.07, 0.14], grav: 1 });
  },
  muzzle(p, dir) { this.sparks.emit(p, dir, 9, { color: 0xffe9a8, speed: [4, 9], spread: 0.35, life: 0.09, size: [0.1, 0.2], grav: 0 }); },
  glint(p) { this.sparks.emit(p, new V3(0, 1, 0), 4, { color: 0xffffff, speed: [1, 3], spread: 2, life: 0.25, size: [0.1, 0.18], grav: 0 }); },
  decal(p) {
    const n = 'Blood_' + (1 + Math.floor(Math.random() * 3));
    if (!G[n]) return;
    const o = G[n].scene.clone();
    o.position.set(p.x + rand(-0.4, 0.4), 0.012, p.z + rand(-0.4, 0.4));
    o.rotation.y = rand(0, 6.28);
    o.scale.setScalar(rand(0.22, 0.4));
    o.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.renderOrder = 1; } });
    scene.add(o);
    this.decals.push(o);
    if (this.decals.length > 40) scene.remove(this.decals.shift());
  },
  update(dt) { this.sparks.update(dt); this.soft.update(dt); },
};

/// Silahın arkasında kalan şerit (slash trail).
class Trail {
  constructor() {
    this.N = 16; this.life = 0.13; this.samples = []; this.color = new THREE.Color(0xffd23d);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.N * 2 * 3); this.col = new Float32Array(this.N * 2 * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < this.N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
  }
  clear() { this.samples.length = 0; this.geo.setDrawRange(0, 0); }
  update(t, base, tip, emitting) {
    if (emitting && base) this.samples.unshift({ b: base.clone(), p: tip.clone(), t });
    while (this.samples.length && (t - this.samples[this.samples.length - 1].t > this.life || this.samples.length > this.N)) this.samples.pop();
    const n = this.samples.length;
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const a = Math.max(0, 1 - (t - s.t) / this.life) * (1 - i / this.N);
      this.pos.set([s.b.x, s.b.y, s.b.z, s.p.x, s.p.y, s.p.z], i * 6);
      const c = this.color, w = Math.min(1, a * 1.6);
      this.col.set([c.r * a * 0.3, c.g * a * 0.3, c.b * a * 0.3, a * 0.2, w, w, w * 0.9 + c.b * 0.1, a], i * 8);
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
    this.geo.setDrawRange(0, n > 1 ? (n - 1) * 6 : 0);
  }
}

// ============================================================ Kamera / hitstop / combo

let freeze = 0;
const hitStop = s => { freeze = Math.max(freeze, s); };

const cam = {
  focus: new V3(), pitch: THREE.MathUtils.degToRad(60), yaw: THREE.MathUtils.degToRad(225), dist: 16, trauma: 0, ready: false,
  shake(a) { this.trauma = Math.min(1, this.trauma + a); },
  update(rdt, target) {
    if (!this.ready) { this.focus.copy(target); this.ready = true; }
    this.focus.lerp(target, 1 - Math.exp(-6 * rdt));
    const cp = Math.cos(this.pitch);
    const off = new V3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.dist);
    camera.position.copy(this.focus).add(off);
    camera.lookAt(this.focus);
    const s = this.trauma * this.trauma, t = performance.now() * 0.035;
    const n1 = (Math.sin(t * 1.7) + Math.sin(t * 3.1 + 1)) * 0.5, n2 = (Math.sin(t * 2.3 + 2) + Math.sin(t * 4.3)) * 0.5;
    camera.translateX(n1 * 0.45 * s);
    camera.translateY(n2 * 0.45 * s);
    camera.rotateZ((Math.sin(t * 2.9) * 0.5) * 0.04 * s);
    this.trauma = Math.max(0, this.trauma - 1.6 * rdt);
  },
};

let gt = 0; // oyun zamanı (hitstop'ta durur)

const combo = {
  count: 0, last: -9, best: 0, kills: 0,
  add() {
    this.count = gt - this.last > 2 ? 1 : this.count + 1;
    this.last = gt;
    this.best = Math.max(this.best, this.count);
    const el = $('#combo');
    if (this.count >= 2) {
      el.querySelector('.big').textContent = `x${this.count} COMBO!`;
      el.classList.add('on');
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }
    this.stats();
  },
  kill() { this.kills++; this.stats(); },
  stats() { $('#stats').textContent = `En iyi x${this.best} · Öldürme ${this.kills}`; },
  update() { if (this.count > 0 && gt - this.last > 2) { this.count = 0; $('#combo').classList.remove('on'); } },
};

let bannerTimer = null;
function banner(text, color = 'var(--hazard)') {
  const el = $('#dead');
  el.textContent = text;
  el.style.color = color;
  el.style.display = 'grid';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.style.display = 'none'; }, 1600);
}

// ============================================================ Aktörler

const angleTo = (dx, dz) => Math.atan2(dx, dz);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

class Actor {
  constructor(name, radius) {
    this.g = G[name];
    this.model = SkeletonUtils.clone(this.g.scene);
    this.root = new THREE.Group();
    this.root.add(this.model);
    scene.add(this.root);
    this.mats = [];
    this.model.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = true;
      m.frustumCulled = false;
      m.material = m.material.clone();
      this.mats.push(m.material);
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.acts = {}; this.lens = {};
    for (const clip of this.g.animations) {
      const n = clip.name.split('|').pop();
      const a = this.mixer.clipAction(clip);
      if (!LOOP.has(n)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.acts[n] = a; this.lens[n] = clip.duration;
    }
    this.cur = null;
    this.pos = this.root.position;
    this.yaw = 0; this.yVel = 0; this.push = new V3();
    this.radius = radius; this.flashT = 0;
  }
  has(n) { return !!this.acts[n]; }
  len(n) { return this.lens[n] || 0.6; }
  play(n, fade = 0.1, speed = 1, restart = false) {
    const a = this.acts[n];
    if (!a) return;
    this.curName = n; this.curSpeed = speed;
    if (restart || a !== this.cur) this.playN = (this.playN || 0) + 1;
    if (a === this.cur) {
      a.timeScale = speed;
      if (restart) { a.reset(); a.timeScale = speed; a.setEffectiveWeight(1); a.play(); }
      return;
    }
    a.reset(); a.timeScale = speed; a.setEffectiveWeight(1); a.play();
    if (this.cur) this.cur.crossFadeTo(a, fade, false);
    this.cur = a;
  }
  forward() { return new V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  face(dx, dz, dt, rate = 16) {
    if (dx * dx + dz * dz < 1e-6) return;
    const d = wrap(angleTo(dx, dz) - this.yaw);
    this.yaw += clamp(d, -rate * dt, rate * dt);
  }
  faceNow(x, z) { const dx = x - this.pos.x, dz = z - this.pos.z; if (dx * dx + dz * dz > 1e-6) this.yaw = angleTo(dx, dz); }
  flash() {
    this.flashT = 0.07;
    for (const m of this.mats) if (m.emissive) { m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = 1; }
  }
  tickVisual(dt, rdt) {
    this.mixer.update(dt);
    if (this.flashT > 0) {
      this.flashT -= rdt;
      if (this.flashT <= 0) for (const m of this.mats) if (m.emissive) m.emissive.setRGB(0, 0, 0);
    }
    this.root.rotation.y = this.yaw;
  }
  /// Yatay hareket + yerçekimi + itme. Çarpışma oldu mu döner.
  motor(hx, hz, dt, friction = 18, grav = -32) {
    const pl = this.push.length();
    if (pl > 0) this.push.multiplyScalar(Math.max(0, pl - friction * dt) / pl);
    const hit = moveCircle(this.pos, this.radius, (hx + this.push.x) * dt, (hz + this.push.z) * dt);
    const fl = groundY(this.pos.x, this.pos.z);
    if (this.yVel <= 0 && this.pos.y <= fl + 0.15) { this.pos.y = fl; this.yVel = 0; }
    else {
      this.yVel += grav * dt;
      this.pos.y = Math.max(fl, this.pos.y + this.yVel * dt);
      if (this.pos.y === fl && this.yVel < 0) this.yVel = 0;
    }
    return hit;
  }
  get grounded() { return this.yVel <= 0 && this.pos.y <= groundY(this.pos.x, this.pos.z) + 0.15; }
  dispose() {
    scene.remove(this.root);
    for (const m of this.mats) m.dispose();
  }
}

// ============================================================ Run ekonomisi: hurda, yükseltmeler, atölye (Faz 4)

const perks = { dmg: 1, crit: 0, durMul: 1, adrMul: 1, leech: 0, spinCost: 33, magnet: 2.2, vArmor: 0, ram: 1, ramBreak: 8, ramHit: 28 };
const owned = {};
let scrap = 0, scrapTotal = 0;
let nextCp = 0, paused = false, shopOpen = false;

const UPGRADES = [
  { id: 'dmg', name: 'Keskin kenar', desc: 'Yakın dövüş hasarı +%20', cost: 12, max: 4, apply() { perks.dmg += 0.2; } },
  { id: 'crit', name: 'Kritik vuruş', desc: '%12 şansla iki kat hasar', cost: 14, max: 3, apply() { perks.crit += 0.12; } },
  { id: 'dur', name: 'Bantlı sap', desc: 'Silahlar %50 daha geç kırılır, eldeki silah onarılır', cost: 8, max: 3,
    apply() { perks.durMul += 0.5; player.equip(player.weapon); } },
  { id: 'hp', name: 'Kalın ceket', desc: 'Maks. can +25 ve canın dolar', cost: 10, max: 4, apply() { player.maxHp += 25; player.hp = player.maxHp; } },
  { id: 'dash', name: 'Hafif adım', desc: '+1 dash şarjı', cost: 16, max: 1, apply() { player.dashMax++; player.dashCharges = player.dashMax; } },
  { id: 'adr', name: 'Adrenalin', desc: 'Adrenalin kazancı +%40', cost: 10, max: 2, apply() { perks.adrMul += 0.4; } },
  { id: 'leech', name: 'Yamyam', desc: 'Her öldürme 3 can verir', cost: 14, max: 2, apply() { perks.leech += 3; } },
  { id: 'spin', name: 'Girdap ustası', desc: 'Girdap 33 yerine 25 adrenalin harcar', cost: 12, max: 1, apply() { perks.spinCost = 25; } },
  { id: 'magnet', name: 'Mıknatıs', desc: 'Hurdayı ve ihtiyacın olan mermi/ilk yardımı uzaktan çek', cost: 6, max: 1, apply() { perks.magnet = 4.5; } },
  { id: 'ammo', name: 'Cephane', desc: 'Eldeki ateşli silaha +%100 mermi; silahın yoksa tabanca', cost: 10, max: 9,
    apply() {
      if (player.gun) player.ammo += GUNS[player.gun].ammo;
      else { player.gun = 'Pistol'; player.ammo = GUNS.Pistol.ammo; }
      hud();
    } },
  { id: 'armor', name: 'Zırh plakaları', desc: 'Araç: +150 maks. can, %20 daha az hasar', cost: 20, max: 1,
    apply() { vehUp('armor'); } },
  { id: 'ram', name: 'Koç tamponu', desc: 'Araç: ezme hasarı +%60, barikatları yavaşken ve az hasarla kırar', cost: 14, max: 1,
    apply() { vehUp('ram'); } },
  { id: 'repair', name: 'Tamir', desc: 'Araca +120 can', cost: 8, max: 99, apply() { vehUp('repair'); } },
];

/// Araç yükseltmesi: araç host'ta hesaplandığı için orada uygulanır.
function vehUp(id, fromNet) {
  if (net.client && !fromNet) { net.send('veh', { a: 'vup', id }, net.hostId); return; }
  if (id === 'armor') { perks.vArmor = 0.2; vehicle.maxHp += 150; vehicle.hp += 150; if (!vehicle.armored) vehicle.setModel('Vehicle_Pickup_Armored'); vehicle.armored = true; }
  if (id === 'ram') { perks.ram = 1.6; perks.ramBreak = 4.5; perks.ramHit = 8; }
  if (id === 'repair') vehicle.hp = Math.min(vehicle.maxHp, vehicle.hp + 120);
}

function addScrap(v) {
  scrap += v; scrapTotal += v;
  const el = $('#scrap');
  el.textContent = `Hurda ${scrap}`;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}

/// Hurda parçaları: ölen zombiden/kırılan sandıktan saçılır, oyuncuya çekilir.
function dropScrap(pos, v) {
  const n = Math.min(4, v);
  for (let i = 0; i < n; i++) {
    const share = Math.floor(v / n) + (i < v % n ? 1 : 0);
    addItem('scrap', null, pos.x, pos.z, { v: share });
  }
}

function openShop(i) {
  paused = true;
  shopOpen = true;
  if (net.isHost) { net.pendingShop = new Set(net.remotes.keys()); net.shopWaitUntil = performance.now() + 45000; }
  const region = i + 1;
  const avail = UPGRADES.filter(u => u.id !== 'repair' && (owned[u.id] || 0) < u.max);
  const pick = [];
  while (pick.length < 3 && avail.length) pick.push(avail.splice(Math.floor(Math.random() * avail.length), 1)[0]);
  if (vehicle.hp < vehicle.maxHp * 0.85) pick.push(UPGRADES.find(u => u.id === 'repair'));
  const cards = $('#cards');
  cards.textContent = '';
  for (const u of pick) {
    const cost = u.cost + region * 2;
    const b = document.createElement('button');
    b.className = 'upg';
    const lv = owned[u.id] || 0;
    const h = document.createElement('b'); h.textContent = u.name + (u.max > 1 && u.max < 9 ? ` ${lv + 1}/${u.max}` : '');
    const d = document.createElement('span'); d.textContent = u.desc;
    const c = document.createElement('i'); c.textContent = `${cost} hurda`;
    b.append(h, d, c);
    b.dataset.cost = cost;
    b.addEventListener('click', () => {
      if (scrap < cost || b.disabled) return;
      scrap -= cost;
      owned[u.id] = lv + 1;
      u.apply();
      SFX.pickup();
      b.disabled = true;
      b.classList.add('bought');
      c.textContent = 'Alındı';
      refreshShop();
    });
    cards.append(b);
  }
  $('#shopTitle').textContent = `Atölye molası · Bölge ${region} temizlendi`;
  refreshShop();
  $('#shop').hidden = false;
  const first = cards.querySelector('button:not([disabled])');
  (first || $('#shopGo')).focus({ preventScroll: true });
}

function refreshShop() {
  $('#shopScrap').textContent = `Hurda: ${scrap}`;
  $('#scrap').textContent = `Hurda ${scrap}`;
  for (const b of document.querySelectorAll('#cards .upg:not(.bought)')) b.disabled = scrap < +b.dataset.cost;
}

function closeShop() {
  $('#shop').hidden = true;
  shopOpen = false;
  paused = false;
  if (net.client) net.send('shopd', 1, net.hostId);
  if (net.isHost && net.pendingShop.size) floatText(player.headPos(), 'Diğer oyuncular atölyede…', '#cfd3da', 16);
  last = performance.now();
  for (const k of Object.keys(input.buf)) input.buf[k] = -9;
  banner(`Bölge ${nextCp + 1}`, 'var(--hazard)');
}

// ============================================================ Loot / eşyalar

const items = [];
const breakables = [];
const raycaster = new THREE.Raycaster();
const aimPlane = new THREE.Plane(new V3(0, 1, 0), -1);
const ITEM_COLORS = { melee: 0x6fd3ff, gun: 0xffcf1a, ammo: 0xffa23a, health: 0x7dff8a };
const beamGeo = new THREE.CylinderGeometry(0.16, 0.16, 3, 12, 1, true).translate(0, 1.5, 0);
const ringGeo = new THREE.RingGeometry(0.42, 0.58, 32).rotateX(-Math.PI / 2);
const scrapGeo = new THREE.BoxGeometry(0.2, 0.12, 0.16);
const scrapMats = [0x8d939c, 0x6f747c, 0xb4742f].map(c => new THREE.MeshStandardMaterial({ color: c, metalness: 0.6, roughness: 0.45 }));

class Item {
  constructor(kind, id, x, z, extra = {}) {
    this.kind = kind; this.id = id; this.extra = extra; this.x = x; this.z = z; this.t = 0; this.dead = false;
    this.g = new THREE.Group();
    this.g.position.set(x, groundY(x, z), z);
    scene.add(this.g);
    if (kind === 'scrap') {
      // Küçük metal parça: halka/ışın yok, saçılarak düşer
      const m = new THREE.Mesh(scrapGeo, scrapMats[Math.floor(Math.random() * scrapMats.length)]);
      m.castShadow = true;
      m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
      this.model = m;
      this.g.add(m);
      this.vel = new V3(rand(-2.5, 2.5), rand(4, 6.5), rand(-2.5, 2.5));
      this.y = 0.6;
      return;
    }
    const color = ITEM_COLORS[kind];
    const glow = (geo, op) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.g.add(m);
      return m;
    };
    this.ring = glow(ringGeo, 0.85);
    this.ring.position.y = 0.03;
    this.beam = glow(beamGeo, kind === 'gun' ? 0.2 : 0.12);
    this.model = this.makeModel();
    this.g.add(this.model);
  }
  makeModel() {
    const wrap = new THREE.Group();
    if (this.kind === 'melee' || this.kind === 'gun') {
      const src = G['Wpn_' + this.id];
      if (src) {
        const m = src.scene.clone();
        const b = new THREE.Box3().setFromObject(m), s = b.getSize(new V3());
        const k = (this.kind === 'gun' ? 0.75 : 0.95) / Math.max(s.x, s.y, s.z);
        m.scale.setScalar(k);
        m.position.copy(b.getCenter(new V3()).multiplyScalar(-k));
        m.traverse(o => { if (o.isMesh) o.castShadow = true; });
        const tilt = new THREE.Group();
        tilt.add(m);
        tilt.rotation.z = Math.PI / 6;
        wrap.add(tilt);
      }
    } else if (this.kind === 'ammo') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.32), new THREE.MeshStandardMaterial({ color: 0x5d6b3a }));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.34), new THREE.MeshStandardMaterial({ color: 0xffcf1a }));
      box.castShadow = true;
      wrap.add(box, band);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.3), new THREE.MeshStandardMaterial({ color: 0xf3f1ea }));
      const red = new THREE.MeshStandardMaterial({ color: 0xe0313f });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.32), red);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.32), red);
      box.castShadow = true;
      wrap.add(box, c1, c2);
    }
    return wrap;
  }
  update(dt) {
    this.t += dt;
    if (this.kind === 'scrap') {
      const dx = player.pos.x - this.x, dz = player.pos.z - this.z, d = Math.hypot(dx, dz);
      const mag = player.inVehicle ? Math.max(perks.magnet, 4) : perks.magnet;
      if (this.t > 0.35 && d < mag) {
        const sp = Math.min(d / dt, 9 + (mag - d) * 3);
        this.x += dx / d * sp * dt; this.z += dz / d * sp * dt;
        this.y += (0.5 - this.y) * Math.min(1, dt * 8);
      } else if (this.y > 0.09 || this.vel.y > 0) {
        this.vel.y -= 22 * dt;
        this.x += this.vel.x * dt; this.z += this.vel.z * dt; this.y += this.vel.y * dt;
        if (this.y < 0.09) { this.y = 0.09; this.vel.set(0, 0, 0); }
        this.model.rotation.x += dt * 9;
      }
      this.g.position.set(this.x, groundY(this.x, this.z) + this.y, this.z);
      if (this.t > 22) this.dead = true;
      return;
    }
    // Mıknatıs yükseltmesi: diğer eşyaları da yavaşça çeker
    if (perks.magnet > 3 && !this.dead && this.wanted()) {
      const dx = player.pos.x - this.x, dz = player.pos.z - this.z, d = Math.hypot(dx, dz);
      if (d < perks.magnet && d > 0.3) { this.x += dx / d * 4 * dt; this.z += dz / d * 4 * dt; this.g.position.x = this.x; this.g.position.z = this.z; }
    }
    this.model.rotation.y += dt * 1.8;
    this.model.position.y = 0.65 + Math.sin(this.t * 3) * 0.08;
    this.ring.scale.setScalar(1 + Math.sin(this.t * 4) * 0.06);
    if (this.t > 25) this.g.visible = Math.floor(this.t * 8) % 2 === 0;
    if (this.t > 30) this.dead = true;
  }
  /// Mıknatıs sadece toplanabilecek eşyayı çeker (mermi dolu/silah yoksa mermiyi çekmez).
  wanted() {
    if (this.kind === 'health') return player.hp < player.maxHp;
    if (this.kind === 'ammo') return !!player.gun && player.ammo < GUNS[player.gun].ammo * 2;
    return false;
  }
  dispose() { scene.remove(this.g); }
}

function itemLabel(it) {
  if (it.kind === 'melee') return `${WEAPONS[it.id].label} (dayanıklılık ${it.extra.dur})`;
  if (it.kind === 'gun') return `${GUNS[it.id].label} (${it.extra.ammo} mermi)`;
  return it.kind === 'ammo' ? 'Mermi' : 'İlk yardım';
}

function dropItem(kind, id, pos, extra = {}, spread = 0.7) {
  const a = rand(0, Math.PI * 2), r = rand(0, spread);
  const x = clamp(pos.x + Math.cos(a) * r, -WORLD.x + 1, WORLD.x - 1);
  const z = clamp(pos.z + Math.sin(a) * r, -WORLD.z + 1, WORLD.z - 1);
  if (net.client) { net.send('drop', { k: kind, i: id, x, z, e: extra }, net.hostId); return; }
  addItem(kind, id, x, z, extra);
}

/// Eşyayı oluştur; host ise herkese bildir.
function addItem(kind, id, x, z, extra = {}, iid) {
  const it = new Item(kind, id, x, z, extra);
  it.iid = iid ?? ++net.iid;
  net.iById.set(it.iid, it);
  items.push(it);
  if (net.isHost) net.bcast('iadd', [it.iid, kind, id, r2(x), r2(z), extra]);
  return it;
}

function randomLoot(kind) {
  if (kind === 'gun') {
    const ids = Object.keys(GUNS), id = ids[Math.floor(Math.random() * ids.length)];
    return [id, { ammo: GUNS[id].ammo }];
  }
  const id = WEAPON_ORDER[Math.floor(Math.random() * WEAPON_ORDER.length)];
  return [id, { dur: WEAPONS[id].dur }];
}

/// Zombi ölünce ne düşürür. Büyük zombiler daha cömert.
function rollDrop(z) {
  const p = z.pos;
  if (z.tier === 2) { // boss her zaman silah + ilk yardım bırakır
    const [id, ex] = randomLoot(Math.random() < 0.5 ? 'gun' : 'melee');
    dropItem(id in GUNS ? 'gun' : 'melee', id, p, ex);
    dropItem('health', null, p, {});
    return;
  }
  const bonus = (z.type === 'Zombie_Chubby' ? 1.6 : 1) * (z.tier === 1 ? 2.5 : 1);
  const r = Math.random();
  if (r < 0.015 * bonus) { const [id, ex] = randomLoot('gun'); dropItem('gun', id, p, ex); }
  else if (r < 0.045 * bonus) { const [id, ex] = randomLoot('melee'); dropItem('melee', id, p, ex); }
  else if (r < 0.10 * bonus) dropItem('ammo', null, p);
  else if (r < 0.14 * bonus) dropItem('health', null, p);
}

function addBreakable(o, kind, hp, force = null) {
  const col = o.userData.col;
  const c = new THREE.Box3().setFromObject(o).getCenter(new V3());
  const b = { o, col, x: c.x, z: c.z, hp, kind, force, bi: breakables.length };
  if (col) col.b = b;
  breakables.push(b);
  return b;
}

/// Kırılan sandık/barikatın görüntüsü ve çarpışması kalkar (loot ayrı).
function breakVisual(b, fx) {
  b.broken = true;
  scene.remove(b.o);
  const i = colliders.indexOf(b.col);
  if (i >= 0) colliders.splice(i, 1);
  if (!fx) return;
  const p = new V3(b.x, 0, b.z);
  FX.dust(p, 30);
  FX.sparks.emit(new V3(b.x, 0.6, b.z), new V3(0, 1, 0), 25, { color: 0xc9a26b, speed: [3, 8], spread: 1.5, life: 0.6, size: [0.08, 0.16], grav: 2 });
  SFX.breakIt();
  if (Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < 14) cam.shake(0.2);
}

function hitChest(b, dir) {
  b.hp--;
  FX.hit(new V3(b.x, 0.6, b.z), dir, false);
  b.o.rotation.z = rand(-0.15, 0.15);
  setTimeout(() => { b.o.rotation.z = 0; }, 90);
  if (b.hp > 0) return;
  breakVisual(b, true);
  if (net.isHost) net.bcast('brk', b.bi);
  const p = new V3(b.x, 0, b.z);
  if (b.kind === 'barrier') {
    dropScrap(p, 1);
    if (Math.random() < 0.25) dropItem('ammo', null, p, {}, 0.5);
    floatText(new V3(b.x, 1.6, b.z), 'KIRILDI', '#e6c48a', 18);
    return;
  }
  dropScrap(p, 6 + Math.floor(Math.random() * 5));
  if (b.force) dropItem('gun', b.force, p, { ammo: GUNS[b.force].ammo }, 0.2);
  else {
    const kind = Math.random() < 0.4 ? 'gun' : 'melee';
    const [id, ex] = randomLoot(kind);
    dropItem(kind, id, p, ex, 0.3);
  }
  if (Math.random() < 0.55) dropItem(Math.random() < 0.6 ? 'ammo' : 'health', null, p, {}, 1);
  floatText(new V3(b.x, 1.6, b.z), 'SANDIK!', '#e6c48a', 22);
}

// ============================================================ Mermi izi, ışın testleri

const tracers = [];
const tracerGeo = new THREE.BoxGeometry(0.045, 0.045, 1).translate(0, 0, 0.5);
function addTracer(a, b) {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(a);
  m.lookAt(b);
  m.scale.z = Math.max(0.01, a.distanceTo(b));
  scene.add(m);
  tracers.push({ m, life: 0.08 });
}
function updateTracers(rdt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i];
    t.life -= rdt;
    t.m.material.opacity = Math.max(0, t.life / 0.08);
    if (t.life <= 0) { scene.remove(t.m); t.m.material.dispose(); tracers.splice(i, 1); }
  }
}

/// Yatay ışın ile duvar/engel kesişimi (2D slab testi).
function rayWall(o, d, maxT) {
  let best = maxT;
  for (const c of colliders) {
    const tx1 = (c.minX - o.x) / d.x, tx2 = (c.maxX - o.x) / d.x;
    const tz1 = (c.minZ - o.z) / d.z, tz2 = (c.maxZ - o.z) / d.z;
    const tmin = Math.max(Math.min(tx1, tx2), Math.min(tz1, tz2));
    const tmax = Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2));
    if (tmax >= tmin && tmin > 0 && tmin < best) best = tmin;
  }
  return best;
}

/// Işının deldiği zombiler, yakından uzağa.
function rayZombies(o, d, maxT) {
  const out = [];
  for (const z of zombies) {
    if (z.dead) continue;
    const cx = z.pos.x - o.x, cz = z.pos.z - o.z, t = cx * d.x + cz * d.z;
    if (t < 0 || t > maxT) continue;
    const r = z.radius + 0.15, perp2 = cx * cx + cz * cz - t * t;
    if (perp2 > r * r) continue;
    out.push({ z, t: Math.max(0, t - Math.sqrt(r * r - perp2)) });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ============================================================ Uçan yazılar, yavaş çekim, HUD

const floats = [];
function floatText(pos, text, color = '#ffcf1a', size = 22) {
  const el = document.createElement('div');
  el.className = 'ft';
  el.textContent = text;
  el.style.color = color;
  el.style.fontSize = size + 'px';
  $('#floats').append(el);
  floats.push({ el, pos: pos.clone(), t: 0 });
}
function updateFloats(rdt) {
  const v = new V3();
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.t += rdt;
    v.copy(f.pos); v.y += f.t * 1.1;
    v.project(camera);
    f.el.style.transform = `translate(-50%,-50%) translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px) scale(${1 + Math.max(0, 0.15 - f.t) * 3})`;
    f.el.style.opacity = String(Math.max(0, 1 - Math.max(0, f.t - 0.5) / 0.6));
    if (f.t > 1.1) { f.el.remove(); floats.splice(i, 1); }
  }
}

let slow = 0;
const slowMo = s => { slow = Math.max(slow, s); };

function hud() {
  if (!player) return;
  const W = WEAPONS[player.weapon], inf = W.dur === Infinity;
  const r = inf ? 1 : player.dur / player.durMax;
  $('#sMelee b').textContent = W.label;
  const bar = $('#sMelee .dur i');
  bar.style.transform = `scaleX(${r})`;
  bar.style.background = r > 0.5 ? '#7dff8a' : r > 0.2 ? '#ffcf1a' : '#ff5a5f';
  $('#sMelee .dur').style.visibility = inf ? 'hidden' : 'visible';
  $('#sGun b').textContent = player.gun ? GUNS[player.gun].label : 'Boş';
  $('#sGun .ammo').textContent = player.gun ? `${player.ammo} mermi` : 'sandık kır, loot topla';
  $('#sMelee').classList.toggle('on', player.mode === 'melee');
  $('#sGun').classList.toggle('on', player.mode === 'gun');
}

// ------------------------------------------------------------ Oyuncu

const zombies = [];

class Player extends Actor {
  constructor(charName = 'Characters_Lis') {
    super(charName, 0.35);
    this.maxHp = 100; this.hp = 100; this.adr = 0;
    this.state = 'move'; this.st = 0; this.runTime = 0;
    this.hitSet = new Set(); this.inv = false; this.lastDodge = -9;
    this.mode = 'melee'; this.gun = null; this.ammo = 0; this.fireCd = 0; this.lastShot = -9;
    this.uppercutHints = 0; this.nearItem = null; this.inVehicle = false;
    this.cd = {};
    this.dashMax = 2; this.dashCharges = 2; this.dashRecharge = 0; this.dodgeEnd = -9; this.invUntil = 0;
    this.weaponNodes = {};
    for (const n of WEAPON_NODES) { const o = this.model.getObjectByName(n); if (o) this.weaponNodes[n] = o; }
    this.trail = new Trail();
    this.equip('WoodenBat_Barbed');
    this.play('Idle');
  }
  get W() { return WEAPONS[this.weapon]; }

  // ---------------------------------------------------------- Silahlar

  equip(w, dur) {
    this.weapon = w;
    this.durMax = WEAPONS[w].dur === Infinity ? Infinity : Math.round(WEAPONS[w].dur * perks.durMul);
    this.dur = Math.min(dur ?? this.durMax, this.durMax);
    const len = this.W.chain;
    this.seq = Array.from({ length: len }, (_, i) => (i === len - 1 ? 2 : i % 2));
    this.blade = null;
    const o = this.weaponNodes[w];
    if (o) {
      let mesh = null;
      o.traverse(m => { if (!mesh && m.isMesh) mesh = m; });
      if (mesh) {
        mesh.geometry.computeBoundingBox();
        const b = mesh.geometry.boundingBox, size = b.getSize(new V3()), c = b.getCenter(new V3());
        const ax = size.x > size.y ? (size.x > size.z ? 'x' : 'z') : (size.y > size.z ? 'y' : 'z');
        const e = new V3(); e[ax] = size[ax] / 2;
        const p1 = c.clone().add(e), p2 = c.clone().sub(e);
        this.blade = { mesh, tip: p1.lengthSq() > p2.lengthSq() ? p1 : p2, base: c.clone() };
      }
    }
    this.trail.color.set(this.W.color);
    this.trail.clear();
    this.showHeld();
    hud();
  }

  showHeld() {
    const held = this.mode === 'gun' ? this.gun : this.weapon;
    for (const [n, o] of Object.entries(this.weaponNodes)) o.visible = n === held;
  }

  setMode(m) {
    if (m === 'gun' && !this.gun) { floatText(this.headPos(), 'Ateşli silah yok', '#cfd3da', 16); return; }
    this.mode = m;
    this.trailOn = false;
    this.trail.clear();
    this.showHeld();
    hud();
  }

  wearWeapon() {
    if (this.weapon === 'Fists') return;
    this.dur--;
    if (this.dur === Math.ceil(this.durMax * 0.2)) floatText(this.headPos(), 'Silah çatlıyor!', '#ffb347', 18);
    if (this.dur <= 0) {
      const [, tip] = this.bladeWorld();
      const p = tip || this.headPos();
      FX.hit(p, this.forward(), false);
      FX.sparks.emit(p, new V3(0, 1, 0), 30, { color: 0xd9c3a0, speed: [3, 8], spread: 2, life: 0.5, size: [0.08, 0.16], grav: 2 });
      floatText(this.headPos(), `${this.W.label} KIRILDI!`, '#ff5a5f', 24);
      cam.shake(0.25);
      SFX.breakIt();
      this.equip('Fists');
    }
    hud();
  }

  headPos() { return new V3(this.pos.x, this.pos.y + 2, this.pos.z); }

  bladeWorld() {
    if (!this.blade || this.mode !== 'melee') return [null, null];
    const m = this.blade.mesh;
    return [m.localToWorld(this.blade.base.clone()), m.localToWorld(this.blade.tip.clone())];
  }

  // ---------------------------------------------------------- Eşyalar

  handleItems() {
    let near = null, nd = 1.5;
    for (const it of items) {
      if (it.dead) continue;
      const d = Math.hypot(it.x - this.pos.x, it.z - this.pos.z);
      if (it.req) continue; // host'tan cevap bekleniyor
      if (it.kind === 'scrap') {
        if (d < (this.inVehicle ? 2.6 : 0.8) && it.t > 0.35) {
          if (net.client) { it.req = true; it.g.visible = false; net.send('take', it.iid, net.hostId); continue; }
          it.dead = true; addScrap(it.extra.v); SFX.tone(1400 + Math.random() * 300, 0.04, 0.05, 'triangle');
        }
        continue;
      }
      if (it.kind === 'ammo' || it.kind === 'health') {
        if (d < 1.1) {
          if (net.client) { if (it.wanted()) { it.req = true; it.g.visible = false; net.send('take', it.iid, net.hostId); } }
          else if (this.autoTake(it)) it.dead = true;
        }
        continue;
      }
      if (d < nd) { nd = d; near = it; }
    }
    if (this.inVehicle) near = null;
    this.nearItem = near;
    this.nearVehicle = !near && !this.inVehicle && this.state === 'move' && vehicle && !vehicle.destroyed && !vehicle.driver && vehicle.surfaceDist(this.pos.x, this.pos.z) < 1.3;
    if (near && this.state === 'move' && input.consume('pickup')) {
      if (net.client) { near.req = true; near.g.visible = false; net.send('take', near.iid, net.hostId); }
      else this.take(near);
    }
    else if (this.nearVehicle && input.consume('pickup')) this.enterVehicle();
  }

  autoTake(it) {
    if (it.kind === 'health') {
      if (this.hp >= this.maxHp) return false;
      this.hp = Math.min(this.maxHp, this.hp + 30);
      floatText(this.headPos(), '+30 CAN', '#7dff8a');
      SFX.pickup();
      return true;
    }
    if (!this.gun) return false;
    const g = GUNS[this.gun];
    if (this.ammo >= g.ammo * 2) return false;
    this.ammo = Math.min(g.ammo * 2, this.ammo + Math.ceil(g.ammo * 0.6));
    floatText(this.headPos(), '+MERMİ', '#ffa23a');
    SFX.pickup();
    hud();
    return true;
  }

  /// Host'un onayladığı eşya (çok oyunculu istemci).
  receive(kind, id, extra) {
    if (kind === 'scrap') { addScrap(extra.v); SFX.tone(1400 + Math.random() * 300, 0.04, 0.05, 'triangle'); return; }
    if (kind === 'ammo' || kind === 'health') { this.autoTake({ kind }); return; }
    this.take({ kind, id, extra });
  }

  take(it) {
    const back = this.pos.clone().addScaledVector(this.forward(), -0.9);
    if (it.kind === 'melee') {
      if (this.weapon !== 'Fists' && this.dur > 0) dropItem('melee', this.weapon, back, { dur: this.dur }, 0.1);
      this.mode = 'melee';
      this.equip(it.id, it.extra.dur);
      floatText(this.headPos(), WEAPONS[it.id].label, '#6fd3ff');
    } else {
      if (this.gun) dropItem('gun', this.gun, back, { ammo: this.ammo }, 0.1);
      this.gun = it.id;
      this.ammo = it.extra.ammo;
      this.mode = 'gun';
      this.showHeld();
      this.trail.clear();
      floatText(this.headPos(), GUNS[it.id].label + '!', '#ffcf1a');
    }
    it.dead = true;
    SFX.pickup();
    hud();
  }

  // ---------------------------------------------------------- Araç

  enterVehicle() {
    this.inVehicle = true;
    vehicle.driver = true;
    vehicle.drv = 'me';
    if (net.client) { vehicle.claimT = performance.now(); net.send('veh', { a: 'enter' }, net.hostId); }
    this.root.visible = false;
    this.trailOn = false;
    this.trail.clear();
    this.set('drive');
    SFX.tone(140, 0.12, 0.2, 'square');
    floatText(new V3(vehicle.pos.x, 2.6, vehicle.pos.z), TOUCH ? 'Sol yarı: gaz ve direksiyon' : 'W/S gaz-fren · A/D direksiyon · E in', '#ffffff', 15);
  }

  exitVehicle() {
    this.inVehicle = false;
    if (vehicle) {
      vehicle.driver = false;
      vehicle.drv = null;
      if (net.client) net.send('veh', { a: 'exit' }, net.hostId);
      this.pos.copy(vehicle.pos).addScaledVector(vehicle.left, 2.0);
      this.pos.y = 0;
      moveCircle(this.pos, this.radius, 0, 0);
      this.yaw = vehicle.yaw;
    }
    this.yVel = 0;
    this.root.visible = true;
    this.set('move');
  }

  syncSeat() {
    this.pos.copy(vehicle.pos).addScaledVector(vehicle.left, 0.45).addScaledVector(vehicle.fwd, 0.3);
    this.pos.y = 0.6;
    this.yaw = vehicle.yaw;
  }

  uDrive() {
    input.consume('jump'); input.consume('dodge');
    if (input.consume('pickup') && Math.abs(vehicle.speed) < 6) return this.exitVehicle();
    // Araçtan ateş: yarı hasar, sadece ateşli silahla
    if (this.gun) {
      const g = GUNS[this.gun];
      if (input.consume('light') || input.consume('fire') || (g.auto && input.fireHeld())) this.tryFire(0.5);
    } else if (input.consume('light') || input.consume('fire')) {
      floatText(this.headPos(), 'Araçtan ateş için silah lazım', '#cfd3da', 15);
    }
    if (input.consume('heavy')) { hornUntil = gt + 3; SFX.horn(); if (net.client) net.send('veh', { a: 'horn' }, net.hostId); }
  }

  // ---------------------------------------------------------- Döngü

  set(s) { this.state = s; this.st = 0; }

  /// Güçlü hareketlerin bekleme süresi (oyun zamanıyla).
  ready(k) { return gt >= (this.cd[k] || 0); }
  useCd(k) { this.cd[k] = gt + COOLDOWNS[k]; }

  camDir(mv) {
    const f = new V3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
    const r = new V3().crossVectors(f, new V3(0, 1, 0));
    return f.multiplyScalar(mv.y).add(r.multiplyScalar(mv.x));
  }

  update(dt) {
    this.st += dt;
    const mv = input.move();
    this.mv = mv;
    const dir = this.camDir(mv), mag = Math.hypot(mv.x, mv.y);
    if (input.swap) {
      input.swap = false;
      if (this.state === 'move') this.setMode(this.mode === 'gun' ? 'melee' : 'gun');
    }
    this.handleItems();

    switch (this.state) {
      case 'move': this.uMove(dt, dir, mag); break;
      case 'drive': this.uDrive(dt); break;
      case 'attack': this.uAttack(dt); break;
      case 'charge': this.uCharge(dt, dir, mag); break;
      case 'dodge': this.uDodge(dt); break;
      case 'spin': this.uSpin(dt); break;
      case 'air': this.uAir(dt, dir, mag); break;
      case 'slam': this.uSlam(dt); break;
      case 'recover': this.motor(0, 0, dt); if (this.st > 0.28) this.set('move'); break;
      case 'rage': this.motor(0, 0, dt); if (this.st > 0.55) this.set('move'); break;
      case 'hurt': this.motor(0, 0, dt); if (this.st > 0.35) this.set('move'); break;
      case 'dead':
        this.motor(0, 0, dt);
        if (this.st > 3) {
          this.hp = this.maxHp; this.inv = false; $('#dead').style.display = 'none';
          if (vehicle && !vehicle.destroyed) { this.pos.copy(vehicle.pos).addScaledVector(vehicle.left, 2); moveCircle(this.pos, this.radius, 0, 0); }
          this.set('move');
        }
        break;
    }
    if (this.adr < 100) this.adr = Math.max(0, this.adr - dt * 1); // dolu bar sönmez
    if (this.dashCharges < this.dashMax) {
      this.dashRecharge += dt;
      if (this.dashRecharge >= 0.55) { this.dashCharges++; this.dashRecharge = 0; }
    }
  }

  uMove(dt, dir, mag) {
    if (mag > 0.15) { this.runTime += dt; this.face(dir.x, dir.z, dt); } else this.runTime = 0;
    if (!this.grounded) { this.set('air'); return; }
    const gunMode = this.mode === 'gun';
    const anim = mag > 0.15 ? (mag > 0.6 ? 'Run' : 'Walk') : 'Idle';
    this.play(gunMode ? anim + '_Gun' : anim, 0.12);
    const running = this.runTime > 0.35 && mag > 0.6;

    if (input.consume('dodge') && gt - this.lastDodge > 0.08 && this.startDodge(dir)) return;
    if (input.consume('special')) return this.trySpecial();
    if (input.consume('jump')) { this.yVel = 10; this.play('Jump', 0.05, 1.2, true); this.set('air'); return; }

    // RT / tetik: ateşli silah varsa ona geç ve ateş et
    if (!gunMode && this.gun && input.consume('fire')) { this.setMode('gun'); this.tryFire(); }

    if (gunMode) {
      const g = GUNS[this.gun];
      const pressed = input.consume('light') || input.consume('fire');
      if (pressed || (g.auto && input.fireHeld())) this.tryFire();
      if (input.consume('heavy')) { this.setMode('melee'); return this.startCharge(); }
      if (gt - this.lastShot < 0.35) this.yaw = this.aimYaw;
      this.motor(dir.x * 4.2 * mag, dir.z * 4.2 * mag, dt);
      return;
    }

    if (input.consume('light')) {
      if (gt - this.dodgeEnd < 0.25 && this.ready('dashStrike')) { this.useCd('dashStrike'); return this.startAttack(ATK.dashStrike, false); } // Hades: dash vuruşu
      const d = this.findDowned(2.2);
      if (d) { this.faceNow(d.pos.x, d.pos.z); return this.startAttack(ATK.finisher, false); }
      if (running) return this.startAttack(ATK.dashSlash, false);
      return this.startChain(0);
    }
    if (input.consume('heavy')) {
      if (running) return this.startAttack(ATK.dashStab, false);
      return this.startCharge();
    }
    this.motor(dir.x * 5.5 * mag, dir.z * 5.5 * mag, dt);
  }

  // ---------------------------------------------------------- Ateşli silah

  aimDir() {
    const pad = input.pad;
    if (pad) {
      const rx = pad.axes[2] || 0, ry = pad.axes[3] || 0;
      if (Math.hypot(rx, ry) > 0.35) return this.softAim(this.camDir({ x: rx, y: -ry }).normalize(), 0.25);
    }
    if (performance.now() / 1000 - input.mouseT < 3) {
      raycaster.setFromCamera(input.mouseNdc, camera);
      const hit = new V3();
      if (raycaster.ray.intersectPlane(aimPlane, hit)) {
        const d = new V3(hit.x - this.pos.x, 0, hit.z - this.pos.z);
        if (d.lengthSq() > 0.04) return this.softAim(d.normalize(), 0.2);
      }
    }
    const base = Math.hypot(this.mv.x, this.mv.y) > 0.2 ? this.camDir(this.mv).normalize() : this.forward();
    return this.softAim(base, 0.8);
  }

  /// Yöne en yakın zombiye hafifçe kilitlenir.
  softAim(dir, maxAng) {
    let best = null, bs = Infinity;
    for (const z of zombies) {
      if (z.dead) continue;
      const d = new V3(z.pos.x - this.pos.x, 0, z.pos.z - this.pos.z), dist = d.length();
      if (dist > 14 || dist < 0.3) continue;
      const ang = dir.angleTo(d);
      if (ang > maxAng) continue;
      const sc = ang * 6 + dist * 0.15;
      if (sc < bs) { bs = sc; best = d.normalize(); }
    }
    return best || dir;
  }

  tryFire(mul = 1) {
    const g = GUNS[this.gun];
    if (!g || gt < this.fireCd) return;
    if (this.ammo <= 0) {
      this.fireCd = gt + 0.3;
      SFX.empty();
      floatText(this.headPos(), 'MERMİ YOK', '#ffa23a', 18);
      return;
    }
    this.fireCd = gt + g.rate;
    this.ammo--;
    this.lastShot = gt;
    const aim = this.aimDir();
    this.aimYaw = this.yaw = angleTo(aim.x, aim.z);
    const off = this.inVehicle ? 1.4 : 0.7;
    const muzzle = new V3(this.pos.x + aim.x * off, this.pos.y + 1.0, this.pos.z + aim.z * off);
    let kill = false, any = false;
    for (let k = 0; k < g.pellets; k++) {
      const a = this.aimYaw + rand(-g.spread, g.spread);
      const d = new V3(Math.sin(a), 0, Math.cos(a));
      let end = rayWall(muzzle, d, g.range), pierced = 0;
      for (const h of rayZombies(muzzle, d, end)) {
        const info = { dmg: g.dmg * mul, dir: d.clone(), kb: g.kb * mul, launch: 0 };
        if (h.z.takeHit(info)) {
          any = true;
          if (h.z.dead) kill = true;
          FX.hit(new V3(muzzle.x + d.x * h.t, h.z.pos.y + 0.9, muzzle.z + d.z * h.t), d, h.z.dead);
          combo.add();
        }
        if (++pierced >= g.pierce) { end = h.t; break; }
      }
      addTracer(muzzle, muzzle.clone().addScaledVector(d, end));
    }
    FX.muzzle(muzzle, aim);
    SFX.shot(this.gun);
    cam.shake(g.shake + (kill ? 0.08 : 0));
    if (any && this.gun !== 'SMG') hitStop(kill ? 0.05 : 0.025);
    if (!this.inVehicle) this.push.addScaledVector(aim, -(g.kb * 0.4));
    if (this.ammo === 0) floatText(this.headPos(), TOUCH ? 'Mermi bitti' : 'Mermi bitti, Q ile yakın dövüşe geç', '#ffa23a', 16);
    hud();
  }

  // ---------------------------------------------------------- Yakın dövüş

  startChain(step) { this.step = step; this.startAttack(ATK.chain[this.seq[step]], true); }

  startAttack(a, chain) {
    this.cur_a = a; this.inChain = chain;
    this.cs = a.speed * this.W.spd; this.cl = this.len(a.anim);
    this.hitSet.clear(); this.waveDone = false;
    if (!a.fin) this.autoAim(3.5 * this.W.rng);
    this.play(a.anim, 0.05, this.cs, true);
    this.set('attack');
    SFX.swing();
  }

  get norm() { return this.st * this.cs / this.cl; }

  uAttack(dt) {
    const a = this.cur_a, n = this.norm;
    if (input.consume('dodge', 0.15) && gt - this.lastDodge > 0.08 && this.startDodge(this.camDir(this.mv))) return;
    if (input.consume('special', 0.15)) return this.trySpecial();
    const lungeT = Math.max(0.05, a.he * this.cl / this.cs);
    const f = this.forward(), sp = n < a.he ? a.lunge * LUNGE_SCALE / lungeT : 0;
    this.motor(f.x * sp, f.z * sp, dt);
    this.trailOn = n >= a.hs - 0.08 && n <= a.he + 0.05;
    if (n >= a.hs && n <= a.he) this.doHits(a, this.attackCenter(a), this.attackRadius(a));

    if (this.inChain && n >= a.co) {
      if (this.step + 1 < this.seq.length && input.consume('light')) return this.startChain(this.step + 1);
      // Herhangi bir hafif vuruştan sonra ağır = uppercut (son vuruş hariç)
      if (this.step < this.seq.length - 1 && input.consume('heavy')) {
        if (this.ready('uppercut')) { this.useCd('uppercut'); return this.startAttack(ATK.launcher, false); }
        return this.startAttack(ATK.heavy, false);
      }
    }
    if (n >= a.end) { this.trailOn = false; this.set('move'); }
  }

  startCharge() {
    this.autoAim(3.5 * this.W.rng);
    this.play('Stab', 0.05, 0.06, true);
    this.chargeFx = false;
    this.set('charge');
  }

  uCharge(dt, dir, mag) {
    if (input.consume('dodge') && this.startDodge(dir)) return;
    this.motor(0, 0, dt);
    if (mag > 0.2) this.face(dir.x, dir.z, dt, 8);
    if (!this.chargeFx && this.st >= 0.35 && this.ready('charged')) { this.chargeFx = true; cam.shake(0.08); SFX.burst(3000, 3, 0.2, 0.15, 'bandpass'); }
    if (this.chargeFx && (this.st % 0.1) < dt) { const [, tip] = this.bladeWorld(); if (tip) FX.glint(tip); }
    if (!input.heavyHeld() || this.st >= 0.9) {
      if (this.st >= 0.35 && this.ready('charged')) { this.useCd('charged'); this.startAttack(ATK.charged, false); }
      else this.startAttack(ATK.heavy, false);
    }
  }

  attackCenter(a) {
    if (a.aoe) return new V3(this.pos.x, this.pos.y + 0.8, this.pos.z);
    const f = this.forward(), d = a.range * this.W.rng * 0.6;
    return new V3(this.pos.x + f.x * d, this.pos.y + 0.9, this.pos.z + f.z * d);
  }
  attackRadius(a) { return a.aoe ? a.radius : a.radius * Math.max(1, this.W.rng * 0.9); }

  doHits(a, center, radius) {
    let any = false, kill = false;
    for (const z of zombies) {
      if (z.dead || this.hitSet.has(z)) continue;
      if (z.downed && !a.fin && !a.aoe) continue;
      const dx = z.pos.x - center.x, dz = z.pos.z - center.z, dy = z.pos.y + 0.7 - center.y;
      const rr = radius + z.radius;
      if (dx * dx + dz * dz > rr * rr || Math.abs(dy) > 1.6) continue;
      this.hitSet.add(z);
      const dir = new V3(z.pos.x - this.pos.x, 0, z.pos.z - this.pos.z);
      if (dir.lengthSq() < 1e-4) dir.copy(this.forward());
      dir.normalize();
      const crit = Math.random() < perks.crit;
      const info = { dmg: a.dmg * this.W.dmg * perks.dmg * (crit ? 2 : 1), dir, kb: a.kb * this.W.kb, launch: a.launch, ab: !!(a.ab || this.W.ab), fin: !!a.fin };
      if (!z.takeHit(info)) continue;
      if (crit) floatText(new V3(z.pos.x, z.pos.y + 1.8, z.pos.z), 'KRİTİK', '#ff7a3d', 16);
      if (z.dead && perks.leech) this.hp = Math.min(this.maxHp, this.hp + perks.leech);
      any = true;
      if (z.dead) kill = true;
      FX.hit(new V3(z.pos.x, z.pos.y + 0.8, z.pos.z), dir, z.dead || info.kb >= 6);
      combo.add();
      if (!a.noAdr) this.adr = Math.min(100, this.adr + (a.fin ? 10 : 2.5 + combo.count * 0.1) * perks.adrMul);
    }
    // Kırılabilir sandıklar
    for (const b of breakables) {
      if (b.broken || this.hitSet.has(b)) continue;
      const dx = b.x - center.x, dz = b.z - center.z, rr = radius + 0.7;
      if (dx * dx + dz * dz > rr * rr) continue;
      this.hitSet.add(b);
      any = true;
      if (net.client) { net.send('hitb', b.bi, net.hostId); FX.hit(new V3(b.x, 0.6, b.z), this.forward(), false); }
      else hitChest(b, this.forward());
    }
    if (any) {
      hitStop(a.stop * (kill ? 1.4 : 1));
      cam.shake(a.shake * (kill ? 1.3 : 1));
      SFX.hit(kill || a.kb >= 6 ? 1 : 0.6);
      if (a === ATK.launcher) {
        floatText(new V3(center.x, center.y + 1.4, center.z), 'UPPERCUT!', '#ffcf1a', 30);
        slowMo(0.4);
        if (this.uppercutHints < 3) {
          this.uppercutHints++;
          setTimeout(() => floatText(this.headPos(), TOUCH ? 'Havadayken Vur!' : 'Havadayken J / X ile vur!', '#ffffff', 17), 200);
        }
      }
      const last = this.inChain && this.step === this.seq.length - 1;
      if (this.weapon === 'Guitar' && !this.waveDone && (last || a === ATK.charged)) { this.waveDone = true; this.guitarWave(); }
      this.wearWeapon();
    }
  }

  guitarWave() {
    FX.shockwave(this.pos);
    cam.shake(0.35);
    SFX.slam();
    for (const z of zombies) {
      if (z.dead || this.hitSet.has(z)) continue;
      const dir = new V3(z.pos.x - this.pos.x, 0, z.pos.z - this.pos.z);
      if (dir.length() > 3.2) continue;
      this.hitSet.add(z);
      dir.normalize();
      if (z.takeHit({ dmg: 8, dir, kb: 8, launch: 0 })) combo.add();
    }
  }

  uAir(dt, dir, mag) {
    if (mag > 0.2) this.face(dir.x, dir.z, dt);
    if (this.yVel < 0) this.play(this.mode === 'gun' ? 'Jump_Idle' : 'Jump_Idle', 0.15);
    if (this.mode === 'melee' && (input.consume('light') || input.consume('heavy')) && this.ready('slam')) {
      this.useCd('slam');
      this.yVel = -26; this.cur_a = ATK.airSlam; this.hitSet.clear();
      this.play('Slash', 0.04, 1.3, true);
      this.trailOn = true;
      this.set('slam');
      return;
    }
    if (this.mode === 'gun' && (input.consume('light') || input.consume('fire') || (GUNS[this.gun].auto && input.fireHeld()))) this.tryFire();
    this.motor(dir.x * 5.5 * mag * 0.8, dir.z * 5.5 * mag * 0.8, dt);
    if (this.grounded) { this.play('Jump_Land', 0.05, 1.5, true); this.set('recover'); this.st = 0.18; }
  }

  uSlam(dt) {
    this.motor(0, 0, dt);
    if (this.grounded) {
      this.trailOn = false;
      this.inChain = false;
      this.doHits(ATK.airSlam, new V3(this.pos.x, 0.5, this.pos.z), ATK.airSlam.radius);
      FX.shockwave(this.pos);
      cam.shake(ATK.airSlam.shake);
      SFX.slam();
      this.set('recover');
    }
  }

  /// Hades tarzı dash: 2 şarj, hızlı, zombilerin içinden geçer, tamamen hasarsız.
  startDodge(dir) {
    if (this.dashCharges <= 0) return false;
    this.dashCharges--;
    this.dashRecharge = 0;
    this.lastDodge = gt;
    this.dodgeDir = dir.lengthSq() > 0.04 ? dir.clone().normalize() : this.forward();
    this.yaw = angleTo(this.dodgeDir.x, this.dodgeDir.z);
    this.inv = true; this.trailOn = false; this.wantStrike = false;
    this.play('Duck', 0.03, 2.2, true);
    FX.dust(this.pos, 8);
    SFX.burst(1500, 0.8, 0.12, 0.14, 'bandpass');
    this.set('dodge');
    return true;
  }

  uDodge(dt) {
    const D = 0.17, k = 1 - this.st / D, sp = (4.2 / D) * (0.6 + 0.8 * k);
    this.motor(this.dodgeDir.x * sp, this.dodgeDir.z * sp, dt);
    if (Math.random() < 0.8) FX.soft.emit(new V3(this.pos.x, this.pos.y + 0.9, this.pos.z), new V3(0, 1, 0), 2, { color: 0x7fe9ff, speed: [0.2, 0.8], spread: 1, life: 0.25, size: [0.35, 0.6], grav: 0, alpha: 0.5 });
    if (input.consume('light')) this.wantStrike = true;
    if (this.st >= D) {
      this.inv = false;
      this.dodgeEnd = gt;
      if (this.wantStrike) {
        if (this.ready('dashStrike')) { this.useCd('dashStrike'); return this.startAttack(ATK.dashStrike, false); }
        return this.startChain(0);
      }
      this.set('move');
    }
  }

  // ---------------------------------------------------------- Özel hareketler (adrenalin)

  trySpecial() {
    if (this.adr >= 100) return this.rage();
    if (this.adr < perks.spinCost) { floatText(this.headPos(), 'Adrenalin yetersiz', '#cfd3da', 15); SFX.empty(); return; }
    this.adr -= perks.spinCost;
    if (this.mode === 'gun') this.setMode('melee');
    this.inv = true; this.spinTick = 0;
    this.play('Slash', 0.03, 1.4, true);
    this.trailOn = true;
    FX.dust(this.pos, 16);
    SFX.burst(1200, 1, 0.35, 0.3, 'bandpass');
    floatText(this.headPos(), 'GİRDAP!', '#ffcf1a', 22);
    this.set('spin');
  }

  uSpin(dt) {
    this.yaw += (Math.PI * 4 / 0.5) * dt;
    const dir = this.camDir(this.mv);
    this.motor(dir.x * 2.5, dir.z * 2.5, dt);
    const ticks = [0.04, 0.2, 0.36];
    if (this.spinTick < 3 && this.st >= ticks[this.spinTick]) {
      const a = this.spinTick === 2 ? ATK.spinLast : ATK.spin;
      this.hitSet.clear();
      this.doHits(a, new V3(this.pos.x, this.pos.y + 0.8, this.pos.z), a.radius);
      FX.sparks.emit(new V3(this.pos.x, this.pos.y + 0.9, this.pos.z), new V3(0, 0.2, 0), 14, { color: this.W.color, speed: [6, 10], spread: 3, life: 0.2, size: [0.06, 0.12], grav: 0 });
      SFX.swing();
      this.spinTick++;
    }
    if (this.st >= 0.5) { this.inv = false; this.trailOn = false; this.set('move'); }
  }

  /// Bar doluyken: ekran çapında süper hareket.
  rage() {
    this.adr = 0;
    if (this.mode === 'gun') this.setMode('melee');
    this.invUntil = gt + 0.8;
    banner('ÖFKE!', '#ff5a5f');
    slowMo(0.6);
    FX.shockwave(this.pos);
    FX.sparks.emit(new V3(this.pos.x, 0.5, this.pos.z), new V3(0, 0.1, 0), 60, { color: 0xff7a3d, speed: [10, 18], spread: 3, life: 0.35, size: [0.08, 0.16], grav: 0 });
    this.hitSet.clear();
    this.doHits(ATK.rage, new V3(this.pos.x, 0.8, this.pos.z), ATK.rage.radius);
    cam.shake(0.85);
    SFX.slam();
    SFX.thump(55, 0.6, 1);
    this.play('Stab', 0.03, 1.2, true);
    this.set('rage');
  }

  takeHit(h) {
    if (this.inv || gt < this.invUntil || this.state === 'dead' || this.inVehicle) return false;
    this.hp -= h.dmg;
    this.flash();
    this.trailOn = false;
    this.push.copy(h.dir).multiplyScalar(h.kb);
    cam.shake(0.22);
    SFX.hurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.play('Death', 0.05);
      this.set('dead');
      banner('DÜŞTÜN…', 'var(--blood)');
      clearTimeout(bannerTimer);
      setTimeout(() => { if (this.state !== 'dead') $('#dead').style.display = 'none'; }, 3100);
    } else {
      this.play('HitReact', 0.03, 1.2, true);
      this.set('hurt');
    }
    return true;
  }

  autoAim(maxDist) {
    const want = this.mv && Math.hypot(this.mv.x, this.mv.y) > 0.2 ? this.camDir(this.mv).normalize() : this.forward();
    let best = null, bs = Infinity;
    for (const z of zombies) {
      if (z.dead || z.downed) continue;
      const d = new V3(z.pos.x - this.pos.x, 0, z.pos.z - this.pos.z), dist = d.length();
      if (dist > maxDist || dist < 0.01) continue;
      const ang = THREE.MathUtils.radToDeg(want.angleTo(d));
      if (ang > 80) continue;
      const s = dist + ang * 0.03;
      if (s < bs) { bs = s; best = z; }
    }
    if (best) this.faceNow(best.pos.x, best.pos.z);
    else if (want) this.yaw = angleTo(want.x, want.z);
  }

  findDowned(maxDist) {
    let best = null, bd = maxDist;
    for (const z of zombies) {
      if (!z.downed || z.dead) continue;
      const d = Math.hypot(z.pos.x - this.pos.x, z.pos.z - this.pos.z);
      if (d < bd) { bd = d; best = z; }
    }
    return best;
  }

  tickTrail() {
    const [b, t] = this.bladeWorld();
    this.trail.update(gt, b, t, !!this.trailOn && (this.state === 'attack' || this.state === 'slam' || this.state === 'spin'));
  }
}

// ============================================================ Saldırı uyarıları (telegraph) ve kusursuz kaçış

function teleMat(op) {
  return new THREE.MeshBasicMaterial({ color: 0xff2b2b, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}
/// Daire (swipe/slam) veya şerit (lunge) şeklinde kırmızı uyarı; dolgu zamanla büyür.
function makeTele(x, z, r, lunge) {
  const g = new THREE.Group();
  let fill;
  if (lunge) {
    const len = lunge.len + r;
    const geo = new THREE.PlaneGeometry(r * 2, len).rotateX(-Math.PI / 2).translate(0, 0, len / 2);
    g.add(new THREE.Mesh(geo, teleMat(0.18)));
    fill = new THREE.Mesh(geo, teleMat(0.5));
    g.rotation.y = lunge.yaw;
  } else {
    g.add(new THREE.Mesh(new THREE.RingGeometry(r * 0.9, r, 40).rotateX(-Math.PI / 2), teleMat(0.85)));
    fill = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), teleMat(0.35));
  }
  g.add(fill);
  g.position.set(x, 0.16, z);
  g.renderOrder = 3;
  scene.add(g);
  return { g, fill, lunge: !!lunge, r };
}
function setTele(t, k, x, z, yaw) {
  k = Math.max(0.001, Math.min(1, k));
  if (t.lunge) { t.fill.scale.z = k; if (yaw !== undefined) t.g.rotation.y = yaw; }
  else t.fill.scale.setScalar(k);
  if (x !== undefined) t.g.position.set(x, 0.16, z);
}
function removeTele(t) {
  if (!t) return;
  scene.remove(t.g);
  t.g.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } });
}

/// Zombi darbesi yerel oyuncuya isabet etti mi? (host'ta ve istemcide aynı kural)
function strikeLocal(x, z, r, dmg, kb, sx, sz) {
  if (!player || player.inVehicle || player.state === 'dead') return;
  const d = Math.hypot(player.pos.x - x, player.pos.z - z);
  if (d < r + player.radius && player.pos.y < 1.2) {
    if (player.state === 'dodge') perfectDodge();
    else {
      const dir = new V3(player.pos.x - sx, 0, player.pos.z - sz);
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
      player.takeHit({ dmg, dir: dir.normalize(), kb });
    }
  } else if (gt - player.lastDodge < 0.3 && d < r + 2) perfectDodge();
}

let lastPerfect = -9;
function perfectDodge() {
  if (gt - lastPerfect < 0.4) return;
  lastPerfect = gt;
  floatText(player.headPos(), 'KUSURSUZ!', '#7fe9ff', 28);
  slowMo(0.7);
  player.adr = Math.min(100, player.adr + 15);
  SFX.tone(880, 0.15, 0.12, 'triangle');
  SFX.tone(1320, 0.2, 0.1, 'triangle', 0.08);
}

// ------------------------------------------------------------ Zombi

class Zombie extends Actor {
  // ---- istemci kopyası: konum/durum host'tan gelir ----
  netApply(r) {
    this.np = this.np || new V3();
    this.np.set(r[3] / 100, r[4] / 100, r[5] / 100);
    this.nyaw = r[6] / 100;
    const st = ZSTATES[r[7]];
    this.nk = r[8] / 100;
    this.hp = r[9] / 100 * this.maxHp;
    this.aggro = st !== 'sleep';
    this.downed = st === 'downed';
    if (st !== this.state) this.netState(st);
  }
  netState(st) {
    removeTele(this.tele); this.tele = null;
    this.state = st;
    const T = this.T;
    if (st === 'windup') {
      this.play(T.atk, 0.08, Math.max(0.15, 0.45 * this.len(T.atk) / T.wind), true);
      if (T.style === 'lunge') this.tele = makeTele(this.pos.x, this.pos.z, T.aoe, { len: T.reach, yaw: this.yaw });
      else { const c = this.strikeCenter(); this.tele = makeTele(c.x, c.z, T.aoe); }
    } else if (st === 'lunge') this.play(T.atk, 0.05, 1.2);
    else if (st === 'stagger' || st === 'air') this.play('HitReact', 0.02, 1.1, true);
    else if (st === 'downed') this.play(this.has('Crawl') ? 'Crawl' : 'HitReact', 0.1, 0);
    else if (st === 'dead') {
      this.dead = true;
      this.play('Death', 0.05);
      if (this.bar) { this.bar.remove(); this.bar = null; }
      if (gt - (this.myHitT ?? -9) < 1.5) combo.kill();
    } else this.play('Idle', 0.25);
  }
  puppetUpdate(dt) {
    if (!this.np) return;
    const k = 1 - Math.exp(-12 * dt), px = this.pos.x, pz = this.pos.z;
    if (this.pos.distanceTo(this.np) > 6) this.pos.copy(this.np); else this.pos.lerp(this.np, k);
    this.yaw += wrap(this.nyaw - this.yaw) * k;
    if (this.state === 'chase') {
      const sp = Math.hypot(this.pos.x - px, this.pos.z - pz) / dt;
      this.play(sp > 0.4 ? this.T.move : 'Idle', 0.15, this.T.moveSpd);
    }
    if (this.tele) {
      if (this.T.style === 'lunge') setTele(this.tele, this.nk, this.pos.x, this.pos.z, this.yaw);
      else { const c = this.strikeCenter(); setTele(this.tele, this.nk, c.x, c.z); }
    }
  }
  tickVisual(dt, rdt) {
    super.tickVisual(dt, rdt);
    if (!this.bar) return;
    const v = new V3(this.pos.x, this.pos.y + 2.1 * this.root.scale.x, this.pos.z).project(camera);
    this.bar.style.transform = `translate(-50%,-50%) translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px)`;
    this.bar.lastChild.firstChild.style.width = `${Math.max(0, this.hp / this.maxHp) * 100}%`;
  }
  dispose() {
    if (this.bar) this.bar.remove();
    super.dispose();
  }
  constructor(type, x, z, tier = 0, aggro = true) {
    const B = ZTYPES[type];
    // Bossluk kademesine göre büyür: iri 1.3x, boss 1.65x
    const sc = [1, 1.3, 1.65][tier];
    super(type, B.r * sc);
    const T = { ...B,
      hp: B.hp * [1, 2.2, 5][tier], dmg: B.dmg * [1, 1.3, 1.7][tier], kb: B.kb * [1, 1.2, 1.5][tier],
      speed: B.speed * [1, 0.92, 0.85][tier], aoe: B.aoe * sc, reach: B.reach * sc, range: B.range * sc,
      armor: B.armor || tier === 2, wind: B.wind * [1, 1.1, 1.2][tier] };
    this.T = T; this.type = type; this.tier = tier; this.hp = this.maxHp = T.hp; this.aggro = aggro;
    if (!net.client) { this.nid = ++net.zid; net.zById.set(this.nid, this); }
    this.root.scale.setScalar(sc);
    if (tier > 0) {
      this.bar = document.createElement('div');
      this.bar.className = 'zbar' + (tier === 2 ? ' boss' : '');
      this.bar.innerHTML = `<span>${tier === 2 ? 'BOSS' : 'İRİ'}</span><i><b></b></i>`;
      $('#floats').append(this.bar);
    }
    this.state = 'chase'; this.st = 0; this.stunFor = 0;
    this.lastAtk = gt - T.cd + rand(0, 0.6);
    this.dead = false; this.downed = false; this.removed = false;
    this.bowled = new Set();
    this.vPref = Math.random() < 0.25; // bazı zombiler araca saldırmayı tercih eder
    this.pos.set(x, 0, z);
    this.play(T.move, 0.01, T.moveSpd);
  }
  set(s) { this.state = s; this.st = 0; }

  update(dt) {
    if (this.puppet) return this.puppetUpdate(dt);
    this.st += dt;
    switch (this.state) {
      case 'chase': this.uChase(dt); break;
      case 'windup': this.uWindup(dt); break;
      case 'lunge': this.uLunge(dt); break;
      case 'zrec': this.motor(0, 0, dt); if (this.st > 0.45) this.set('chase'); break;
      case 'stagger': this.motor(0, 0, dt); if (this.st >= this.stunFor) this.set('chase'); break;
      case 'air': this.uAir(dt); break;
      case 'downed':
        this.motor(0, 0, dt);
        if (this.st >= 1.3) { this.downed = false; this.play('Idle', 0.25); this.set('getup'); }
        break;
      case 'getup': this.motor(0, 0, dt); if (this.st >= 0.4) this.set('chase'); break;
      case 'dead': this.uDead(dt); break;
    }
  }

  pickTarget() {
    const v = vehicle, vOk = v && !v.destroyed;
    const ps = alivePlayers();
    if (vOk && !ps.length) return 'v'; // herkes araçta ya da ölü
    if (vOk && (this.type === 'Zombie_Chubby' || this.vPref || gt < hornUntil) && v.surfaceDist(this.pos.x, this.pos.z) < 12) return 'v';
    if (!ps.length) return null;
    let best = null, bd = Infinity;
    for (const p of ps) { const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (d < bd) { bd = d; best = p; } }
    this.tp = best;
    return 'p';
  }

  /// Hedef ve hedefe olan mesafe (araç ise gövde yüzeyine).
  targetInfo(t) {
    if (t === 'v') {
      const c = vehicle.nearestCircle(this.pos.x, this.pos.z);
      return { x: c.x, z: c.z, dist: vehicle.surfaceDist(this.pos.x, this.pos.z) + 0.3 };
    }
    const p = this.tp || player;
    return { x: p.pos.x, z: p.pos.z, dist: Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) };
  }

  uChase(dt) {
    // Bekçiler oyuncu ya da araç yaklaşana kadar bekler
    if (!this.aggro) {
      const dp = Math.min(Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z), ...[...net.remotes.values()].map(r => Math.hypot(r.pos.x - this.pos.x, r.pos.z - this.pos.z)));
      if (dp < 13 || (vehicle && vehicle.surfaceDist(this.pos.x, this.pos.z) < 10)) { this.aggro = true; if (this.tier) floatText(new V3(this.pos.x, 2.6 * this.root.scale.x, this.pos.z), '!', '#ff5a5f', 30); }
      else { this.play('Idle', 0.3); return; }
    }
    const t = this.pickTarget();
    if (!t) { this.play('Idle', 0.3); this.motor(0, 0, dt); return; }
    const ti = this.targetInfo(t);
    const dx = ti.x - this.pos.x, dz = ti.z - this.pos.z, dd = Math.hypot(dx, dz) || 1;
    this.face(dx, dz, dt, 6);
    const sep = this.separation();
    if (ti.dist > this.T.range) {
      this.play(this.T.move, 0.15, this.T.moveSpd);
      this.motor(dx / dd * this.T.speed + sep.x * 1.5, dz / dd * this.T.speed + sep.z * 1.5, dt);
    } else {
      this.motor(sep.x, sep.z, dt);
      if (gt - this.lastAtk > this.T.cd) this.beginAttack(t);
      else this.play('Idle', 0.2);
    }
  }

  strikeCenter() {
    const f = this.forward();
    return { x: this.pos.x + f.x * this.T.reach, z: this.pos.z + f.z * this.T.reach };
  }

  beginAttack(t) {
    this.tgt = t;
    this.set('windup');
    const T = this.T, hitAt = 0.45 * this.len(T.atk);
    // Animasyonu, vuruş karesi uyarının bitişine denk gelecek şekilde yavaşlat
    this.play(T.atk, 0.08, Math.max(0.15, hitAt / T.wind), true);
    if (T.style === 'lunge') this.tele = makeTele(this.pos.x, this.pos.z, T.aoe, { len: T.reach, yaw: this.yaw });
    else { const c = this.strikeCenter(); this.tele = makeTele(c.x, c.z, T.aoe); }
  }

  uWindup(dt) {
    this.motor(0, 0, dt);
    const T = this.T, k = this.st / T.wind;
    // İlk %55'te hedefi takip eder, sonra kilitlenir: kaçmak mümkün
    if (k < 0.55) {
      const ti = this.targetInfo(this.tgt === 'v' && vehicle && !vehicle.destroyed ? 'v' : 'p');
      this.face(ti.x - this.pos.x, ti.z - this.pos.z, dt, 5);
    }
    if (T.style === 'lunge') setTele(this.tele, k, this.pos.x, this.pos.z, this.yaw);
    else { const c = this.strikeCenter(); setTele(this.tele, k, c.x, c.z); }
    if (this.st >= T.wind) this.strike();
  }

  strike() {
    const T = this.T;
    removeTele(this.tele); this.tele = null;
    this.lastAtk = gt;
    if (T.style === 'lunge') {
      const f = this.forward();
      this.push.set(f.x * T.reach / 0.22, 0, f.z * T.reach / 0.22);
      this.lungeHit = false;
      this.set('lunge');
      return;
    }
    const c = this.strikeCenter();
    if (T.style === 'slam') {
      FX.dust(new V3(c.x, 0, c.z), Math.round(T.aoe * 10));
      cam.shake(0.06 + T.aoe * 0.04);
      SFX.thump(90, 0.2, 0.5);
    }
    this.hitArea(c.x, c.z, T.aoe);
    this.set('zrec');
  }

  /// Alan içindeki oyuncuya/araca vur. Kaçışla atlatıldıysa KUSURSUZ.
  hitArea(x, z, r) {
    const T = this.T;
    strikeLocal(x, z, r, T.dmg, T.kb, this.pos.x, this.pos.z);
    if (net.isHost && net.remotes.size) net.bcast('strike', { x: r2(x), z: r2(z), r: r2(r), dmg: T.dmg, kb: T.kb, sx: r2(this.pos.x), sz: r2(this.pos.z) });
    if (vehicle && !vehicle.destroyed && vehicle.surfaceDist(x, z) < r) {
      vehicle.damage(T.dmg * 0.7);
      FX.sparks.emit(new V3(x, 1, z), new V3(0, 1, 0), 6, { color: 0xffd27a, speed: [2, 5], spread: 1, life: 0.2, size: [0.05, 0.1], grav: 0.6 });
      SFX.burst(900, 1, 0.1, 0.25);
    }
  }

  uLunge(dt) {
    this.motor(0, 0, dt, 0);
    if (!this.lungeHit) {
      const hitP = alivePlayers().some(p => Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < this.T.aoe + 0.35);
      const hitV = vehicle && !vehicle.destroyed && vehicle.surfaceDist(this.pos.x, this.pos.z) < this.T.aoe;
      if (hitP || hitV) { this.lungeHit = true; this.hitArea(this.pos.x, this.pos.z, this.T.aoe); }
    }
    if (this.st > 0.22) {
      if (!this.lungeHit && gt - player.lastDodge < 0.35 && Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) < 2.5) perfectDodge();
      this.push.multiplyScalar(0.2);
      this.set('zrec');
    }
  }

  takeHit(h) {
    if (this.dead) return false;
    if (this.puppet) {
      // İstemci: vuruşu host'a bildir, görsel geri bildirimi hemen ver
      net.send('hit', { n: this.nid, d: r2(h.dmg), x: r2(h.dir.x), z: r2(h.dir.z), k: r2(h.kb), l: h.launch || 0, a: h.ab ? 1 : 0, f: h.fin ? 1 : 0 }, net.hostId);
      this.myHitT = gt;
      this.flash();
      return true;
    }
    this.aggro = true;
    this.hp -= h.dmg;
    this.flash();
    if (net.isHost) {
      const big = this.hp <= 0 || h.kb >= 6;
      if (h.src && h.src !== net.selfId) { FX.hit(new V3(this.pos.x, this.pos.y + 0.8, this.pos.z), h.dir, big); SFX.hit(0.5); }
      net.bcast('fx', [r2(this.pos.x), r2(this.pos.y + 0.8), r2(this.pos.z), r2(h.dir.x), r2(h.dir.z), big ? 1 : 0, h.src || net.selfId]);
    }
    if (this.hp <= 0) { this.die(h); return true; }
    if (this.T.armor && !h.ab && !(h.launch > 0)) { this.push.addScaledVector(h.dir, h.kb * 0.15); return true; }
    // Vurulan zombinin saldırısı bozulur (Hades gibi: araya girerek iptal)
    if (this.tele) { removeTele(this.tele); this.tele = null; this.lastAtk = gt; }
    this.push.copy(h.dir).multiplyScalar(h.kb);
    if (!h.bowl) this.bowled.clear();
    this.downed = false;
    if (h.launch > 0 || this.state === 'air') {
      if (h.launch > 0) this.juggled = true;
      this.yVel = Math.max(this.yVel, h.launch > 0 ? h.launch : 3.5);
      this.play('HitReact', 0.02, 1, true);
      this.set('air');
    } else if (h.kb >= 6 && !this.T.armor) {
      this.yVel = 4;
      this.play('HitReact', 0.02, 1, true);
      this.set('air');
    } else {
      this.stunFor = this.T.armor ? 1.1 : 0.35;
      this.play('HitReact', 0.02, 1.2, true);
      this.set('stagger');
    }
    return true;
  }

  die(h) {
    removeTele(this.tele); this.tele = null;
    this.dead = true; this.downed = false;
    this.push.copy(h.dir).multiplyScalar(Math.max(h.kb, 2) * 1.3);
    this.yVel = h.kb >= 6 || h.fin ? 6 : 2.5;
    this.bowled.clear();
    this.play('Death', 0.05);
    this.set('dead');
    combo.kill();
    rollDrop(this);
    dropScrap(this.pos, ({ Zombie_Ribcage: 1, Zombie_Basic: 1 + (Math.random() < 0.5 ? 1 : 0), Zombie_Chubby: 4, Zombie_Arm: 15 }[this.type] || 1) * [1, 2, 5][this.tier]);
    if (this.bar) { this.bar.remove(); this.bar = null; }
  }

  uAir(dt) {
    // Juggle edilen zombi daha yavaş düşer: havada vurmak için zaman kalır
    const hitWall = this.motor(0, 0, dt, 0, this.juggled ? -16 : -32);
    this.bowling();
    this.wallSplat(hitWall);
    if (this.dead) return;
    if (this.grounded) {
      this.push.multiplyScalar(0.3);
      this.juggled = false;
      FX.dust(this.pos, 14);
      if (this.has('Crawl')) { this.play('Crawl', 0.1, 0); this.downed = true; this.set('downed'); }
      else { this.stunFor = 0.35; this.set('stagger'); }
    }
  }

  uDead(dt) {
    if (!this.settled) {
      const hitWall = this.motor(0, 0, dt, this.pos.y > 0 ? 0 : 18);
      this.bowling();
      this.wallSplat(hitWall);
      if (this.grounded && this.st > 0.15) { this.settled = true; FX.dust(this.pos, 10); }
    }
    if (this.st > 2.2) this.pos.y -= 0.6 * dt;
    if (this.st > 4) this.removed = true;
  }

  bowling() {
    const sp = Math.hypot(this.push.x, this.push.z);
    if (sp < 5) return;
    const dir = new V3(this.push.x / sp, 0, this.push.z / sp);
    for (const z of zombies) {
      if (z === this || z.dead || this.bowled.has(z) || z.bowled.has(this) || gt < (z.bowlSafe || 0)) continue;
      if (Math.hypot(z.pos.x - this.pos.x, z.pos.z - this.pos.z) > this.radius + z.radius + 0.3) continue;
      this.bowled.add(z);
      z.bowled.add(this);
      z.bowlSafe = gt + 0.5;
      if (z.takeHit({ dmg: 6, dir, kb: 6, launch: 0, bowl: true })) {
        FX.hit(new V3(z.pos.x, 0.9, z.pos.z), dir, false);
        combo.add();
        cam.shake(0.1);
        SFX.hit(0.5);
      }
      this.push.multiplyScalar(0.75);
    }
  }

  wallSplat(hit) {
    if (!hit) return;
    const sp = Math.hypot(this.push.x, this.push.z);
    if (sp < 6) return;
    FX.dust(this.pos, 18);
    cam.shake(0.15);
    SFX.hit(0.8);
    const dir = new V3(-this.push.x / sp, 0, -this.push.z / sp);
    this.push.multiplyScalar(-0.25);
    if (!this.dead) {
      this.hp -= 5;
      this.flash();
      if (this.hp <= 0) this.die({ dir, kb: 2, fin: false });
    }
  }

  separation() {
    const s = new V3();
    for (const z of zombies) {
      if (z === this || z.dead) continue;
      const dx = this.pos.x - z.pos.x, dz = this.pos.z - z.pos.z, m = Math.hypot(dx, dz), want = this.radius + z.radius + 0.1;
      if (m < want && m > 1e-3) { s.x += dx / m * (want - m) * 2; s.z += dz / m * (want - m) * 2; }
    }
    return s;
  }
}

// ============================================================ Araç (Faz 2)

const CRUISE = 1.6;      // sürücüsüz ilerleme hızı (m/s) — yürüme hızı
const MAX_SPEED = 11;
const SIEGE_TIME = 8;    // bu kadar saniye durursa kuşatma başlar

/// Araçla çakışan ilk engeli döndürür.
function circleHit(x, z, r) {
  for (const c of colliders) {
    const cx = clamp(x, c.minX, c.maxX), cz = clamp(z, c.minZ, c.maxZ);
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return c;
  }
  return null;
}

class Vehicle {
  constructor(x, z) {
    this.root = new THREE.Group(); // model değişse de konum/yön bu grupta kalır
    scene.add(this.root);
    this.setModel('Vehicle_Pickup');
    this.pos = this.root.position;
    this.pos.set(x, 0, z);
    this.yaw = 0; this.speed = 0; this.steerVis = 0; this.spin = 0;
    this.maxHp = 300; this.hp = 300; this.flashT = 0; this.destroyed = false;
    this.driver = false; this.drv = null; this.armored = false; this.stillT = 0; this.blockedT = 0; this.siegeAnnounced = false; this.blockAnnounced = false;
    this.offsets = [-1.7, 0, 1.75];
    this.r = 1.2;
  }
  /// Bulunduğu yerden çıkışa kavşak rotası; ilk kavşak arkadaysa atla.
  /// Oyuncuya giden kavşak rotası + son nokta olarak oyuncunun kendisi.
  planRoute() {
    const tp = this.followTarget() || player;
    const ids = routeNodes(nearestNode(this.pos.x, this.pos.z), nearestNode(tp.pos.x, tp.pos.z));
    this.route = ids.map(nodePos);
    this.route.push({ x: tp.pos.x, z: tp.pos.z });
    this.wi = 0;
    if (this.route.length > 1) {
      const a = this.route[0], b = this.route[1];
      if (Math.hypot(b.x - this.pos.x, b.z - this.pos.z) < Math.hypot(b.x - a.x, b.z - a.z)) this.wi = 1;
    }
    this.routeT = 1;
  }
  /// Çıkışa kalan yol (m) — sadece çıkış bulunduktan sonra gösterilir.
  remaining() {
    const ids = routeNodes(nearestNode(this.pos.x, this.pos.z));
    let sum = 0, p = this.pos;
    for (const id of ids) { const q = nodePos(id); sum += Math.hypot(q.x - p.x, q.z - p.z); p = q; }
    return sum;
  }
  setModel(name) {
    if (this.model) { this.root.remove(this.model); for (const m of this.mats) m.dispose(); FX.shockwave(this.pos); SFX.breakIt(); }
    this.model = SkeletonUtils.clone(G[name].scene);
    this.mats = [];
    this.model.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.material = m.material.clone();
      this.mats.push(m.material);
    });
    this.wheels = ['FrontWheel_L', 'FrontWheel_R', 'BackWheels'].map(n => this.model.getObjectByName(n)).filter(Boolean);
    for (const w of this.wheels) w.rotation.order = 'YXZ';
    this.root.add(this.model);
  }
  get fwd() { return new V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get left() { return new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
  circles() {
    const f = this.fwd;
    return this.offsets.map(o => ({ x: this.pos.x + f.x * o, z: this.pos.z + f.z * o, r: this.r }));
  }
  /// Bir noktadan gövdeye olan mesafe (gövde yüzeyi = 0).
  surfaceDist(x, z) {
    let best = Infinity;
    for (const c of this.circles()) best = Math.min(best, Math.hypot(x - c.x, z - c.z) - c.r);
    return best;
  }
  nearestCircle(x, z) {
    let best = null, bd = Infinity;
    for (const c of this.circles()) { const d = Math.hypot(x - c.x, z - c.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  get sieged() { const tp = this.followTarget(); return this.stillT > SIEGE_TIME && (!tp || Math.hypot(tp.pos.x - this.pos.x, tp.pos.z - this.pos.z) > 18); }
  /// Takip edilecek oyuncu: en yakın yürüyen oyuncu.
  followTarget() {
    let best = null, bd = Infinity;
    for (const p of alivePlayers()) { const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  pushOut(p) {
    if (p.inVehicle) return;
    for (const c of this.circles()) {
      const dx = p.pos.x - c.x, dz = p.pos.z - c.z, d = Math.hypot(dx, dz), min = c.r + p.radius;
      if (d < min && d > 1e-3) moveCircle(p.pos, p.radius, dx / d * (min - d), dz / d * (min - d));
    }
  }
  // ---- istemci kopyası ----
  netApply(v) {
    const [x, z, yaw, sp, hp, mhp, arm, drv, steer, dest] = v;
    this.np = { x, z, yaw };
    this.speed = sp; this.hp = hp; this.maxHp = mhp; this.steerVis = steer; this.destroyed = !!dest;
    if (arm && !this.armored) { this.armored = true; this.setModel('Vehicle_Pickup_Armored'); }
    const mine = drv === net.selfId;
    // Başkası sürüyorsa (ya da host reddettiyse) yerel oyuncuyu araçtan indir
    if (!mine && player.inVehicle && performance.now() - (this.claimT || 0) > 1500) player.exitVehicle();
    if (mine || !player.inVehicle) { this.driver = !!drv; this.drv = mine ? 'me' : (drv || null); }
  }
  puppet(dt) {
    if (this.np) {
      const k = 1 - Math.exp(-10 * dt);
      if (Math.hypot(this.np.x - this.pos.x, this.np.z - this.pos.z) > 8) { this.pos.x = this.np.x; this.pos.z = this.np.z; }
      else { this.pos.x += (this.np.x - this.pos.x) * k; this.pos.z += (this.np.z - this.pos.z) * k; }
      this.yaw += wrap(this.np.yaw - this.yaw) * k;
    }
    this.pushOut(player);
  }

  update(dt) {
    if (this.destroyed) return;
    if (this.driver) {
      const mv = this.drv === 'me' ? input.move() : (net.remotes.get(this.drv)?.mv || { x: 0, y: 0 });
      const thr = mv.y, steer = mv.x;
      if (thr > 0.1) this.speed = Math.min(MAX_SPEED, this.speed + 7 * thr * dt);
      else if (thr < -0.1) this.speed = this.speed > 0.2 ? Math.max(0, this.speed - 16 * dt) : Math.max(-4, this.speed - 5 * dt);
      else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 2.5 * dt);
      const grip = clamp(Math.abs(this.speed) / 4, 0, 1) * Math.sign(this.speed || 1);
      this.yaw -= steer * 1.7 * grip * dt;
      this.steerVis += (-steer * 0.45 - this.steerVis) * Math.min(1, dt * 10);
    } else {
      // Sürücü yoksa çıkışı bilmez: sokak ağı üzerinden oyuncuyu takip eder
      this.routeT -= dt;
      if (!this.route || this.routeT <= 0) this.planRoute();
      let wp = this.route[this.wi];
      if (wp && Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < 2.5 && this.wi < this.route.length - 1) wp = this.route[++this.wi];
      const tp = this.followTarget();
      const dp = tp ? Math.hypot(tp.pos.x - this.pos.x, tp.pos.z - this.pos.z) : 0;
      const want = wp ? Math.atan2(wp.x - this.pos.x, wp.z - this.pos.z) : this.yaw;
      const d = wrap(want - this.yaw);
      // Arcade: yavaşken yerinde dönebilir (dar sokakta U dönüşü sıkışmasın)
      const turnRate = Math.max(1.1, 0.9 * clamp(Math.abs(this.speed) / 1.2, 0.3, 1.5));
      let target = !tp || dp < 7 ? 0 : dp > 16 ? 4.5 : 2.2;
      if (target > 0) this.yaw += clamp(d, -turnRate * dt, turnRate * dt);
      if (Math.abs(d) > 1.2) target = Math.min(target, 0.3);      // önce yönünü çevir
      else if (Math.abs(d) > 0.6) target = Math.min(target, 1.2); // keskin dönüşte yavaşla
      if (this.reverseT > 0) { this.reverseT -= dt; target = -1.5; }
      this.speed += clamp(target - this.speed, -6 * dt, 2.5 * dt);
      this.steerVis += (clamp(d * 2, -0.4, 0.4) - this.steerVis) * Math.min(1, dt * 5);
    }

    // Hareket + engel çarpışması: engelin içinden dışarı itilir ve yüzey boyunca kayar
    // (eski sürüm geri alıp durduruyordu; araç zaten içindeyse sonsuza kadar takılıyordu).
    const f = this.fwd;
    const preSpeed = this.speed, dirSign = Math.sign(this.speed || 1);
    this.pos.addScaledVector(f, this.speed * dt);
    let touched = false, hard = false;
    for (let it = 0; it < 3; it++) {
      let any = false;
      for (const c of this.circles()) {
        const col = circleHit(c.x, c.z, c.r);
        if (!col) continue;
        if (col.b && !col.b.broken && Math.abs(this.speed) > perks.ramBreak) {
          col.b.hp = 1;
          hitChest(col.b, f);
          this.damage(perks.ramHit);
          this.speed *= 0.45;
          cam.shake(0.3);
          continue;
        }
        any = true;
        const px = clamp(c.x, col.minX, col.maxX), pz = clamp(c.z, col.minZ, col.maxZ);
        let nx = c.x - px, nz = c.z - pz, d = Math.hypot(nx, nz);
        if (d < 1e-4) { nx = -f.x * dirSign; nz = -f.z * dirSign; d = 0; } else { nx /= d; nz /= d; }
        const pen = c.r - d + 0.01;
        this.pos.x += nx * pen;
        this.pos.z += nz * pen;
        if ((f.x * nx + f.z * nz) * dirSign < -0.6) hard = true; // kafa kafaya
      }
      if (!any) break;
      touched = true;
    }
    this.pos.x = clamp(this.pos.x, -WORLD.x + 1.25, WORLD.x - 1.25);
    this.pos.z = clamp(this.pos.z, -WORLD.z + 1.25, WORLD.z - 1.25);
    if (touched) {
      if (hard) {
        if (Math.abs(preSpeed) > 4) { this.damage(Math.abs(preSpeed) * 2); cam.shake(0.25); SFX.hit(1); FX.dust(this.pos.clone().addScaledVector(f, 2.6 * dirSign), 20); }
        this.speed = 0;
      } else this.speed *= Math.pow(0.4, dt); // sürtünerek kay
    }
    const blocked = touched && hard;
    if (blocked && !this.driver && !(this.reverseT > 0)) { this.stuckT = (this.stuckT || 0) + dt; if (this.stuckT > 0.6) { this.reverseT = 0.7; this.stuckT = 0; } }
    else if (!blocked) this.stuckT = 0;

    // Zombileri ez / it
    const sp = Math.abs(this.speed);
    for (const z of zombies) {
      if (z.dead) continue;
      for (const c of this.circles()) {
        const dx = z.pos.x - c.x, dz = z.pos.z - c.z, d = Math.hypot(dx, dz), min = c.r + z.radius;
        if (d >= min || z.pos.y > 1.2) continue;
        const nx = d > 1e-3 ? dx / d : this.left.x, nz = d > 1e-3 ? dz / d : this.left.z;
        if (sp > 3 && gt > (z.rammedUntil || 0)) {
          z.rammedUntil = gt + 0.5;
          const dir = new V3(nx + f.x * Math.sign(this.speed), 0, nz + f.z * Math.sign(this.speed)).normalize();
          if (z.takeHit({ dmg: sp * 3.2 * perks.ram, dir, kb: sp * 1.1, launch: sp > 6 ? 5 : 0 })) {
            FX.hit(new V3(z.pos.x, 0.9, z.pos.z), dir, z.dead);
            combo.add();
            SFX.hit(Math.min(1, sp / 8));
            cam.shake(0.08 + sp * 0.01);
            if (z.dead) hitStop(0.03);
          }
        }
        moveCircle(z.pos, z.radius, nx * (min - d), nz * (min - d));
      }
    }
    // Yerdeki oyuncuyu da it
    this.pushOut(player);

    // Durma / kuşatma / yol kapalı
    this.stillT = Math.abs(this.speed) < 0.5 ? this.stillT + dt : 0;
    if (this.sieged && !this.siegeAnnounced) { this.siegeAnnounced = true; banner('KUŞATMA!', 'var(--blood)'); }
    if (!this.sieged) this.siegeAnnounced = false;
    this.blockedT = blocked && !this.driver ? this.blockedT + dt : Math.max(0, this.blockedT - dt * 0.3);
    if (this.blockedT > 0.8 && !this.blockAnnounced) {
      this.blockAnnounced = true;
      floatText(new V3(this.pos.x, 2.6, this.pos.z), 'Yol kapalı! Barikatı kır', '#ffcf1a', 20);
    }
    if (this.blockedT === 0) this.blockAnnounced = false;

    // Hasarlıyken duman
    if (this.hp < this.maxHp * 0.4 && Math.random() < dt * (this.hp < this.maxHp * 0.2 ? 14 : 6)) {
      const hood = this.pos.clone().addScaledVector(f, 1.9);
      FX.soft.emit(new V3(hood.x, 1.6, hood.z), new V3(0, 1, 0), 2, { color: 0x3a3a3a, speed: [0.8, 1.8], spread: 0.5, life: 1.4, size: [0.6, 1.1], grav: -0.15, alpha: 0.6 });
    }
  }

  tickVisual(dt, rdt) {
    this.root.rotation.y = this.yaw;
    this.spin += this.speed * dt / 0.43;
    for (const w of this.wheels) {
      w.rotation.x = this.spin;
      if (w.name.startsWith('Front')) w.rotation.y = this.steerVis;
    }
    if (this.flashT > 0) {
      this.flashT -= rdt;
      const on = this.flashT > 0;
      for (const m of this.mats) if (m.emissive) m.emissive.setRGB(on ? 0.9 : 0, on ? 0.25 : 0, on ? 0.2 : 0);
    }
  }

  damage(n) {
    if (this.destroyed) return;
    this.hp -= n * (1 - perks.vArmor);
    this.flashT = 0.08;
    if (this.hp <= 0) {
      this.hp = 0;
      this.destroyed = true;
      this.speed = 0;
      FX.shockwave(this.pos);
      for (let i = 0; i < 4; i++) FX.hit(new V3(this.pos.x + rand(-1, 1), 1.2, this.pos.z + rand(-2, 2)), new V3(0, 1, 0), true);
      cam.shake(0.8);
      SFX.slam();
      if (player.inVehicle) player.exitVehicle();
      endGame(false);
    }
  }
}

// Tekerlekler kendi merkezleri etrafında dönsün diye pivotları ortalanır (paylaşılan geometri, bir kez).
function prepWheels() {
  for (const vn of ['Vehicle_Pickup', 'Vehicle_Pickup_Armored']) {
  const src = G[vn] && G[vn].scene;
  if (!src) continue;
  for (const n of ['FrontWheel_L', 'FrontWheel_R', 'BackWheels']) {
    const w = src.getObjectByName(n);
    if (!w || !w.isMesh) continue;
    w.geometry.computeBoundingBox();
    const c = w.geometry.boundingBox.getCenter(new V3());
    w.geometry.translate(-c.x, -c.y, -c.z);
    w.position.add(c);
  }
  }
}

let gameOver = false;
function endGame(won) {
  if (gameOver) return;
  gameOver = true;
  if (net.isHost) net.bcast('end', won);
  const el = $('#end');
  el.querySelector('h2').textContent = won ? "Northdale'den çıktın!" : 'Araç yok oldu';
  el.querySelector('h2').style.color = won ? 'var(--hazard)' : 'var(--blood)';
  el.querySelector('p').textContent = `Öldürme ${combo.kills} · En iyi kombo x${combo.best} · Hurda ${scrapTotal} · Yükseltme ${Object.values(owned).reduce((a, b) => a + b, 0)} · Süre ${Math.floor(gt / 60)}:${String(Math.floor(gt % 60)).padStart(2, '0')}`;
  setTimeout(() => { el.hidden = false; $('#again').focus({ preventScroll: true }); }, won ? 600 : 1400);
}

// ------------------------------------------------------------ Spawner

const spawner = {
  t: 0, nextElite: 25,
  update(dt) {
    this.t += dt;
    if (gameOver) return;
    const alive = zombies.reduce((n, z) => n + (z.dead || !z.aggro ? 0 : 1), 0);
    const siege = vehicle && vehicle.sieged;
    const max = Math.round((8 + Math.min(6, Math.floor(combo.kills / 12)) + (siege ? 5 : 0)) * (1 + 0.5 * (net.count - 1)));
    if (this.t >= (siege ? 0.8 : 1.3) && alive < max) { this.t = 0; this.spawn(this.pick(), this.tier()); }
    if (combo.kills >= this.nextElite) {
      this.nextElite += 25;
      this.spawn(['Zombie_Basic', 'Zombie_Chubby', 'Zombie_Arm'][Math.floor(Math.random() * 3)], 2);
      banner('BOSS GELİYOR!', 'var(--blood)');
    }
  },
  pick() {
    const w = [['Zombie_Ribcage', 1], ['Zombie_Basic', 1.2], ['Zombie_Chubby', combo.kills >= 8 ? 0.35 : 0]];
    let r = Math.random() * w.reduce((a, b) => a + b[1], 0);
    for (const [n, v] of w) { r -= v; if (r <= 0) return n; }
    return 'Zombie_Basic';
  },
  /// 0 = normal, 1 = iri, 2 = boss
  tier() {
    const r = Math.random();
    if (r < 0.025 && combo.kills > 12) return 2;
    return r < 0.13 ? 1 : 0;
  },
  /// Yol karolarından birinde, ekran dışında doğar.
  spawn(type, tier = 0, at = null, aggro = true) {
    if (!G[type]) return null;
    // Rastgele bir oyuncunun çevresinde doğar
    const pl = [player, ...[...net.remotes.values()].filter(r => r.has)];
    const who = pl[Math.floor(Math.random() * pl.length)];
    const ctr = who.inVehicle && vehicle ? vehicle.pos : who.pos;
    let pos = at;
    for (let k = 0; !pos && k < 20; k++) {
      const t = city.walk[Math.floor(Math.random() * city.walk.length)];
      const d = Math.hypot(t.x - ctr.x, t.z - ctr.z);
      if (d < 15 || d > 30) continue;
      pos = { x: t.x + rand(-2.5, 2.5), z: t.z + rand(-2.5, 2.5) };
    }
    if (!pos) return null;
    const zb = new Zombie(type, pos.x, pos.z, tier, aggro);
    zb.hp = zb.maxHp = zb.maxHp * (1 + 0.35 * (net.count - 1)); // kalabalıkta daha dayanıklı
    zb.faceNow(ctr.x, ctr.z);
    zombies.push(zb);
    return zb;
  },
};

// ============================================================ Çok oyunculu (Trystero P2P, host otoriter)
// Odayı kuran "host": zombiler, araç, eşyalar, sandıklar ve atölye onda hesaplanır.
// Diğerleri kendi karakterini oynatır, vuruşlarını host'a bildirir, dünyayı host'tan alır.
// ?local adres parametresiyle aynı tarayıcıdaki sekmeler arasında BroadcastChannel ile test edilir.

const APP_ID = 'northdale.cagricibuk.github.io';
const TRYSTERO = 'https://cdn.jsdelivr.net/npm/trystero@0.22.0/+esm';
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const LOCAL_NET = new URLSearchParams(location.search).has('local');
const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVYZ';
const CHARS = ['Characters_Lis', 'Characters_Matt', 'Characters_Sam', 'Characters_Shaun'];
const ZT = Object.keys(ZTYPES);
const ZSTATES = ['chase', 'windup', 'lunge', 'zrec', 'stagger', 'air', 'downed', 'getup', 'dead', 'sleep'];
const TAG_COLORS = ['#ffcf1a', '#6fd3ff', '#ff8a3d', '#b7ff6b'];
let ANIM_LIST = [];
const r2 = x => Math.round(x * 100) / 100;

class LocalRoom {
  constructor(code) {
    this.id = Math.random().toString(36).slice(2, 10);
    this.bc = new BroadcastChannel('northdale-room-' + code);
    this.peers = new Set(); this.recv = {};
    this.onJoin = () => {}; this.onLeave = () => {};
    this.bc.onmessage = ({ data: m }) => {
      if (m.from === this.id || (m.to && m.to !== this.id)) return;
      if (m.k === 'hi') {
        if (!this.peers.has(m.from)) { this.peers.add(m.from); this.onJoin(m.from); this.bc.postMessage({ k: 'hi', from: this.id, to: m.from }); }
      } else if (m.k === 'bye') { if (this.peers.delete(m.from)) this.onLeave(m.from); }
      else if (m.k === 'act') this.recv[m.a]?.(m.d, m.from);
    };
    addEventListener('beforeunload', () => this.leave());
    setTimeout(() => this.bc.postMessage({ k: 'hi', from: this.id }), 50);
  }
  makeAction(a) {
    return [(d, to) => { this.bc.postMessage({ k: 'act', a, d, from: this.id, to: to || null }); return Promise.resolve(); }, fn => { this.recv[a] = fn; }];
  }
  onPeerJoin(fn) { this.onJoin = fn; }
  onPeerLeave(fn) { this.onLeave = fn; }
  onPeerStream() {}
  addStream() { return []; }
  leave() { this.bc.postMessage({ k: 'bye', from: this.id }); this.bc.close(); return Promise.resolve(); }
}

const net = {
  room: null, code: null, isHost: false, hostId: null, selfId: 'me', started: false,
  name: 'Oyuncu', slot: 0, seed: 0, remotes: new Map(), A: {},
  zid: 0, iid: 0, zById: new Map(), iById: new Map(), pendingShop: new Set(), shopWaitUntil: 0,
  sendT: 0, snapT: 0, mic: null, micAn: null, muted: false, voice: new Map(), onHelloHost: null,
  get active() { return !!this.room; },
  get client() { return !!this.room && !this.isHost; },
  get count() { return 1 + this.remotes.size; },

  randomCode() { let s = ''; for (let i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; },

  async open(code, name, asHost) {
    code = code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (code.length !== 4) throw new Error('Kod 4 harf olmalı');
    this.code = code; this.isHost = asHost; this.name = name || 'Oyuncu';
    if (LOCAL_NET) { this.room = new LocalRoom(code); this.selfId = this.room.id; }
    else {
      let T;
      try { T = await import(TRYSTERO); }
      catch (e) { throw new Error('Çok oyunculu kütüphane yüklenemedi. Bu sayfa eşler arası bağlantıya izin vermiyor olabilir; GitHub sayfasından dene.'); }
      this.selfId = T.selfId;
      this.room = T.joinRoom({ appId: APP_ID, rtcConfig: { iceServers: ICE } }, 'nd-' + code, e => netStatus(`Bağlantı hatası: ${e.error}`));
    }
    const R = this.room, A = this.A;
    for (const n of ['hello', 'start', 'p', 'snap', 'hit', 'hitb', 'brk', 'iadd', 'idel', 'take', 'give', 'drop', 'strike', 'veh', 'shop', 'shopd', 'end', 'fx']) {
      const [send, get] = R.makeAction(n);
      A[n] = send;
      get((d, id) => { try { this.on(n, d, id); } catch (err) { console.error('net', n, err); } });
    }
    R.onPeerJoin(id => {
      A.hello(this.helloMsg(id), id);
      if (this.mic) R.addStream(this.mic, id);
    });
    R.onPeerLeave(id => this.dropPeer(id));
    R.onPeerStream((stream, id) => this.attachVoice(id, stream));
    return code;
  },
  async host(name, seed) { this.seed = seed; this.slot = 0; return this.open(this.randomCode(), name, true); },
  async join(code, name) { this.slot = -1; return this.open(code, name, false); },

  bcast(n, d) { if (this.room) this.A[n](d); },
  send(n, d, to) { if (this.room) this.A[n](d, to); },

  helloMsg(to) {
    const m = { name: this.name, slot: this.slot, host: this.isHost };
    if (this.isHost && to) {
      // host: yeni gelene yuva + dünya bilgisi
      const used = new Set([0, ...[...this.remotes.values()].map(r => r.slot)]);
      let slot = this.remotes.get(to)?.slot;
      if (slot === undefined) slot = [1, 2, 3].find(s => !used.has(s));
      if (slot === undefined) return { full: true, host: true };
      Object.assign(m, { you: slot, seed: this.seed, started: this.started, cp: nextCp,
        broken: breakables.filter(b => b.broken).map(b => b.bi),
        items: items.filter(i => !i.dead).map(i => [i.iid, i.kind, i.id, r2(i.x), r2(i.z), i.extra]) });
      this.pendingSlot = this.pendingSlot || {};
      this.pendingSlot[to] = slot;
    }
    return m;
  },

  on(n, d, id) {
    const H = this.isHost;
    switch (n) {
      case 'hello': return this.onHello(d, id);
      case 'start': if (!H && id === this.hostId) this.onStart?.(); return;
      case 'p': { const r = this.remotes.get(id); if (r) r.apply(d); return; }
      case 'snap': if (!H && id === this.hostId) applySnap(d); return;
      case 'hit': if (H) { const z = this.zById.get(d.n); if (z && !z.dead) z.takeHit({ dmg: d.d, dir: new V3(d.x, 0, d.z), kb: d.k, launch: d.l, ab: !!d.a, fin: !!d.f, src: id }); } return;
      case 'hitb': if (H) { const b = breakables[d]; if (b && !b.broken) hitChest(b, new V3(0, 0, 1)); } return;
      case 'brk': if (!H) { const b = breakables[d]; if (b && !b.broken) breakVisual(b, true); } return;
      case 'iadd': if (!H) addItem(d[1], d[2], d[3], d[4], d[5], d[0]); return;
      case 'idel': if (!H) { const it = this.iById.get(d); if (it) it.dead = true; } return;
      case 'take': if (H) { const it = this.iById.get(d); if (it && !it.dead) { it.dead = true; this.send('give', { k: it.kind, i: it.id, e: it.extra }, id); } } return;
      case 'give': if (!H) player.receive(d.k, d.i, d.e); return;
      case 'drop': if (H) addItem(d.k, d.i, d.x, d.z, d.e); return;
      case 'strike': if (!H) strikeLocal(d.x, d.z, d.r, d.dmg, d.kb, d.sx, d.sz); return;
      case 'veh': if (H) this.onVeh(d, id); return;
      case 'shop': if (!H) { for (let k = 0; k <= d; k++) if (city.cps[k]) city.cps[k].passed = true; nextCp = d + 1; openShop(d); } return;
      case 'shopd': if (H) this.pendingShop.delete(id); return;
      case 'end': if (!H) endGame(d); return;
      case 'fx': if (d[6] !== this.selfId) { FX.hit(new V3(d[0], d[1], d[2]), new V3(d[3], 0, d[4]), !!d[5]); SFX.hit(d[5] ? 0.8 : 0.4); } return;
    }
  },

  async onHello(d, id) {
    if (d.full) { netStatus('Oda dolu (en fazla 4 oyuncu).'); return; }
    if (d.host) this.hostId = id;
    let slot = d.slot;
    if (this.isHost) { slot = this.pendingSlot?.[id] ?? slot; }
    if (!this.isHost && d.host && d.you !== undefined && this.slot < 0) {
      // host'tan yuva ve dünya geldi
      this.slot = d.you;
      this.bcast('hello', this.helloMsg());
      this.onHelloHost?.(d);
    }
    if (slot === undefined || slot < 0) return;
    let r = this.remotes.get(id);
    if (!r) {
      await ensureModels([CHARS[slot]]);
      if (this.remotes.has(id)) return;
      r = new Remote(id, d.name || 'Oyuncu', slot);
      this.remotes.set(id, r);
      if (player) floatText(player.headPos(), `${r.name} katıldı`, '#7dff8a', 18);
      SFX.pickup();
    } else r.setName(d.name);
    refreshLobby();
  },

  dropPeer(id) {
    const r = this.remotes.get(id);
    this.detachVoice(id);
    this.pendingShop.delete(id);
    if (r) {
      r.dispose();
      this.remotes.delete(id);
      if (player) floatText(player.headPos(), `${r.name} ayrıldı`, '#cfd3da', 18);
    }
    if (vehicle && vehicle.drv === id) { vehicle.drv = null; vehicle.driver = false; }
    if (id === this.hostId && !this.isHost) {
      this.hostId = null;
      if (this.started && !gameOver) { gameOver = true; const el = $('#end'); el.querySelector('h2').textContent = 'Host ayrıldı'; el.querySelector('p').textContent = 'Odayı kuran oyuncu oyundan çıktı.'; el.hidden = false; }
      else netStatus('Host ayrıldı.');
    }
    refreshLobby();
  },

  onVeh(d, id) {
    if (!vehicle || vehicle.destroyed) return;
    if (d.a === 'enter' && !vehicle.driver) { vehicle.driver = true; vehicle.drv = id; }
    else if (d.a === 'exit' && vehicle.drv === id) { vehicle.driver = false; vehicle.drv = null; }
    else if (d.a === 'horn') { hornUntil = gt + 3; SFX.horn(); }
    else if (d.a === 'vup') vehUp(d.id, true);
  },

  // ---- her kare ----
  update(rdt) {
    if (!this.room || !player) return;
    this.sendT -= rdt;
    if (this.sendT <= 0 && this.started) {
      this.sendT = 1 / 15;
      const P = player;
      this.bcast('p', [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z), r2(P.yaw), Math.max(0, ANIM_LIST.indexOf(P.curName)), r2(P.curSpeed || 1), P.playN || 0,
        WEAPON_NODES.indexOf(P.mode === 'gun' ? P.gun : P.weapon), P.inVehicle ? 1 : 0, P.state === 'dead' ? 1 : 0, P.state === 'dodge' ? 1 : 0,
        r2(P.hp / P.maxHp), r2(P.mv ? P.mv.x : 0), r2(P.mv ? P.mv.y : 0), this.talkLevel() > 0.06 ? 1 : 0]);
    }
    if (this.isHost && this.started) {
      this.snapT -= rdt;
      if (this.snapT <= 0) { this.snapT = 1 / 12; this.bcast('snap', buildSnap()); }
    }
    for (const r of this.remotes.values()) r.update(rdt);
    this.updateVoice();
  },

  // ---- ses (Haraç'taki yakınlık sesi) ----
  async enableMic() {
    if (this.mic) { this.muted = !this.muted; for (const t of this.mic.getAudioTracks()) t.enabled = !this.muted; return; }
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Bu tarayıcı mikrofona izin vermiyor');
    this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    SFX.init();
    if (SFX.ctx) {
      this.micAn = SFX.ctx.createAnalyser(); this.micAn.fftSize = 512;
      SFX.ctx.createMediaStreamSource(this.mic).connect(this.micAn);
      this.micBuf = new Float32Array(512);
    }
    if (this.room) this.room.addStream(this.mic);
    this.muted = false;
  },
  talkLevel() {
    if (!this.micAn || this.muted) return 0;
    this.micAn.getFloatTimeDomainData(this.micBuf);
    let s = 0; for (const v of this.micBuf) s += v * v;
    return Math.sqrt(s / this.micBuf.length) * 4;
  },
  attachVoice(id, stream) {
    SFX.init();
    const ctx = SFX.ctx; if (!ctx) return;
    this.detachVoice(id);
    const el = new Audio(); el.srcObject = stream; el.muted = true; el.play().catch(() => {});
    const src = ctx.createMediaStreamSource(stream);
    const pan = ctx.createPanner();
    Object.assign(pan, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 3, maxDistance: 45, rolloffFactor: 1.1 });
    const g = ctx.createGain();
    src.connect(pan); pan.connect(g); g.connect(ctx.destination);
    this.voice.set(id, { el, src, pan, g });
  },
  detachVoice(id) {
    const v = this.voice.get(id); if (!v) return;
    try { v.src.disconnect(); v.g.disconnect(); } catch (_) {}
    v.el.srcObject = null; this.voice.delete(id);
  },
  updateVoice() {
    const ctx = SFX.ctx; if (!ctx || !this.voice.size) return;
    const L = ctx.listener, t = ctx.currentTime, p = player.pos;
    const f = new V3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
    if (L.positionX) {
      L.positionX.setTargetAtTime(p.x, t, 0.03); L.positionY.setTargetAtTime(1.5, t, 0.03); L.positionZ.setTargetAtTime(p.z, t, 0.03);
      L.forwardX.setTargetAtTime(f.x, t, 0.03); L.forwardY.setTargetAtTime(0, t, 0.03); L.forwardZ.setTargetAtTime(f.z, t, 0.03);
      L.upX.setTargetAtTime(0, t, 0.03); L.upY.setTargetAtTime(1, t, 0.03); L.upZ.setTargetAtTime(0, t, 0.03);
    } else { L.setPosition(p.x, 1.5, p.z); L.setOrientation(f.x, 0, f.z, 0, 1, 0); }
    for (const [id, v] of this.voice) {
      const r = this.remotes.get(id); if (!r) continue;
      const q = r.a.pos;
      if (v.pan.positionX) { v.pan.positionX.setTargetAtTime(q.x, t, 0.05); v.pan.positionY.setTargetAtTime(1.5, t, 0.05); v.pan.positionZ.setTargetAtTime(q.z, t, 0.05); }
      else v.pan.setPosition(q.x, 1.5, q.z);
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      v.g.gain.setTargetAtTime(d < 25 ? 1 : Math.max(0, 1 - (d - 25) / 15), t, 0.1);
    }
  },
};

/// Diğer oyuncuların avatarı: aynı Actor sınıfı, isim etiketi, silah ve animasyon.
class Remote {
  constructor(id, name, slot) {
    this.id = id; this.slot = slot; this.name = name;
    this.a = new Actor(CHARS[slot], 0.35);
    this.pos = this.a.pos;
    this.tp = new V3(); this.tyaw = 0; this.has = false; this.dead = false; this.inVehicle = false; this.state = 'move';
    this.mv = { x: 0, y: 0 }; this.talk = false; this.hpF = 1; this.lastN = -1;
    this.wn = {};
    for (const n of WEAPON_NODES) { const o = this.a.model.getObjectByName(n); if (o) { this.wn[n] = o; o.visible = false; } }
    this.tag = this.makeTag();
    this.a.root.add(this.tag);
    this.a.root.visible = false;
  }
  makeTag() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 72;
    this.tc = c;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
    sp.scale.set(1.9, 0.53, 1); sp.position.y = 2.35; sp.renderOrder = 9;
    this.sp = sp;
    this.drawTag();
    return sp;
  }
  drawTag() {
    const g = this.tc.getContext('2d');
    g.clearRect(0, 0, 256, 72);
    g.font = '800 28px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const label = this.name + (this.talk ? '  ♪' : '');
    const w = Math.min(244, g.measureText(label).width + 30);
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(128 - w / 2, 4, w, 40);
    g.fillStyle = TAG_COLORS[this.slot] || '#fff'; g.fillText(label, 128, 25);
    g.fillStyle = '#000'; g.fillRect(68, 52, 120, 12);
    g.fillStyle = this.hpF > 0.35 ? '#7dff8a' : '#ff5a5f'; g.fillRect(70, 54, 116 * Math.max(0, this.hpF), 8);
    if (this.sp) this.sp.material.map.needsUpdate = true;
    this.drawn = [this.talk, Math.round(this.hpF * 20)].join();
  }
  setName(n) { if (n && n !== this.name) { this.name = n; this.drawTag(); } }
  apply(d) {
    const [x, y, z, yaw, ai, sp, pn, wi, inV, dead, dodge, hp, mx, my, talk] = d;
    if (!this.has) { this.a.pos.set(x, y, z); this.a.yaw = yaw; }
    this.tp.set(x, y, z); this.tyaw = yaw; this.has = true;
    this.inVehicle = !!inV; this.dead = !!dead; this.state = dead ? 'dead' : dodge ? 'dodge' : 'move';
    this.hpF = hp; this.mv = { x: mx, y: my }; this.talk = !!talk;
    const name = ANIM_LIST[ai] || 'Idle';
    if (pn !== this.lastN) { this.lastN = pn; this.a.play(name, 0.06, sp, true); }
    else this.a.play(name, 0.12, sp);
    const held = WEAPON_NODES[wi];
    for (const [n, o] of Object.entries(this.wn)) o.visible = n === held;
  }
  update(rdt) {
    if (!this.has) return;
    const k = 1 - Math.exp(-14 * rdt);
    if (this.a.pos.distanceTo(this.tp) > 6) this.a.pos.copy(this.tp); else this.a.pos.lerp(this.tp, k);
    this.a.yaw += wrap(this.tyaw - this.a.yaw) * k;
    this.a.root.visible = !this.inVehicle;
    this.a.tickVisual(rdt, rdt);
    if ([this.talk, Math.round(this.hpF * 20)].join() !== this.drawn) this.drawTag();
  }
  dispose() { this.a.dispose(); }
}

/// Hayattaki, yürüyen oyuncular (yerel + uzak): zombi hedefleme için.
function alivePlayers() {
  const out = [];
  if (player && player.state !== 'dead' && !player.inVehicle) out.push(player);
  for (const r of net.remotes.values()) if (r.has && !r.dead && !r.inVehicle) out.push(r);
  return out;
}

// ---- host: anlık görüntü ----
function buildSnap() {
  const z = [];
  for (const q of zombies) {
    if (q.removed) continue;
    const st = q.aggro ? q.state : 'sleep';
    const k = st === 'windup' ? q.st / q.T.wind : 0;
    z.push([q.nid, ZT.indexOf(q.type), q.tier, Math.round(q.pos.x * 100), Math.round(q.pos.y * 100), Math.round(q.pos.z * 100),
      Math.round(q.yaw * 100), ZSTATES.indexOf(st), Math.round(k * 100), Math.round(Math.max(0, q.hp / q.maxHp) * 100)]);
  }
  const v = vehicle;
  return { z, v: [r2(v.pos.x), r2(v.pos.z), r2(v.yaw), r2(v.speed), Math.round(v.hp), Math.round(v.maxHp), v.armored ? 1 : 0, v.drv === 'me' ? net.selfId : (v.drv || ''), r2(v.steerVis), v.destroyed ? 1 : 0] };
}

// ---- istemci: anlık görüntüyü uygula ----
function applySnap(d) {
  const seen = new Set();
  for (const r of d.z) {
    seen.add(r[0]);
    let z = net.zById.get(r[0]);
    if (!z) {
      z = new Zombie(ZT[r[1]], r[3] / 100, r[5] / 100, r[2], true);
      z.puppet = true; z.nid = r[0];
      zombies.push(z);
      net.zById.set(r[0], z);
    }
    z.netApply(r);
  }
  for (const z of zombies) if (z.puppet && !seen.has(z.nid)) z.removed = true;
  vehicle.netApply(d.v);
}

function netStatus(t) { const el = $('#netMsg'); if (el) el.textContent = t; }

function refreshLobby() {
  const ul = $('#plist');
  if (!ul) return;
  ul.textContent = '';
  const rows = [[net.name + ' (sen)', net.slot >= 0 ? net.slot : 0, net.isHost]];
  for (const r of net.remotes.values()) rows.push([r.name, r.slot, r.id === net.hostId]);
  rows.sort((a, b) => a[1] - b[1]);
  for (const [n, s, h] of rows) {
    const li = document.createElement('li');
    li.textContent = `${n} · ${CHARS[s].replace('Characters_', '')}${h ? ' · host' : ''}`;
    li.style.color = TAG_COLORS[s];
    ul.append(li);
  }
  const nb = $('#netbar');
  if (nb) nb.textContent = net.active ? `Oda ${net.code} · ${net.count} oyuncu${net.mic ? (net.muted ? ' · mikrofon kapalı (T)' : ' · mikrofon açık (T)') : ''}` : '';
}

// ============================================================ Döngü

let player, vehicle;
let hornUntil = -9;
let lastPrompt = null, lastDist = null, exitCalcT = 0, exitLeft = 0, netBarT = 0;
const cdEls = {};
let last = performance.now();

function frame() {
  requestAnimationFrame(frame);
  const t = performance.now();
  const rdt = Math.min(0.05, (t - last) / 1000);
  last = t;
  input.poll();
  // Host: herkes atölyeyi kapatana kadar (en fazla 45 sn) dünya durur
  paused = shopOpen || (net.isHost && net.pendingShop.size > 0 && performance.now() < net.shopWaitUntil);
  let dt = paused ? 0 : rdt;
  if (freeze > 0) { freeze -= rdt; dt = 0; }
  if (slow > 0) { slow -= rdt; dt *= 0.45; }
  gt += dt;

  if (dt > 0) {
    player.update(dt);
    if (net.client) vehicle.puppet(dt); else vehicle.update(dt);
    if (player.inVehicle) player.syncSeat();
    for (const z of zombies) z.update(dt);
    // oyuncu ile zombileri birbirinden ayır
    for (const z of zombies) {
      if (z.puppet || z.dead || z.pos.y > 0.5 || player.inVehicle || player.state === 'dodge' || player.state === 'spin') continue;
      const dx = z.pos.x - player.pos.x, dz = z.pos.z - player.pos.z, m = Math.hypot(dx, dz), want = z.radius + player.radius;
      if (m < want && m > 1e-3) moveCircle(z.pos, z.radius, dx / m * (want - m), dz / m * (want - m));
    }
    if (!net.client) spawner.update(dt);
    for (let i = zombies.length - 1; i >= 0; i--) if (zombies[i].removed) { net.zById.delete(zombies[i].nid); zombies[i].dispose(); zombies.splice(i, 1); }
    for (const it of items) it.update(dt);
    for (let i = items.length - 1; i >= 0; i--) if (items[i].dead) {
      const it = items[i];
      if (net.isHost) net.bcast('idel', it.iid);
      net.iById.delete(it.iid);
      it.dispose(); items.splice(i, 1);
    }
  }

  player.tickVisual(dt, rdt);
  vehicle.tickVisual(dt, rdt);
  for (const z of zombies) {
    if (!z.aggro && Math.abs(z.pos.x - player.pos.x) + Math.abs(z.pos.z - player.pos.z) > 40) continue;
    z.tickVisual(dt, rdt);
  }
  player.tickTrail();
  FX.update(dt);
  updateTracers(rdt);
  updateFloats(rdt);
  const ni = player.nearItem;
  const key = TOUCH ? '' : 'E / RB · ';
  const txt = ni ? key + 'Al: ' + itemLabel(ni) : player.nearVehicle && !TOUCH ? key + 'Araca bin' : '';
  if (txt !== lastPrompt) { lastPrompt = txt; $('#prompt').textContent = txt; $('#prompt').hidden = !txt; }
  const inV = player.inVehicle;
  const portrait = camera.aspect < 1 ? 1.5 : 1;
  cam.dist += ((inV ? 21 : 16) * portrait - cam.dist) * Math.min(1, rdt * 2);
  const camT = inV ? vehicle.pos.clone().addScaledVector(vehicle.fwd, 3 + Math.abs(vehicle.speed) * 0.35).setY(0.8) : new V3(player.pos.x, 0.8, player.pos.z);
  cam.update(rdt, camT);
  if (!net.client) {
    const exP = nodePos(city.exit);
    if (!gameOver && Math.hypot(vehicle.pos.x - exP.x, vehicle.pos.z - exP.z) < 5) endGame(true);
    const cp = city.cps[nextCp];
    if (cp && !gameOver && !paused && Math.hypot(vehicle.pos.x - cp.x, vehicle.pos.z - cp.z) < 3) {
      cp.passed = true;
      if (net.isHost) net.bcast('shop', nextCp);
      openShop(nextCp++);
    }
  }
  net.update(rdt);
  if (net.active && (netBarT -= rdt) < 0) { netBarT = 1; refreshLobby(); }
  updateOcclusion(inV ? vehicle.pos : player.pos);
  minimap.update(rdt);
  $('#veh i').style.transform = `scaleX(${vehicle.hp / vehicle.maxHp})`;
  if (!exitCalcT || gt > exitCalcT) { exitCalcT = gt + 0.5; exitLeft = Math.round(vehicle.remaining()); }
  const away = inV ? 0 : Math.round(Math.hypot(player.pos.x - vehicle.pos.x, player.pos.z - vehicle.pos.z));
  const distTxt = `Bölge ${Math.min(nextCp + 1, city.cps.length + 1)}/${city.cps.length + 1} · ` + (city.exitFound ? `Çıkışa ${exitLeft} m` : 'Çıkışı bul') + (away > 8 ? ` · araç ${away} m uzakta` : '') + (inV ? ` · ${Math.round(Math.abs(vehicle.speed) * 3.6)} km/s` : '');
  if (distTxt !== lastDist) { lastDist = distTxt; $('#dist').textContent = distTxt; }
  sun.position.set(player.pos.x + 12, 22, player.pos.z + 8);
  sun.target.position.set(player.pos.x, 0, player.pos.z);
  combo.update();
  $('#hp i').style.transform = `scaleX(${player.hp / player.maxHp})`;
  $('#adr i').style.transform = `scaleX(${player.adr / 100})`;
  $('#adr').className = 'bar' + (player.adr >= 100 ? ' full' : player.adr >= 33 ? ' ready' : '');
  for (const k in COOLDOWNS) {
    const left = Math.max(0, (player.cd[k] || 0) - gt), el = cdEls[k];
    const f = left / COOLDOWNS[k];
    if (Math.abs(f - el.f) > 0.01 || (f === 0) !== (el.f === 0)) { el.f = f; el.fill.style.transform = `scaleX(${f})`; el.root.classList.toggle('cool', f > 0); }
  }
  if (TOUCH) updateTouchUI();
  renderer.render(scene, camera);
}

// ============================================================ Başlat

/// Dünyayı tohumla kur; çok oyunculuda herkes aynı tohumu kullanır. Zombileri sadece host doğurur.
function setupWorld(sd, slot) {
  buildWorld(sd);
  player = new Player(CHARS[slot] || CHARS[0]);
  // Araç rastgele bir sokağa dönük başlar (çıkış yönünü ele vermesin); yön tohumdan gelir ki herkeste aynı olsun
  const nb0 = city.adj[city.start];
  const sp = nodePos(city.start), first = nodePos(nb0[Math.floor(srand() * nb0.length)] ?? city.start);
  vehicle = new Vehicle(sp.x, sp.z);
  vehicle.yaw = Math.atan2(first.x - sp.x, first.z - sp.z);
  player.pos.copy(vehicle.pos).addScaledVector(vehicle.left, 2.2).addScaledVector(vehicle.fwd, (slot || 0) * 1.4 - 2);
  player.yaw = vehicle.yaw;
  hud();
  for (const k in COOLDOWNS) {
    const root = document.createElement('div');
    root.className = 'cd';
    const fill = document.createElement('i');
    root.append(document.createTextNode(CD_LABELS[k]), fill);
    $('#cds').append(root);
    cdEls[k] = { root, fill, f: -1 };
  }
  if (!net.client) {
    for (let i = 0; i < 4; i++) spawner.spawn(i % 2 ? 'Zombie_Basic' : 'Zombie_Ribcage');
    // Sokaklara dağılmış uyuyan zombiler: keşfettikçe karşına çıkar
    const sleepers = Math.round(city.walk.length * 0.18);
    for (let n = 0, tries = 0; n < sleepers && tries < 400; tries++) {
      const t = city.walk[Math.floor(Math.random() * city.walk.length)];
      if (Math.hypot(t.x - sp.x, t.z - sp.z) < 20) continue;
      const grp = Math.random() < 0.35 ? 2 : 1;
      for (let g = 0; g < grp && n < sleepers; g++, n++)
        spawner.spawn(spawner.pick(), spawner.tier(), { x: t.x + rand(-2.5, 2.5), z: t.z + rand(-2.5, 2.5) }, false);
    }
    // Çıkmaz sokak bekçileri: oyuncu yaklaşınca uyanır
    for (const de of city.deadEnds) {
      const big = Math.random() < 0.3 ? 2 : 1;
      spawner.spawn(['Zombie_Chubby', 'Zombie_Arm', 'Zombie_Basic'][Math.floor(Math.random() * 3)], big, { x: de.x + rand(-1.5, 1.5), z: de.z + rand(-1.5, 1.5) }, false);
      if (Math.random() < 0.5) spawner.spawn(Math.random() < 0.5 ? 'Zombie_Basic' : 'Zombie_Ribcage', 0, { x: de.x + rand(-2.5, 2.5), z: de.z + rand(-2.5, 2.5) }, false);
    }
  }
  cam.update(0.016, new V3(player.pos.x, 0.8, player.pos.z));
  updateOcclusion(player.pos);
  renderer.render(scene, camera);
}

let gameStarted = false;
function startGame() {
  if (gameStarted || !player) return;
  gameStarted = true;
  net.started = true;
  $('#start').hidden = true;
  $('#hud').hidden = false;
  $('#netbar').hidden = !net.active;
  if (TOUCH) {
    $('#touch').hidden = false;
    $('#help').hidden = true;
    try {
      const el = document.documentElement, fs = el.requestFullscreen || el.webkitRequestFullscreen;
      if (fs) Promise.resolve(fs.call(el)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
    } catch (_) {}
  }
  SFX.init();
  renderer.domElement.focus();
  last = performance.now();
  requestAnimationFrame(frame);
}

const newSeed = () => (Math.floor(Math.random() * 2147483000) + 1);

(async () => {
  await loadAll();
  prepWheels();
  FX.init();
  ANIM_LIST = G.Characters_Lis.animations.map(c => c.name.split('|').pop());
  if (TOUCH) { document.body.classList.add('touch'); setupTouch(); }

  const nick = $('#nick');
  try { nick.value = localStorage.getItem('nd-name') || ''; } catch (_) {}
  const nameOf = () => { const n = (nick.value.trim() || 'Oyuncu').slice(0, 14); try { localStorage.setItem('nd-name', n); } catch (_) {} return n; };
  const qCode = new URLSearchParams(location.search).get('oda');
  if (qCode) $('#codeIn').value = qCode.toUpperCase().slice(0, 4);
  const btns = ['#go', '#mkRoom', '#joinRoom'].map(q => $(q));
  const lock = on => { for (const b of btns) b.disabled = on; };
  lock(false);
  $('#go').textContent = 'Tek başına oyna';
  $('#go').focus({ preventScroll: true });

  const showLobby = () => {
    $('#menu').hidden = true;
    $('#lobby').hidden = false;
    $('#roomCode').textContent = net.code;
    $('#lobbyGo').hidden = !net.isHost;
    $('#lobbyWait').hidden = net.isHost;
    refreshLobby();
  };

  $('#go').addEventListener('click', () => { lock(true); setupWorld(newSeed(), 0); startGame(); });

  $('#mkRoom').addEventListener('click', async () => {
    lock(true);
    try {
      netStatus('Karakterler yükleniyor…');
      await ensureModels(CHARS);
      const sd = newSeed();
      await net.host(nameOf(), sd);
      setupWorld(sd, 0);
      showLobby();
      netStatus('Oda kuruldu. Kodu ya da davet linkini arkadaşlarına gönder.');
    } catch (e) { netStatus(e.message); lock(false); }
  });

  $('#joinRoom').addEventListener('click', async () => {
    const code = $('#codeIn').value.trim();
    if (code.replace(/[^A-Za-z]/g, '').length !== 4) { netStatus('Oda kodu 4 harf olmalı.'); return; }
    lock(true);
    try {
      netStatus('Karakterler yükleniyor…');
      await ensureModels(CHARS);
      net.onHelloHost = d => {
        setupWorld(d.seed, d.you);
        for (const bi of d.broken || []) { const b = breakables[bi]; if (b && !b.broken) breakVisual(b, false); }
        for (const it of d.items || []) addItem(it[1], it[2], it[3], it[4], it[5], it[0]);
        nextCp = d.cp || 0;
        for (let k = 0; k < nextCp; k++) if (city.cps[k]) city.cps[k].passed = true;
        showLobby();
        netStatus('Bağlandın!');
        if (d.started) startGame();
      };
      net.onStart = () => startGame();
      await net.join(code, nameOf());
      netStatus(`Oda ${net.code} aranıyor…`);
      setTimeout(() => { if (!player) { netStatus('Oda bulunamadı. Kodu kontrol et ya da host\'un sayfası açık mı bak.'); } }, 20000);
    } catch (e) { netStatus(e.message); lock(false); }
  });

  $('#lobbyGo').addEventListener('click', () => { net.bcast('start', 1); startGame(); });
  $('#copyLink').addEventListener('click', () => {
    const link = `${location.origin}${location.pathname}?oda=${net.code}`;
    const done = () => { $('#copyLink').textContent = 'Kopyalandı'; setTimeout(() => { $('#copyLink').textContent = 'Davet linkini kopyala'; }, 1500); };
    try { navigator.clipboard.writeText(link).then(done, () => netStatus(link)); } catch (_) { netStatus(link); }
  });
  $('#micBtn').addEventListener('click', async () => {
    try { await net.enableMic(); $('#micBtn').textContent = net.muted ? 'Mikrofon kapalı' : 'Mikrofon açık'; refreshLobby(); }
    catch (e) { netStatus(e.message); }
  });

  window.__game = { net, city, nodePos, perks, owned, get scrap() { return scrap; }, set scrap(v) { scrap = v; }, checkpoints: city.cps, openShop, get player() { return player; }, get vehicle() { return vehicle; }, zombies, input, combo, items, breakables };
  $('#again').addEventListener('click', () => location.reload());
  $('#shopGo').addEventListener('click', closeShop);
})();
}
