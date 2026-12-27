import * as THREE from 'three';
import { assets, isSoftwareGl } from './assetManager';
import { BASKETBALL_COURT, CITY_LANDMARKS, FOOTBALL_FIELD, WORLD_HALF_SIZE } from '../shared/constants';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export interface TrafficCar {
  mesh: THREE.Object3D;
  t: number;
  speed: number;
  lane: number; // +1 outer CCW, -1 inner CW
  ringHalf: number; // 21 inner, 68 mid, 120 outer, 220 highway
  x: number;
  z: number;
  yaw: number;
  stunTimer: number;
  baseColor: THREE.Color;
  bodyMats: THREE.MeshStandardMaterial[];
  isBus?: boolean;
}

interface TrafficLightSet {
  nsRed: THREE.MeshStandardMaterial;
  nsYellow: THREE.MeshStandardMaterial;
  nsGreen: THREE.MeshStandardMaterial;
  ewRed: THREE.MeshStandardMaterial;
  ewYellow: THREE.MeshStandardMaterial;
  ewGreen: THREE.MeshStandardMaterial;
}

interface CitizenAI {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  x: number;
  z: number;
  baseSpeed: number;
  waypoints: Array<{ x: number; z: number }>;
  wpIdx: number;
  pauseTimer: number;
  panicTimer: number;
  panicDirX: number;
  panicDirZ: number;
  walkPhase: number;
  crossAxis?: 'ns' | 'ew';
}

interface WorldChunk {
  group: THREE.Group;
  cx: number;
  cz: number;
  maxDist: number;
}

export interface BuiltCity {
  group: THREE.Group;
  colliders: ColliderBox[];
  traffic: TrafficCar[];
  lampLights: THREE.PointLight[];
  lampBulbs: THREE.Mesh[];
  rainPoints: THREE.Points;
  update: (dt: number, timeOfDay: number, weather: 'clear' | 'rain', playerPos: THREE.Vector3) => void;
  reactToNoise: (x: number, z: number, radius?: number) => void;
  dispose: () => void;
}

function makeAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d333d';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const v = 36 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  return tex;
}

function makeGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3f6d3f';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5500; i++) {
    const g = 90 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.58)},${g},${Math.floor(g * 0.52)})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(52, 52);
  return tex;
}

function makeSignSprite(label: string, color: string, widthScale = 9.5): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(10, 15, 28, 0.88)';
  ctx.beginPath();
  ctx.roundRect(8, 12, 368, 72, 16);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.font = 'bold 28px "Barlow Condensed", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), 192, 48);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(widthScale, widthScale * 0.25, 1);
  return sp;
}

export const CITY_PRELOAD_MODELS = [
  '/models/bldg-com/building-skyscraper-a.glb',
  '/models/bldg-com/building-skyscraper-b.glb',
  '/models/bldg-com/building-skyscraper-c.glb',
  '/models/bldg-com/building-a.glb',
  '/models/bldg-com/building-b.glb',
  '/models/bldg-com/building-d.glb',
  '/models/bldg-com/building-f.glb',
  '/models/bldg-com/building-h.glb',
  '/models/bldg-com/detail-awning-wide.glb',
  '/models/bldg-com/detail-parasol-a.glb',
  '/models/bldg-sub/building-type-a.glb',
  '/models/bldg-sub/building-type-c.glb',
  '/models/bldg-sub/building-type-f.glb',
  '/models/bldg-sub/building-type-h.glb',
  '/models/bldg-sub/tree-large.glb',
  '/models/bldg-sub/tree-small.glb',
  '/models/bldg-ind/building-a.glb',
  '/models/bldg-ind/building-e.glb',
  '/models/bldg-ind/chimney-large.glb',
  '/models/bldg-ind/detail-tank.glb',
  '/models/props/light-curved.glb',
  '/models/props/construction-barrier.glb',
  '/models/props/construction-cone.glb',
  '/models/props/construction-light.glb',
  '/models/market/shelf-boxes.glb',
  '/models/market/display-fruit.glb',
  '/models/market/display-bread.glb',
  '/models/market/cash-register.glb',
  '/models/market/freezer.glb',
  '/models/furniture/bench.glb',
  '/models/furniture/bedDouble.glb',
  '/models/furniture/desk.glb',
  '/models/furniture/chairModernCushion.glb',
  '/models/vehicles/sedan.glb',
  '/models/vehicles/taxi.glb',
  '/models/vehicles/police.glb',
  '/models/vehicles/suv.glb',
  '/models/vehicles/delivery.glb',
  '/models/vehicles/van.glb',
  '/models/vehicles/firetruck.glb',
];

export async function buildCityWorld(maxAniso = 4): Promise<BuiltCity> {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const traffic: TrafficCar[] = [];
  const lampLights: THREE.PointLight[] = [];
  const lampBulbs: THREE.Mesh[] = [];
  const trafficLights: TrafficLightSet[] = [];
  const citizens: CitizenAI[] = [];

  // Distance-culled world chunks for smooth Android performance across 1280x1280m
  const makeChunk = (cx: number, cz: number, maxDist = 415): WorldChunk => {
    const g = new THREE.Group();
    group.add(g);
    return { group: g, cx, cz, maxDist };
  };
  const chunks: Record<string, WorldChunk> = {
    n: makeChunk(0, -250),
    s: makeChunk(0, 260),
    e: makeChunk(250, 0),
    w: makeChunk(-250, 0),
    ne: makeChunk(240, -235),
    nw: makeChunk(-260, -240),
    se: makeChunk(250, 180),
    sw: makeChunk(-240, 240),
  };

  const pickParent = (x: number, z: number): THREE.Object3D => {
    if (Math.abs(x) < 125 && Math.abs(z) < 125) return group; // always visible downtown
    if (x > 130 && z < -130) return chunks.ne.group;
    if (x < -130 && z < -130) return chunks.nw.group;
    if (x > 130 && z > 100) return chunks.se.group;
    if (x < -130 && z > 130) return chunks.sw.group;
    if (z <= -125) return chunks.n.group;
    if (z >= 125) return chunks.s.group;
    if (x >= 125) return chunks.e.group;
    return chunks.w.group;
  };

  const grassTex = makeGrassTexture();
  grassTex.anisotropy = maxAniso;
  const asphaltTex = makeAsphaltTexture();
  asphaltTex.anisotropy = maxAniso;

  // Vast ground terrain (1280m playable + generous horizon skirt)
  const terrain = new THREE.Mesh(
    new THREE.PlaneGeometry(2100, 2100),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0.0 })
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  group.add(terrain);

  // Outer rolling horizon hills
  const hillMat = new THREE.MeshStandardMaterial({ color: '#38573e', roughness: 0.95 });
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const dist = 695 + (i % 3) * 44;
    const h = 44 + (i % 4) * 26;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(105 + (i % 3) * 32, h, 8), hillMat);
    hill.position.set(Math.cos(a) * dist, h * 0.45 - 2, Math.sin(a) * dist);
    hill.rotation.y = i * 0.7;
    group.add(hill);
  }

  // Shared materials
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88, metalness: 0.04 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.82 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
  const yellowLineMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.6 });

  const addRoad = (x: number, z: number, w: number, d: number, horiz: boolean, addWalks = false) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), roadMat);
    road.position.set(x, 0.01, z);
    road.receiveShadow = true;
    group.add(road);

    if (addWalks) {
      const walkOff = (horiz ? d : w) * 0.5 + 1.4;
      for (const side of [-1, 1]) {
        const sw = new THREE.Mesh(
          new THREE.BoxGeometry(horiz ? w : 2.6, 0.14, horiz ? 2.6 : d),
          sidewalkMat
        );
        sw.position.set(horiz ? x : x + side * walkOff, 0.04, horiz ? z + side * walkOff : z);
        sw.receiveShadow = true;
        group.add(sw);
      }
    }

    // Center dashed stripe (sparse on very long expressways for Android perf)
    const len = horiz ? w : d;
    const step = len > 600 ? 18 : 10;
    const count = Math.floor(len / step);
    for (let i = 0; i < count; i++) {
      const offset = -len / 2 + step * 0.5 + i * step;
      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(horiz ? 3.8 : 0.22, 0.02, horiz ? 0.22 : 3.8),
        yellowLineMat
      );
      dash.position.set(horiz ? x + offset : x, 0.048, horiz ? z : z + offset);
      group.add(dash);
    }
  };

  // Horizontal boulevards + grand highway rings
  addRoad(0, -21, 720, 12, true, true);
  addRoad(0, 21, 720, 12, true, true);
  addRoad(0, -68, 680, 11, true, true);
  addRoad(0, 68, 680, 11, true, true);
  addRoad(0, -120, 740, 14, true);
  addRoad(0, 120, 740, 14, true);
  addRoad(0, -220, 740, 16, true);
  addRoad(0, 220, 740, 16, true);
  addRoad(0, -340, 740, 18, true);
  addRoad(0, 340, 740, 18, true);

  // Vertical avenues + grand highway rings
  addRoad(-21, 0, 12, 720, false, true);
  addRoad(21, 0, 12, 720, false, true);
  addRoad(-63, 0, 11, 680, false, true);
  addRoad(63, 0, 11, 680, false, true);
  addRoad(-120, 0, 14, 740, false);
  addRoad(120, 0, 14, 740, false);
  addRoad(-220, 0, 16, 740, false);
  addRoad(220, 0, 16, 740, false);
  addRoad(-340, 0, 18, 740, false);
  addRoad(340, 0, 18, 740, false);

  // East River running North-South (around x = 340, offset so road at x=340 passes over on bridges)
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 1100),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.12, metalness: 0.35 })
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(340, 0.018, 0);
  group.add(river);

  // Build 2 Steel-Arched Highway Bridges carrying East Avenue & River Bridge Road across the river
  const addBridge = (bx: number, bz: number, length: number, width: number) => {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(length, 0.45, width), concreteMat);
    deck.position.set(bx, 0.25, bz);
    deck.receiveShadow = true;
    group.add(deck);
    const asphalt = new THREE.Mesh(new THREE.BoxGeometry(length + 0.5, 0.08, width - 2.4), roadMat);
    asphalt.position.set(bx, 0.5, bz);
    group.add(asphalt);
    // Steel arches + guardrails
    const railMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.4, metalness: 0.65 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 1.1, 0.45), steelMat);
      rail.position.set(bx, 0.9, bz + side * (width * 0.5 - 0.35));
      group.add(rail);
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(length * 0.44, 0.55, 8, 24, Math.PI),
        railMat
      );
      arch.position.set(bx, 0.5, bz + side * (width * 0.5 - 0.35));
      group.add(arch);
    }
    // Bridge side guardrail colliders only (road deck open to drive!)
    colliders.push({ minX: bx - length / 2, maxX: bx + length / 2, minZ: bz - width / 2 - 0.3, maxZ: bz - width / 2 + 0.3 });
    colliders.push({ minX: bx - length / 2, maxX: bx + length / 2, minZ: bz + width / 2 - 0.3, maxZ: bz + width / 2 + 0.3 });
  };
  addBridge(340, 0, 44, 15);
  addBridge(340, 135, 48, 16);
  addBridge(340, -120, 48, 16);

  // Railway tracks running past Grand Train Station (x = 186, z: -330..330)
  const railBed = new THREE.Mesh(
    new THREE.BoxGeometry(6, 0.08, 660),
    new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92 })
  );
  railBed.position.set(188, 0.02, 0);
  group.add(railBed);
  for (const rx of [186.5, 189.5]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 660), steelMat);
    rail.position.set(rx, 0.09, 0);
    group.add(rail);
  }
  // Parked Metro Commuter Train at Grand Train Station platform
  const trainGroup = new THREE.Group();
  const trainBlue = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35, metalness: 0.45 });
  const trainTrim = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 });
  const winMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.1, metalness: 0.6 });
  for (let c = 0; c < 3; c++) {
    const cz = -18 + c * 15;
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 13.5), trainBlue);
    body.position.set(0, 1.9, cz);
    body.castShadow = !isSoftwareGl;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.45, 13.5), trainTrim);
    stripe.position.set(0, 1.6, cz);
    const windows = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.95, 11.2), winMat);
    windows.position.set(0, 2.55, cz);
    trainGroup.add(body, stripe, windows);
  }
  trainGroup.position.set(188, 0, 0);
  chunks.e.group.add(trainGroup);
  colliders.push({ minX: 186, maxX: 190, minZ: -25, maxZ: 20, label: 'Train' });

  // Mirror Lake water pond in West Lake Park
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(24, 32),
    new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.12, metalness: 0.35 })
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(-148, 0.05, 138);
  chunks.sw.group.add(lake);

  // Sunny Bay Beach (South outer coast)
  const sandPad = new THREE.Mesh(
    new THREE.BoxGeometry(280, 0.08, 76),
    new THREE.MeshStandardMaterial({ color: '#f5d08a', roughness: 0.94 })
  );
  sandPad.position.set(0, 0.01, 275);
  sandPad.receiveShadow = true;
  chunks.s.group.add(sandPad);
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(760, 140),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.1, metalness: 0.32 })
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(0, 0.02, 415);
  chunks.s.group.add(ocean);

  // Metro Airport runway (North outer zone)
  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(190, 0.09, 26),
    new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.85 })
  );
  runway.position.set(0, 0.02, -280);
  runway.receiveShadow = true;
  chunks.n.group.add(runway);
  for (let i = -8; i <= 8; i++) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(6, 0.02, 0.9), stripeMat);
    dash.position.set(i * 10.5, 0.075, -280);
    chunks.n.group.add(dash);
  }

  // City Center Plaza paved pad + Fountain
  const plazaPad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.09, 30), sidewalkMat);
  plazaPad.position.set(0, 0.02, 0);
  plazaPad.receiveShadow = true;
  group.add(plazaPad);
  const basin = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.1, 0.85, 24),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45 })
  );
  basin.position.set(0, 0.42, 0);
  basin.castShadow = !isSoftwareGl;
  basin.receiveShadow = true;
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(3.35, 3.35, 0.25, 24),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.86 })
  );
  water.position.set(0, 0.78, 0);
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.75, 2.4, 12),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35 })
  );
  spire.position.set(0, 1.5, 0);
  group.add(basin, water, spire);
  colliders.push({ minX: -4.1, maxX: 4.1, minZ: -4.1, maxZ: 4.1, label: 'Fountain' });

  // =========================================================
  // FULLY ENTERABLE MULTI-ROOM POLICE HEADQUARTERS (-42, 0)
  // Rooms: Reception, Offices, Briefing Room, Changing Room,
  //        Equipment Room, Holding Cells, Evidence Room, Garage
  // =========================================================
  const buildEnterablePoliceHQ = () => {
    const hq = new THREE.Group();
    const hqFloor = new THREE.Mesh(
      new THREE.BoxGeometry(28, 0.12, 32),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 })
    );
    hqFloor.position.set(-42, 0.03, 0);
    hqFloor.receiveShadow = true;
    hq.add(hqFloor);

    const wallBlue = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.58 });
    const wallLight = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5, metalness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.42 });
    const deskMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 });
    const lockerMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4, metalness: 0.4 });
    const wallH = 5.4;

    const addWall = (cx: number, cz: number, w: number, d: number, mat: THREE.Material = wallLight, h = wallH, solid = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(cx, h * 0.5 + 0.08, cz);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = true;
      hq.add(m);
      if (solid) {
        colliders.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5 });
      }
    };

    // Exterior perimeter walls with WIDE EAST ENTRANCE (z: -2.4..2.4) & GARAGE BAY (z: -14..-6.5)
    addWall(-55.6, 0, 0.8, 31.6, wallBlue); // West back wall
    addWall(-42, -15.6, 28, 0.8, wallBlue); // North outer wall
    addWall(-42, 15.6, 28, 0.8, wallBlue); // South outer wall
    // East front wall segments leaving doorway & garage opening!
    addWall(-28.4, 9.2, 0.8, 12.8, wallBlue); // South of front door
    addWall(-28.4, -4.5, 0.8, 4.2, wallBlue); // Between door & garage bay
    addWall(-28.4, -15.0, 0.8, 1.4, wallBlue); // North pillar of garage bay
    // Glass facade canopy over entrance
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.42, 8.2), wallBlue);
    canopy.position.set(-26.4, 4.4, 0);
    hq.add(canopy);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 10), glassMat);
    doorGlass.position.set(-28.4, 4.0, 9.2);
    hq.add(doorGlass);

    // Interior Room Dividers with generous open doorways (walkable in 1st person!)
    // North-south divider between West Wing (Cells / Briefing / Equip) and Mid Wing (Offices / Evidence / Changing)
    addWall(-46.5, -11.5, 0.5, 7.8, wallLight);
    addWall(-46.5, 0, 0.5, 7.6, wallLight);
    addWall(-46.5, 11.5, 0.5, 7.8, wallLight);

    // East-West dividers separating North/Center/South wings
    addWall(-51, -5.2, 8.6, 0.5, wallLight); // Briefing / Cells
    addWall(-51, 5.2, 8.6, 0.5, wallLight); // Cells / Equipment
    addWall(-38.5, 5.2, 8.2, 0.5, wallLight); // Evidence / Changing
    addWall(-38.5, -5.2, 8.2, 0.5, wallLight); // Offices / Reception

    // Roof Slab with glowing blue POLICE HQ sign + emergency rooftop beacons
    const roof = new THREE.Mesh(new THREE.BoxGeometry(28.6, 0.55, 32.6), roofMat);
    roof.position.set(-42, wallH + 0.35, 0);
    hq.add(roof);
    const hqSign = makeSignSprite('POLICE HQ · ENTER', '#3b82f6', 12.5);
    hqSign.position.set(-26.5, 6.2, 0);
    hq.add(hqSign);

    // Flashing red/blue rooftop beacon spheres
    const rBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
    rBeacon.position.set(-28.2, wallH + 1.0, -3.5);
    const bBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), new THREE.MeshBasicMaterial({ color: '#3b82f6' }));
    bBeacon.position.set(-28.2, wallH + 1.0, 3.5);
    hq.add(rBeacon, bBeacon);

    // Interior Props:
    // 1. RECEPTION DESK (-33, 0)
    const recDesk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 5.6), deskMat);
    recDesk.position.set(-34.2, 0.6, 0);
    hq.add(recDesk);
    colliders.push({ minX: -35.0, maxX: -33.4, minZ: -2.8, maxZ: 2.8 });
    const recLbl = makeSignSprite('RECEPTION', '#38bdf8', 4.4);
    recLbl.position.set(-34.2, 3.1, 0);
    hq.add(recLbl);

    // 2. HOLDING CELLS (iron bars at x = -46.5..-55, z: -5..5)
    for (let i = 0; i < 9; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.2, 6), steelMat);
      bar.position.set(-48.5, 2.2, -4.4 + i * 1.1);
      hq.add(bar);
    }
    const cellLbl = makeSignSprite('HOLDING CELLS', '#ef4444', 4.8);
    cellLbl.position.set(-51.2, 3.1, 0);
    hq.add(cellLbl);
    const cellBench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 3.8), woodMat);
    cellBench.position.set(-53.5, 0.35, -2.2);
    hq.add(cellBench);

    // 3. BRIEFING ROOM (north-west)
    const table = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.85, 2.6), woodMat);
    table.position.set(-51, 0.5, -10.5);
    hq.add(table);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 4.4), new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.35 }));
    board.position.set(-55.0, 2.5, -10.5);
    hq.add(board);
    const briefLbl = makeSignSprite('BRIEFING ROOM', '#60a5fa', 4.8);
    briefLbl.position.set(-51, 3.3, -10.5);
    hq.add(briefLbl);

    // 4. POLICE OFFICES (north-mid)
    for (const ox of [-43, -38]) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 1.3), deskMat);
      d.position.set(ox, 0.5, -11.5);
      hq.add(d);
    }
    const offLbl = makeSignSprite('OFFICES', '#93c5fd', 4.0);
    offLbl.position.set(-40.5, 3.3, -10.5);
    hq.add(offLbl);

    // 5. GARAGE BAY (north-east)
    const garLbl = makeSignSprite('POLICE GARAGE', '#facc15', 5.2);
    garLbl.position.set(-33, 3.8, -10.5);
    hq.add(garLbl);

    // 6. CHANGING ROOM / LOCKERS (south-mid)
    for (let i = 0; i < 4; i++) {
      const lk = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 0.85), lockerMat);
      lk.position.set(-44.0 + i * 1.45, 1.3, 13.8);
      hq.add(lk);
    }
    const chgLbl = makeSignSprite('LOCKERS · UNIFORM', '#2563eb', 5.0);
    chgLbl.position.set(-41.5, 3.2, 10.5);
    hq.add(chgLbl);

    // 7. EQUIPMENT ROOM (south-west)
    const rack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 0.9), steelMat);
    rack.position.set(-51.5, 1.2, 13.6);
    hq.add(rack);
    const eqLbl = makeSignSprite('EQUIPMENT', '#f97316', 4.6);
    eqLbl.position.set(-51.2, 3.2, 10.5);
    hq.add(eqLbl);

    // 8. EVIDENCE ROOM (center-mid)
    const evCrate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 1.6), woodMat);
    evCrate.position.set(-42.5, 0.8, 1.5);
    hq.add(evCrate);
    const evLbl = makeSignSprite('EVIDENCE', '#a855f7', 4.4);
    evLbl.position.set(-41.8, 3.1, 0);
    hq.add(evLbl);

    // Interior warm-white ceiling lights (emissive strips so zero extra dynamic light cost!)
    const stripMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
    for (const [lx, lz] of [[-34, 0], [-42, -10], [-42, 10], [-51, -10], [-51, 0], [-51, 10]]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.5), stripMat);
      strip.position.set(lx, wallH - 0.12, lz);
      hq.add(strip);
    }

    // One shared interior point light so the rooms feel crisp inside
    const hqLight = new THREE.PointLight('#dbeafe', 12, 32, 1.4);
    hqLight.position.set(-41, 4.4, 0);
    hq.add(hqLight);

    group.add(hq);
  };
  buildEnterablePoliceHQ();

  // Cycling Traffic Lights at key intersections
  const addTrafficLight = (ix: number, iz: number) => {
    const poleMat = steelMat;
    const makeBulbMat = (color: string) =>
      new THREE.MeshStandardMaterial({ color: '#111827', emissive: color, emissiveIntensity: 0.1 });

    const set: TrafficLightSet = {
      nsRed: makeBulbMat('#ef4444'),
      nsYellow: makeBulbMat('#facc15'),
      nsGreen: makeBulbMat('#22c55e'),
      ewRed: makeBulbMat('#ef4444'),
      ewYellow: makeBulbMat('#facc15'),
      ewGreen: makeBulbMat('#22c55e'),
    };

    const corners: Array<[number, number, boolean]> = [
      [ix + 7.2, iz + 7.2, true],
      [ix - 7.2, iz - 7.2, false],
    ];
    for (const [cx, cz, nsFace] of corners) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 8), poleMat);
      pole.position.set(cx, 2.6, cz);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.65, 0.65), new THREE.MeshStandardMaterial({ color: '#0f172a' }));
      box.position.set(cx, 5.1, cz);
      group.add(pole, box);

      const mats = nsFace ? [set.nsRed, set.nsYellow, set.nsGreen] : [set.ewRed, set.ewYellow, set.ewGreen];
      for (let i = 0; i < 3; i++) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mats[i]);
        bulb.position.set(cx, 5.55 - i * 0.45, cz + (nsFace ? -0.35 : 0.35));
        group.add(bulb);
      }
    }
    trafficLights.push(set);
  };
  for (const [ix, iz] of [
    [-21, -21], [21, -21], [-21, 21], [21, 21],
    [-63, -68], [63, -68], [-63, 68], [63, 68],
  ]) {
    addTrafficLight(ix, iz);
  }

  // City Parking Plaza markings at (92, 0)
  const parkingPad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.08, 26), roadMat);
  parkingPad.position.set(92, 0.015, 0);
  group.add(parkingPad);
  for (let i = -3; i <= 3; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 5.5), stripeMat);
    line.position.set(92 + i * 3.8, 0.06, -8);
    group.add(line);
    const line2 = line.clone();
    line2.position.z = 8;
    group.add(line2);
  }

  // Central Bus Station canopy at (0, 92)
  const busPad = new THREE.Mesh(new THREE.BoxGeometry(32, 0.1, 18), sidewalkMat);
  busPad.position.set(0, 0.02, 92);
  group.add(busPad);
  const busRoof = new THREE.Mesh(new THREE.BoxGeometry(24, 0.4, 9), new THREE.MeshStandardMaterial({ color: '#4f46e5', roughness: 0.45 }));
  busRoof.position.set(0, 4.4, 94);
  group.add(busRoof);
  for (const px of [-10, 0, 10]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 4.3, 8), steelMat);
    p.position.set(px, 2.2, 94);
    group.add(p);
  }

  // Football Field & Basketball Court (Central Park)
  const field = new THREE.Mesh(
    new THREE.BoxGeometry(FOOTBALL_FIELD.width, 0.07, FOOTBALL_FIELD.depth),
    new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 })
  );
  field.position.set(FOOTBALL_FIELD.centerX, 0.03, FOOTBALL_FIELD.centerZ);
  field.receiveShadow = true;
  group.add(field);
  const centerLine = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, FOOTBALL_FIELD.depth - 0.6), stripeMat);
  centerLine.position.set(FOOTBALL_FIELD.centerX, 0.075, FOOTBALL_FIELD.centerZ);
  group.add(centerLine);
  const goalMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.5, roughness: 0.35 });
  for (const side of [-1, 1]) {
    const gx = FOOTBALL_FIELD.centerX + side * (FOOTBALL_FIELD.width / 2 - 0.5);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 5.2), goalMat);
    bar.position.set(gx, 2.2, FOOTBALL_FIELD.centerZ);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.18), goalMat);
    p1.position.set(gx, 1.1, FOOTBALL_FIELD.centerZ - 2.5);
    const p2 = p1.clone();
    p2.position.z = FOOTBALL_FIELD.centerZ + 2.5;
    group.add(bar, p1, p2);
  }

  const court = new THREE.Mesh(
    new THREE.BoxGeometry(BASKETBALL_COURT.width, 0.07, BASKETBALL_COURT.depth),
    new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 })
  );
  court.position.set(BASKETBALL_COURT.centerX, 0.03, BASKETBALL_COURT.centerZ);
  court.receiveShadow = true;
  group.add(court);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.6, 10), steelMat);
  pole.position.set(BASKETBALL_COURT.hoopX, 1.8, BASKETBALL_COURT.hoopZ - 0.8);
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 0.12), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }));
  board.position.set(BASKETBALL_COURT.hoopX, 3.55, BASKETBALL_COURT.hoopZ - 0.55);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 8, 20), new THREE.MeshStandardMaterial({ color: '#ea580c', metalness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(BASKETBALL_COURT.hoopX, BASKETBALL_COURT.hoopY, BASKETBALL_COURT.hoopZ);
  group.add(pole, board, rim);

  // Subtle landmark ground rings & floating signs
  for (const lm of CITY_LANDMARKS) {
    const parent = pickParent(lm.x, lm.z);
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.1, 24),
      new THREE.MeshBasicMaterial({ color: lm.color, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(lm.x, 0.08, lm.z + (lm.id === 'plaza' ? 8 : lm.id === 'police' ? 0 : 6));
    parent.add(pad);

    if (lm.id !== 'police') {
      const sign = makeSignSprite(lm.id.replace(/_/g, ' '), lm.color);
      sign.position.set(lm.x, lm.id === 'apartments' ? 20 : 12, lm.z);
      parent.add(sign);
    }
  }

  // Helper to place real GLB buildings into regional distance-culled chunks
  const placeGLB = async (
    url: string,
    x: number,
    z: number,
    rotY: number,
    opts: { targetHeight?: number; targetLength?: number; collider?: boolean; pad?: number } = {}
  ) => {
    try {
      const { object, size } = await assets.instantiate(url, {
        targetHeight: opts.targetHeight,
        targetLength: opts.targetLength,
        castShadow: Math.hypot(x, z) < 180,
        receiveShadow: true,
      });
      object.position.set(x, 0.04, z);
      object.rotation.y = rotY;
      pickParent(x, z).add(object);

      if (opts.collider) {
        const swap = Math.abs(Math.sin(rotY)) > 0.7;
        const hw = (swap ? size.z : size.x) * 0.5 - (opts.pad ?? 0.4);
        const hd = (swap ? size.x : size.z) * 0.5 - (opts.pad ?? 0.4);
        colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
      }
      return { object, size };
    } catch (err) {
      console.warn('Could not place GLB:', url, err);
      return null;
    }
  };

  // Batch place all city buildings & props
  const placements: Array<Promise<unknown>> = [
    // Downtown skyscrapers
    placeGLB('/models/bldg-com/building-skyscraper-a.glb', -42, -46, 0, { targetHeight: 28, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-b.glb', -54, -46, Math.PI / 2, { targetHeight: 24, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-c.glb', 42, -92, 0, { targetHeight: 30, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-a.glb', -88, 0, Math.PI / 2, { targetHeight: 24, collider: true }),

    // Central Fire Department (-92, 42)
    placeGLB('/models/bldg-ind/building-e.glb', -92, 42, Math.PI / 2, { targetHeight: 10.5, collider: true }),
    placeGLB('/models/vehicles/firetruck.glb', -82, 42, Math.PI / 2, { targetLength: 6.4, collider: true }),
    // Hospital
    placeGLB('/models/bldg-com/building-h.glb', -42, 46, Math.PI, { targetHeight: 13.5, collider: true }),
    // Restaurant
    placeGLB('/models/bldg-com/building-a.glb', 44, 4, -Math.PI / 2, { targetHeight: 10.5, collider: true }),
    placeGLB('/models/bldg-com/detail-awning-wide.glb', 35.5, 4, -Math.PI / 2, { targetHeight: 3.5 }),
    placeGLB('/models/bldg-com/detail-parasol-a.glb', 34, 8, 0, { targetHeight: 3.0 }),
    placeGLB('/models/bldg-com/detail-parasol-a.glb', 34, -1, 0.5, { targetHeight: 3.0 }),
    // Supermarket
    placeGLB('/models/bldg-com/building-b.glb', 46, -46, 0, { targetHeight: 10.5, collider: true }),
    placeGLB('/models/market/shelf-boxes.glb', 38, -36, 0, { targetHeight: 2.3, collider: true }),
    placeGLB('/models/market/display-fruit.glb', 43, -36, 0, { targetHeight: 1.4 }),
    placeGLB('/models/market/display-bread.glb', 47, -36, 0, { targetHeight: 1.9 }),
    placeGLB('/models/market/freezer.glb', 50, -39, -Math.PI / 2, { targetHeight: 2.3 }),
    placeGLB('/models/market/cash-register.glb', 36, -32, Math.PI, { targetHeight: 1.25 }),
    // Car Dealership
    placeGLB('/models/bldg-com/building-d.glb', 44, 48, Math.PI, { targetHeight: 10.5, collider: true }),
    // Gas Station
    placeGLB('/models/bldg-ind/building-e.glb', 0, 50, Math.PI, { targetHeight: 7.5, collider: true }),
    placeGLB('/models/bldg-ind/detail-tank.glb', -11, 46, 0, { targetHeight: 5.5, collider: true }),
    // Express Depot
    placeGLB('/models/bldg-ind/building-a.glb', 86, -46, 0, { targetHeight: 11, collider: true }),
    // Construction Site
    placeGLB('/models/bldg-ind/building-j.glb', 92, 46, -Math.PI / 2, { targetHeight: 14, collider: true }),
    placeGLB('/models/bldg-ind/chimney-large.glb', 96, 36, 0, { targetHeight: 16, collider: true }),
    placeGLB('/models/props/construction-barrier.glb', 74, 34, 0, { targetHeight: 1.2 }),
    placeGLB('/models/props/construction-barrier.glb', 80, 34, 0, { targetHeight: 1.2 }),
    placeGLB('/models/props/construction-light.glb', 77, 46, 0, { targetHeight: 3.6 }),

    // Residential Neighborhood
    placeGLB('/models/bldg-sub/building-type-a.glb', -82, -46, 0, { targetHeight: 8.5, collider: true }),
    placeGLB('/models/bldg-sub/building-type-c.glb', -96, -46, Math.PI / 2, { targetHeight: 8.5, collider: true }),
    placeGLB('/models/bldg-sub/building-type-f.glb', -82, -32, Math.PI, { targetHeight: 8.5, collider: true }),
    placeGLB('/models/bldg-sub/building-type-h.glb', -96, -32, Math.PI, { targetHeight: 8.2, collider: true }),

    // Apartment courtyard showcase & park benches
    placeGLB('/models/furniture/bedDouble.glb', -32, -40, 0, { targetHeight: 1.1 }),
    placeGLB('/models/furniture/desk.glb', -32, -36, Math.PI / 2, { targetHeight: 1.0 }),
    placeGLB('/models/furniture/chairModernCushion.glb', -34, -36, Math.PI / 2, { targetHeight: 1.05 }),
    placeGLB('/models/furniture/bench.glb', -9, -46, 0, { targetHeight: 0.9 }),
    placeGLB('/models/furniture/bench.glb', 9, -46, Math.PI, { targetHeight: 0.9 }),
    placeGLB('/models/furniture/bench.glb', -9, 9, Math.PI / 4, { targetHeight: 0.9 }),
    placeGLB('/models/furniture/bench.glb', 9, 9, -Math.PI / 4, { targetHeight: 0.9 }),

    // Outer perimeter skyscrapers
    placeGLB('/models/bldg-com/building-skyscraper-c.glb', 0, -108, 0, { targetHeight: 34, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-a.glb', -54, -106, 0, { targetHeight: 28, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-b.glb', 84, -98, Math.PI / 2, { targetHeight: 27, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-a.glb', 88, 98, 0, { targetHeight: 25, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-b.glb', -42, 98, 0, { targetHeight: 26, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-c.glb', 16, 102, Math.PI, { targetHeight: 32, collider: true }),

    // Grand Train Station building (178, 0)
    placeGLB('/models/bldg-com/building-h.glb', 176, 0, -Math.PI / 2, { targetHeight: 14, collider: true }),
    placeGLB('/models/bldg-com/detail-awning-wide.glb', 182, 0, -Math.PI / 2, { targetHeight: 4 }),

    // Metro University Campus (-120, -240)
    placeGLB('/models/bldg-com/building-f.glb', -120, -245, 0, { targetHeight: 15, collider: true }),
    placeGLB('/models/bldg-com/building-a.glb', -144, -238, Math.PI / 2, { targetHeight: 12, collider: true }),
    placeGLB('/models/bldg-com/building-d.glb', -96, -238, -Math.PI / 2, { targetHeight: 12, collider: true }),

    // Private Houses Villa Estate (-335, -125)
    placeGLB('/models/bldg-sub/building-type-a.glb', -318, -110, 0, { targetHeight: 9.5, collider: true }),
    placeGLB('/models/bldg-sub/building-type-c.glb', -352, -110, Math.PI, { targetHeight: 9.5, collider: true }),
    placeGLB('/models/bldg-sub/building-type-f.glb', -318, -142, 0, { targetHeight: 9.5, collider: true }),
    placeGLB('/models/bldg-sub/building-type-h.glb', -352, -142, Math.PI, { targetHeight: 9.5, collider: true }),

    // Pinewood Forest NW (-335, -315)
    placeGLB('/models/bldg-sub/tree-large.glb', -310, -295, 0.2, { targetHeight: 14 }),
    placeGLB('/models/bldg-sub/tree-large.glb', -340, -305, 1.1, { targetHeight: 15 }),
    placeGLB('/models/bldg-sub/tree-large.glb', -362, -325, 2.0, { targetHeight: 13 }),
    placeGLB('/models/bldg-sub/tree-small.glb', -324, -335, 0.5, { targetHeight: 9.5 }),
    placeGLB('/models/bldg-sub/tree-large.glb', -355, -288, 1.7, { targetHeight: 14.5 }),
    placeGLB('/models/bldg-sub/tree-small.glb', -305, -328, 2.4, { targetHeight: 10 }),

    // North Heights, Grand Mall, West Factory, East Arena, South Highway, Airport, Beach, Port, Hills, Speedway, Ranch
    placeGLB('/models/bldg-sub/building-type-a.glb', -142, -142, 0, { targetHeight: 9, collider: true }),
    placeGLB('/models/bldg-sub/building-type-c.glb', -116, -152, Math.PI / 2, { targetHeight: 9, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-a.glb', 152, -152, 0, { targetHeight: 30, collider: true }),
    placeGLB('/models/bldg-com/building-b.glb', 136, -140, Math.PI, { targetHeight: 13, collider: true }),
    placeGLB('/models/bldg-com/building-d.glb', 164, -138, -Math.PI / 2, { targetHeight: 12, collider: true }),
    placeGLB('/models/bldg-ind/building-a.glb', -154, 42, Math.PI / 2, { targetHeight: 13, collider: true }),
    placeGLB('/models/bldg-ind/building-e.glb', -154, 62, 0, { targetHeight: 9, collider: true }),
    placeGLB('/models/bldg-ind/chimney-large.glb', -168, 46, 0, { targetHeight: 20, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-b.glb', 168, 132, 0, { targetHeight: 29, collider: true }),
    placeGLB('/models/bldg-com/building-f.glb', 152, 88, -Math.PI / 2, { targetHeight: 12, collider: true }),
    placeGLB('/models/bldg-ind/building-e.glb', 0, 156, Math.PI, { targetHeight: 8.5, collider: true }),
    placeGLB('/models/bldg-com/building-a.glb', 32, 156, Math.PI, { targetHeight: 11, collider: true }),
    placeGLB('/models/bldg-com/building-h.glb', -24, -252, 0, { targetHeight: 16, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-a.glb', 26, -248, 0, { targetHeight: 28, collider: true }),
    placeGLB('/models/bldg-ind/building-a.glb', -62, -252, 0, { targetHeight: 12, collider: true }),
    placeGLB('/models/bldg-com/detail-parasol-a.glb', -32, 268, 0, { targetHeight: 3.4 }),
    placeGLB('/models/bldg-com/detail-parasol-a.glb', 16, 268, 1.1, { targetHeight: 3.4 }),
    placeGLB('/models/bldg-com/building-a.glb', -54, 244, Math.PI, { targetHeight: 10, collider: true }),
    placeGLB('/models/bldg-com/building-b.glb', 54, 244, Math.PI, { targetHeight: 11, collider: true }),
    placeGLB('/models/bldg-ind/building-a.glb', 262, -28, -Math.PI / 2, { targetHeight: 14, collider: true }),
    placeGLB('/models/bldg-ind/chimney-large.glb', 285, -18, 0, { targetHeight: 22, collider: true }),
    placeGLB('/models/bldg-sub/building-type-c.glb', -268, -4, Math.PI / 2, { targetHeight: 9.5, collider: true }),
    placeGLB('/models/bldg-com/building-d.glb', 248, -242, -Math.PI / 4, { targetHeight: 12, collider: true }),
    placeGLB('/models/bldg-com/building-skyscraper-b.glb', 274, -222, 0, { targetHeight: 26, collider: true }),
    placeGLB('/models/bldg-sub/building-type-a.glb', -246, 246, 0.2, { targetHeight: 9, collider: true }),
    placeGLB('/models/bldg-sub/building-type-f.glb', -274, 236, Math.PI / 2, { targetHeight: 9, collider: true }),
  ];

  // Street lamps along inner & mid rings
  const lampPositions: Array<[number, number, number]> = [
    [-14, -14, 0], [14, -14, Math.PI / 2], [-14, 14, -Math.PI / 2], [14, 14, Math.PI],
    [-28, -28, 0], [28, -28, 0], [-28, 28, Math.PI], [28, 28, Math.PI],
    [-28, -56, 0], [28, -56, Math.PI], [-56, -28, Math.PI / 2], [56, -28, -Math.PI / 2],
  ];
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.2 });
  for (const [lx, lz, lrot] of lampPositions) {
    placements.push(placeGLB('/models/props/light-curved.glb', lx, lz, lrot, { targetHeight: 6.2 }));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), bulbMat);
    bulb.position.set(lx, 5.75, lz);
    group.add(bulb);
    lampBulbs.push(bulb);
  }
  // Lean dynamic point light budget (mobile-friendly)
  const plazaLightA = new THREE.PointLight('#ffd27d', 0, 58, 1.5);
  plazaLightA.position.set(0, 8, 0);
  const plazaLightB = new THREE.PointLight('#ffd27d', 0, 48, 1.5);
  plazaLightB.position.set(0, 8, -46);
  group.add(plazaLightA, plazaLightB);
  lampLights.push(plazaLightA, plazaLightB);

  // City trees
  const treeCoords: Array<[number, number, boolean]> = [
    [-10, -34, true], [10, -34, false], [18, -42, true], [18, -54, false],
    [-12, -10, false], [12, -10, false], [-32, -18, true], [32, -16, true],
    [-54, 14, true], [54, 14, false], [-74, -22, true], [74, -18, false],
    [-172, 138, true], [-138, 164, false], [-122, 148, true],
    [0, -162, true], [-255, -26, true], [-276, 18, true],
  ];
  for (const [tx, tz, big] of treeCoords) {
    placements.push(
      placeGLB(big ? '/models/bldg-sub/tree-large.glb' : '/models/bldg-sub/tree-small.glb', tx, tz, Math.random() * Math.PI * 2, {
        targetHeight: big ? 8.2 : 5.4,
      })
    );
  }

  // Ambient Traffic + Public Transport Buses across inner, mid, and highway rings
  const trafficModels: Array<{ url: string; t: number; speed: number; lane: number; ringHalf: number; color: string; isBus?: boolean }> = [
    { url: '/models/vehicles/sedan.glb', t: 0.05, speed: 9.5, lane: 1, ringHalf: 21, color: '#2563eb' },
    { url: '/models/vehicles/taxi.glb', t: 0.28, speed: 10.5, lane: 1, ringHalf: 21, color: '#facc15' },
    { url: '/models/vehicles/suv.glb', t: 0.52, speed: 8.8, lane: -1, ringHalf: 21, color: '#10b981' },
    { url: '/models/vehicles/police.glb', t: 0.89, speed: 11.4, lane: -1, ringHalf: 21, color: '#0f172a' },
    { url: '/models/vehicles/van.glb', t: 0.14, speed: 11.0, lane: 1, ringHalf: 68, color: '#4f46e5', isBus: true },
    { url: '/models/vehicles/sedan.glb', t: 0.42, speed: 13.0, lane: -1, ringHalf: 68, color: '#ef4444' },
    { url: '/models/vehicles/delivery.glb', t: 0.72, speed: 10.2, lane: 1, ringHalf: 68, color: '#f97316' },
    { url: '/models/vehicles/van.glb', t: 0.2, speed: 14.5, lane: -1, ringHalf: 120, color: '#0284c7', isBus: true },
    { url: '/models/vehicles/suv.glb', t: 0.56, speed: 15.2, lane: 1, ringHalf: 120, color: '#8b5cf6' },
    { url: '/models/vehicles/taxi.glb', t: 0.84, speed: 14.0, lane: -1, ringHalf: 120, color: '#facc15' },
    { url: '/models/vehicles/sedan.glb', t: 0.12, speed: 18.0, lane: 1, ringHalf: 220, color: '#06b6d4' },
    { url: '/models/vehicles/police.glb', t: 0.64, speed: 19.5, lane: -1, ringHalf: 220, color: '#1e3a8a' },
  ];
  for (const tm of trafficModels) {
    placements.push(
      assets
        .instantiate(tm.url, { targetLength: tm.isBus ? 6.8 : 4.6, castShadow: !isSoftwareGl, receiveShadow: true })
        .then(({ object }) => {
          if (tm.isBus) object.scale.multiply(new THREE.Vector3(1.12, 1.35, 1.25));
          const tint = new THREE.Color(tm.color);
          const bodyMats: THREE.MeshStandardMaterial[] = [];
          object.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              if (!m.name.toLowerCase().includes('wheel') && m.material && !Array.isArray(m.material)) {
                const mat = m.material.clone() as THREE.MeshStandardMaterial;
                mat.color.copy(tint);
                mat.roughness = 0.34;
                mat.metalness = 0.32;
                m.material = mat;
                bodyMats.push(mat);
              }
            }
          });
          group.add(object);
          traffic.push({
            mesh: object,
            t: tm.t,
            speed: tm.speed,
            lane: tm.lane,
            ringHalf: tm.ringHalf,
            x: 0,
            z: 0,
            yaw: 0,
            stunTimer: 0,
            baseColor: tint,
            bodyMats,
            isBus: tm.isBus,
          });
        })
        .catch(() => {})
    );
  }

  // Walking AI Citizens with daily sidewalk routines & noise/rain reactions
  const citizenColors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
  const skinColors = ['#fde0c2', '#f1c27d', '#c68642', '#8d5524'];
  const legGeo = new THREE.BoxGeometry(0.18, 0.7, 0.18);
  const armGeo = new THREE.BoxGeometry(0.14, 0.62, 0.14);
  const torsoGeo = new THREE.BoxGeometry(0.46, 0.66, 0.24);
  const headGeo = new THREE.SphereGeometry(0.19, 8, 8);
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });

  const spawnCitizen = (waypoints: Array<{ x: number; z: number }>, idx: number, crossAxis?: 'ns' | 'ew') => {
    const cg = new THREE.Group();
    const shirt = new THREE.MeshStandardMaterial({ color: citizenColors[idx % citizenColors.length], roughness: 0.7 });
    const skin = new THREE.MeshStandardMaterial({ color: skinColors[idx % skinColors.length], roughness: 0.75 });
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.12, 0.35, 0);
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.12, 0.35, 0);
    const torso = new THREE.Mesh(torsoGeo, shirt);
    torso.position.set(0, 1.02, 0);
    const leftArm = new THREE.Mesh(armGeo, shirt);
    leftArm.position.set(-0.32, 1.0, 0);
    const rightArm = new THREE.Mesh(armGeo, shirt);
    rightArm.position.set(0.32, 1.0, 0);
    const head = new THREE.Mesh(headGeo, skin);
    head.position.set(0, 1.56, 0);
    cg.add(leftLeg, rightLeg, torso, leftArm, rightArm, head);
    const start = waypoints[0];
    cg.position.set(start.x, 0.08, start.z);
    group.add(cg);
    citizens.push({
      group: cg,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      x: start.x,
      z: start.z,
      baseSpeed: 1.55 + (idx % 4) * 0.35,
      waypoints,
      wpIdx: 1 % waypoints.length,
      pauseTimer: 0,
      panicTimer: 0,
      panicDirX: 0,
      panicDirZ: 0,
      walkPhase: Math.random() * Math.PI * 2,
      crossAxis,
    });
  };

  // 24 lively citizens walking sidewalks, visiting shops, parks, HQ & crossing roads
  for (let i = 0; i < 6; i++) {
    spawnCitizen(
      [{ x: -12 + i * 2, z: -13 }, { x: 13, z: -13 }, { x: 13, z: 13 }, { x: -13, z: 13 }],
      i
    );
  }
  spawnCitizen([{ x: -30, z: -4 }, { x: -30, z: 16 }, { x: -24, z: 16 }, { x: -24, z: -4 }], 6, 'ns');
  spawnCitizen([{ x: 30, z: -34 }, { x: 50, z: -34 }, { x: 50, z: -28 }, { x: 30, z: -28 }], 7);
  spawnCitizen([{ x: 30, z: -6 }, { x: 30, z: 14 }, { x: 42, z: 14 }, { x: 42, z: -6 }], 8);
  spawnCitizen([{ x: -14, z: -50 }, { x: 14, z: -50 }, { x: 14, z: -64 }, { x: -14, z: -64 }], 9);
  spawnCitizen([{ x: -30, z: -26 }, { x: 30, z: -26 }], 10, 'ew');
  spawnCitizen([{ x: -30, z: 26 }, { x: 30, z: 26 }], 11, 'ew');
  for (let i = 0; i < 6; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    spawnCitizen(
      [{ x: s * 54, z: -56 + i * 16 }, { x: s * 54, z: 56 - i * 10 }, { x: s * 72, z: 56 - i * 10 }],
      12 + i
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = Math.cos(a) * 140;
    const cz = Math.sin(a) * 140;
    spawnCitizen([{ x: cx, z: cz }, { x: cx + 16, z: cz + 12 }, { x: cx - 12, z: cz + 18 }], 18 + i);
  }

  await Promise.all(placements);

  // Rain particle system
  const rainCount = isSoftwareGl ? 320 : 1100;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 90;
    rainPos[i * 3 + 1] = Math.random() * 28;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    color: '#bae6fd',
    size: 0.22,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  group.add(rainPoints);

  const sampleRoadLoop = (t: number, lane: number, ringHalf: number) => {
    const half = ringHalf + lane * 3.1;
    const u = ((t % 1) + 1) % 1;
    const seg = u * 4;
    let x = 0;
    let z = 0;
    let yaw = 0;
    if (seg < 1) {
      x = -half + seg * (half * 2);
      z = -half;
      yaw = Math.PI / 2;
    } else if (seg < 2) {
      x = half;
      z = -half + (seg - 1) * (half * 2);
      yaw = 0;
    } else if (seg < 3) {
      x = half - (seg - 2) * (half * 2);
      z = half;
      yaw = -Math.PI / 2;
    } else {
      x = -half;
      z = half - (seg - 3) * (half * 2);
      yaw = Math.PI;
    }
    return { x, z, yaw: lane < 0 ? yaw + Math.PI : yaw };
  };

  let lightClock = 0;

  const reactToNoise = (nx: number, nz: number, radius = 26) => {
    for (const c of citizens) {
      const dx = c.x - nx;
      const dz = c.z - nz;
      const d = Math.hypot(dx, dz);
      if (d < radius && d > 0.1) {
        c.panicTimer = 2.6 + Math.random() * 1.4;
        c.panicDirX = dx / d;
        c.panicDirZ = dz / d;
        c.pauseTimer = 0;
      }
    }
  };

  const update = (dt: number, timeOfDay: number, weather: 'clear' | 'rain', playerPos: THREE.Vector3) => {
    // Distance-based chunk culling for smooth Android performance across 1280x1280m
    for (const k in chunks) {
      const ch = chunks[k];
      const dist = Math.hypot(playerPos.x - ch.cx, playerPos.z - ch.cz);
      ch.group.visible = dist < ch.maxDist;
    }

    // Cycle traffic lights every 10s (4s green NS, 1s yellow, 4s green EW, 1s yellow)
    lightClock = (lightClock + dt) % 10;
    const nsGreen = lightClock < 4;
    const nsYellow = lightClock >= 4 && lightClock < 5;
    const ewGreen = lightClock >= 5 && lightClock < 9;
    const ewYellow = lightClock >= 9;
    for (const tl of trafficLights) {
      tl.nsGreen.emissiveIntensity = nsGreen ? 2.4 : 0.08;
      tl.nsYellow.emissiveIntensity = nsYellow ? 2.4 : 0.08;
      tl.nsRed.emissiveIntensity = !nsGreen && !nsYellow ? 2.4 : 0.08;
      tl.ewGreen.emissiveIntensity = ewGreen ? 2.4 : 0.08;
      tl.ewYellow.emissiveIntensity = ewYellow ? 2.4 : 0.08;
      tl.ewRed.emissiveIntensity = !ewGreen && !ewYellow ? 2.4 : 0.08;
    }

    // Move ambient traffic + public transport buses
    for (const tc of traffic) {
      if (tc.stunTimer > 0) {
        tc.stunTimer = Math.max(0, tc.stunTimer - dt);
        tc.mesh.rotation.y += dt * 4.5 * (tc.stunTimer > 0.3 ? 1 : 0.3);
        tc.mesh.rotation.z = Math.sin(tc.stunTimer * 18) * 0.14;
        if (tc.stunTimer === 0) {
          tc.mesh.rotation.z = 0;
          for (const mat of tc.bodyMats) mat.color.copy(tc.baseColor);
        }
        continue;
      }
      const dir = tc.lane >= 0 ? 1 : -1;
      const perim = Math.max(120, tc.ringHalf * 8);
      tc.t = (tc.t + (tc.speed * dt * dir) / perim + 1) % 1;
      const p = sampleRoadLoop(tc.t, tc.lane, tc.ringHalf);
      tc.x = p.x;
      tc.z = p.z;
      tc.yaw = p.yaw;
      tc.mesh.position.set(p.x, 0.04, p.z);
      tc.mesh.rotation.set(0, p.yaw, 0);
    }

    // Animate walking AI citizens (only full limb animation when near player)
    const rainBoost = weather === 'rain' ? 1.55 : 1.0;
    for (const c of citizens) {
      const distPlayer = Math.hypot(c.x - playerPos.x, c.z - playerPos.z);
      c.group.visible = distPlayer < 220;
      if (!c.group.visible) continue;

      if (c.panicTimer > 0) {
        c.panicTimer = Math.max(0, c.panicTimer - dt);
        c.x += c.panicDirX * 5.2 * dt;
        c.z += c.panicDirZ * 5.2 * dt;
        c.group.rotation.y = Math.atan2(c.panicDirX, c.panicDirZ);
        c.walkPhase += dt * 14;
      } else if (c.pauseTimer > 0) {
        c.pauseTimer = Math.max(0, c.pauseTimer - dt);
        c.leftLeg.rotation.x *= 0.8;
        c.rightLeg.rotation.x *= 0.8;
        c.leftArm.rotation.x *= 0.8;
        c.rightArm.rotation.x *= 0.8;
        continue;
      } else {
        // Respect traffic light when waiting to cross
        const waitNS = c.crossAxis === 'ns' && !nsGreen && Math.abs(c.z) < 25;
        const waitEW = c.crossAxis === 'ew' && !ewGreen && Math.abs(c.x) < 25;
        if (waitNS || waitEW) continue;

        const target = c.waypoints[c.wpIdx];
        const dx = target.x - c.x;
        const dz = target.z - c.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2) {
          c.wpIdx = (c.wpIdx + 1) % c.waypoints.length;
          c.pauseTimer = weather === 'rain' ? 0.3 : 1.2 + Math.random() * 2.4;
          continue;
        }
        const spd = c.baseSpeed * rainBoost;
        c.x += (dx / dist) * spd * dt;
        c.z += (dz / dist) * spd * dt;
        c.group.rotation.y = Math.atan2(dx, dz);
        c.walkPhase += dt * spd * 4.2;
      }
      c.group.position.set(c.x, 0.08, c.z);
      const sw = Math.sin(c.walkPhase) * 0.55;
      c.leftLeg.rotation.x = sw;
      c.rightLeg.rotation.x = -sw;
      c.leftArm.rotation.x = -sw * 0.8;
      c.rightArm.rotation.x = sw * 0.8;
    }

    // Night streetlamp illumination
    const isNight = timeOfDay < 6.2 || timeOfDay > 19.2;
    const targetLamp = isNight ? 18 : 0;
    bulbMat.emissiveIntensity = isNight ? 1.8 : 0.15;
    for (const l of lampLights) {
      l.intensity = THREE.MathUtils.lerp(l.intensity, targetLamp, Math.min(1, dt * 3));
    }

    // Rain particle update
    rainPoints.visible = weather === 'rain';
    if (weather === 'rain') {
      rainPoints.position.set(playerPos.x, 0, playerPos.z);
      const arr = rainGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < rainCount; i++) {
        arr[i * 3 + 1] -= 26 * dt;
        if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 28;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
  };

  const dispose = () => {
    grassTex.dispose();
    asphaltTex.dispose();
    rainGeo.dispose();
    rainMat.dispose();
  };

  void WORLD_HALF_SIZE;

  return { group, colliders, traffic, lampLights, lampBulbs, rainPoints, update, reactToNoise, dispose };
}
