import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { assets, isSoftwareGl } from './assetManager';
import { BuiltCity, buildCityWorld, CITY_PRELOAD_MODELS } from './cityBuilder';
import { CHARACTER_MODEL_URLS, CharacterRig } from './characterRig';
import { audio } from './audioEngine';
import { net } from './netClient';
import { voiceChat } from './voiceChat';
import {
  ActiveJob,
  GameSettings,
  JobId,
  PlayerActionState,
  PlayerCustomization,
  PlayerNetState,
  PropState,
  RoomSnapshot,
  VehicleState,
} from '../shared/types';
import {
  BASKETBALL_COURT,
  CITY_LANDMARKS,
  DEFAULT_CUSTOMIZATION,
  FOOTBALL_FIELD,
  JOBS,
  RACE_CHECKPOINTS,
  VEHICLE_CATALOG,
  WORLD_HALF_SIZE,
} from '../shared/constants';

export type EngineMode = 'menu' | 'customize' | 'playing';

export interface HudSnapshot {
  speedKmh: number;
  inVehicle: VehicleState | null;
  nearVehicle: VehicleState | null;
  nearProp: PropState | null;
  heldProp: PropState | null;
  nearLandmark: { id: string; nameKey: string; interactLabelKey: string; jobId?: string } | null;
  activeJob: ActiveJob | null;
  jobDist: number | null;
  raceCheckpoint: number;
  playerPos: { x: number; z: number; yaw: number };
  fpsMode: 'first' | 'third';
  ragdolling: boolean;
  crouching: boolean;
  sprinting: boolean;
  contextLost: boolean;
  vehicleHealth: number;
  vehicleWrecked: boolean;
  sirenOn: boolean;
}

interface VehicleEntity {
  state: VehicleState;
  mesh: THREE.Group;
  baseColor: THREE.Color;
  bodyMats: THREE.MeshStandardMaterial[];
  headlights: THREE.SpotLight[];
  headGlow: THREE.Mesh[];
  targetPos: THREE.Vector3;
  fireMesh: THREE.Mesh;
  smokeTimer: number;
  vx: number;
  vz: number;
  damageTilt: number;
  length: number;
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
}

interface VfxParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  grow: number;
}

const PROP_MODEL_MAP: Record<PropState['kind'], { url: string; height: number }> = {
  cart: { url: '/models/market/shopping-cart.glb', height: 1.05 },
  box: { url: '/models/furniture/cardboardBoxClosed.glb', height: 0.55 },
  crate: { url: '/models/vehicles/box.glb', height: 0.72 },
  cone: { url: '/models/props/construction-cone.glb', height: 0.65 },
  barrier: { url: '/models/props/construction-barrier.glb', height: 1.05 },
  pizza: { url: '/models/furniture/cardboardBoxClosed.glb', height: 0.25 },
  football: { url: '', height: 0.44 },
  basketball: { url: '', height: 0.46 },
};

export interface InputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  crouch: boolean;
  steer: number; // -1..1
  throttle: number; // -1..1
}

export class CrazyLifeEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private fog!: THREE.FogExp2;
  private city: BuiltCity | null = null;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  private mode: EngineMode = 'menu';
  private fpsMode: 'first' | 'third' = 'first';
  private settings: GameSettings;
  private onHud: (s: HudSnapshot) => void;
  private onLoadProgress: (pct: number) => void;
  private onReady: () => void;
  private onSoloEvent?: (
    ev:
      | { type: 'job_checkpoint'; step: number; total: number }
      | { type: 'job_complete'; jobId: JobId; pay: number; xp: number }
      | { type: 'activity_score'; kind: 'football_red' | 'football_blue' | 'basketball' | 'race_win' }
  ) => void;
  private soloMode = false;
  private lastJobCheckAt = 0;

  // Player state
  private selfId = '';
  private pos = new THREE.Vector3(0, 0, 8);
  private vel = new THREE.Vector3();
  private yaw = Math.PI;
  private pitch = 0;
  private grounded = true;
  private ragdollTimer = 0;
  private ragdollSpin = 0;
  private emoteId = '';
  private emoteAt = 0;
  private emoteTimer = 0;
  private actionState: PlayerActionState = 'idle';
  private customization: PlayerCustomization = DEFAULT_CUSTOMIZATION;
  private nickname = 'Player';
  private headBob = 0;

  // Input state
  private keys = new Set<string>();
  public touchInput: InputState = { moveX: 0, moveY: 0, sprint: false, crouch: false, steer: 0, throttle: 0 };

  // First-person visible hands & legs rig
  private fpHands = new THREE.Group();
  private fpLeftArm!: THREE.Mesh;
  private fpRightArm!: THREE.Mesh;
  private fpLegs = new THREE.Group();
  private fpLeftLeg!: THREE.Mesh;
  private fpRightLeg!: THREE.Mesh;

  // World entities
  private heroRig = new CharacterRig(false);
  private remotePlayers = new Map<string, { state: PlayerNetState; rig: CharacterRig; target: THREE.Vector3 }>();
  private vehicles = new Map<string, VehicleEntity>();
  private props = new Map<string, { state: PropState; mesh: THREE.Object3D; targetPos: THREE.Vector3 }>();
  private activeJob: ActiveJob | null = null;
  private jobBeacon!: THREE.Group;
  private gpsBeacon!: THREE.Group;
  private raceBeacon!: THREE.Mesh;
  private raceCheckpointIdx = 0;
  private roomTimeOfDay = 11.5;
  private roomWeather: 'clear' | 'rain' = 'clear';
  private currentActivity = 'none';
  private vfxParticles: VfxParticle[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  private smokeGeo = new THREE.SphereGeometry(0.28, 7, 6);
  private sparkMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  private smokeLightMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.6 });
  private smokeDarkMat = new THREE.MeshBasicMaterial({ color: '#334155', transparent: true, opacity: 0.72 });
  private camShake = 0;
  private lastCrashAt = 0;

  // Vehicle driving
  private vehicleId: string | null = null;
  private heldPropId: string | null = null;
  private lastNetSyncAt = 0;
  private lastHudAt = 0;
  private lastGoalAt = 0;
  private menuAngle = 0;
  private contextLost = false;
  private customPreviewYaw = 0;

  // Temp math objects (zero GC in loop)
  private _fwd = new THREE.Vector3();
  private _right = new THREE.Vector3();
  private _tmp = new THREE.Vector3();
  private _skyDay = new THREE.Color('#7ec8f2');
  private _skySunset = new THREE.Color('#f4956b');
  private _skyNight = new THREE.Color('#0f172a');
  private _skyCurr = new THREE.Color();

  constructor(
    container: HTMLElement,
    settings: GameSettings,
    callbacks: {
      onHud: (s: HudSnapshot) => void;
      onLoadProgress: (pct: number) => void;
      onReady: () => void;
      onSoloEvent?: (
        ev:
          | { type: 'job_checkpoint'; step: number; total: number }
          | { type: 'job_complete'; jobId: JobId; pay: number; xp: number }
          | { type: 'activity_score'; kind: 'football_red' | 'football_blue' | 'basketball' | 'race_win' }
      ) => void;
    }
  ) {
    this.container = container;
    this.settings = settings;
    this.onHud = callbacks.onHud;
    this.onLoadProgress = callbacks.onLoadProgress;
    this.onReady = callbacks.onReady;
    this.onSoloEvent = callbacks.onSoloEvent;

    this.initScene();
    this.bindEvents();
    this.bootWorld();
  }

  private initScene() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && this.settings.graphics !== 'LOW',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !isSoftwareGl && this.settings.graphics !== 'LOW';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyGraphicsSettings(this.settings.graphics);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this._skyDay.clone();
    this.fog = new THREE.FogExp2('#89c7eb', 0.0016);
    this.scene.fog = this.fog;

    // Studio environment map for crisp PBR reflections on vehicles & metal
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.12, 1050);

    // 3-point warm/cool lighting rig
    this.hemiLight = new THREE.HemisphereLight('#d8f0ff', '#4b5c43', 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff2d6', 2.0);
    this.keyLight.position.set(55, 80, 42);
    this.keyLight.castShadow = !isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -75;
    this.keyLight.shadow.camera.right = 75;
    this.keyLight.shadow.camera.top = 75;
    this.keyLight.shadow.camera.bottom = -75;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 210;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.04;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#93c5fd', 0.55);
    this.rimLight.position.set(-45, 35, -55);
    this.scene.add(this.rimLight);

    // First-person visible arms/hands
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f1c27d', roughness: 0.72 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.65 });
    const makeArm = (side: number) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.42), sleeveMat);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.12), skinMat);
      hand.position.set(0, 0, -0.25);
      arm.add(hand);
      arm.position.set(side * 0.34, -0.28, -0.44);
      arm.rotation.set(0.18, -side * 0.12, 0);
      return arm;
    };
    this.fpLeftArm = makeArm(-1);
    this.fpRightArm = makeArm(1);
    this.fpHands.add(this.fpLeftArm, this.fpRightArm);
    this.camera.add(this.fpHands);

    // First-person visible legs when looking down
    const pantMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 });
    const makeLeg = (side: number) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.62, 0.16), pantMat);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), shoeMat);
      shoe.position.set(0, -0.31, -0.07);
      leg.add(shoe);
      leg.position.set(side * 0.14, 0.45, 0);
      return leg;
    };
    this.fpLeftLeg = makeLeg(-1);
    this.fpRightLeg = makeLeg(1);
    this.fpLegs.add(this.fpLeftLeg, this.fpRightLeg);
    this.scene.add(this.fpLegs);
    this.scene.add(this.camera);

    // Hero character rig (shown in menu/customize and in 3rd-person cam)
    this.scene.add(this.heroRig.root);
    this.heroRig.root.position.set(0, 0, 8);

    // Job checkpoint beacon
    this.jobBeacon = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.4, 22, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 11;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.9, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    this.jobBeacon.add(beam, ring);
    this.jobBeacon.visible = false;
    this.scene.add(this.jobBeacon);

    // GPS destination navigation beacon (cyan tall pillar)
    this.gpsBeacon = new THREE.Group();
    const gpsBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.2, 46, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: '#06b6d4', transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
    );
    gpsBeam.position.y = 23;
    const gpsRing = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.5, 24),
      new THREE.MeshBasicMaterial({ color: '#22d3ee', side: THREE.DoubleSide })
    );
    gpsRing.rotation.x = -Math.PI / 2;
    gpsRing.position.y = 0.14;
    this.gpsBeacon.add(gpsBeam, gpsRing);
    this.gpsBeacon.visible = false;
    this.scene.add(this.gpsBeacon);

    // Race checkpoint beacon
    this.raceBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.6, 16, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    this.raceBeacon.position.y = 8;
    this.raceBeacon.visible = false;
    this.scene.add(this.raceBeacon);
  }

  private async bootWorld() {
    assets.setMaxAnisotropy(this.renderer.capabilities.getMaxAnisotropy());
    const urls = [...CITY_PRELOAD_MODELS, ...CHARACTER_MODEL_URLS];
    await assets.preload(urls, (pct) => this.onLoadProgress(pct));
    if (this.disposed) return;

    this.city = await buildCityWorld(this.renderer.capabilities.getMaxAnisotropy());
    if (this.disposed) return;
    this.scene.add(this.city.group);

    await this.heroRig.applyCustomization(this.customization);
    this.onLoadProgress(100);
    this.onReady();
    this.clock.getDelta();
    this.tick();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    this.updateAtmosphere(dt);
    this.city?.update(dt, this.roomTimeOfDay, this.roomWeather, this.pos);

    if (this.mode === 'menu') {
      this.menuAngle += dt * 0.22;
      this.heroRig.root.visible = true;
      this.heroRig.root.position.set(0, 0, 8);
      this.heroRig.root.rotation.y = Math.sin(this.menuAngle * 1.4) * 0.4;
      this.heroRig.update(dt, 'emote', 'wave', 0, false);
      this.fpHands.visible = false;
      this.fpLegs.visible = false;

      this.camera.position.set(
        Math.sin(this.menuAngle) * 5.8,
        2.35 + Math.sin(this.menuAngle * 0.6) * 0.25,
        8 + Math.cos(this.menuAngle) * 5.8
      );
      this.camera.lookAt(0, 1.35, 8);
    } else if (this.mode === 'customize') {
      this.heroRig.root.visible = true;
      this.heroRig.root.position.set(0, 0, 8);
      this.heroRig.root.rotation.y = this.customPreviewYaw;
      this.heroRig.update(dt, this.emoteTimer > 0 ? 'emote' : 'idle', this.emoteId, 0, false);
      if (this.emoteTimer > 0) this.emoteTimer -= dt;
      this.fpHands.visible = false;
      this.fpLegs.visible = false;

      this.camera.position.set(0, 1.55, 11.4);
      this.camera.lookAt(0, 1.05, 8);
    } else {
      this.updateGameplay(dt);
    }

    this.updateRemotePlayers(dt);
    this.updateVehicles(dt);
    this.updateProps(dt);
    this.updateVfx(dt);

    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    if (isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private updateAtmosphere(dt: number) {
    const t = this.roomTimeOfDay;
    const isDay = t >= 7 && t <= 17.5;
    const isSunset = (t >= 5.5 && t < 7) || (t > 17.5 && t <= 19.8);
    if (isDay) this._skyCurr.copy(this._skyDay);
    else if (isSunset) this._skyCurr.copy(this._skySunset);
    else this._skyCurr.copy(this._skyNight);

    if (this.roomWeather === 'rain') {
      this._skyCurr.lerp(new THREE.Color('#475569'), 0.55);
    }
    (this.scene.background as THREE.Color).lerp(this._skyCurr, Math.min(1, dt * 1.6));
    this.fog.color.copy(this.scene.background as THREE.Color);

    const sunAngle = ((t - 6) / 12) * Math.PI;
    this.keyLight.position.set(Math.cos(sunAngle) * 85, Math.max(12, Math.sin(sunAngle) * 90), 42);
    this.keyLight.intensity = isDay ? (this.roomWeather === 'rain' ? 1.15 : 2.1) : isSunset ? 1.2 : 0.35;
    this.hemiLight.intensity = isDay ? 0.85 : isSunset ? 0.55 : 0.32;
    audio.setRain(this.mode === 'playing' && this.roomWeather === 'rain');
  }

  private resolveCollisions(x: number, z: number, radius: number): { x: number; z: number; hit: boolean } {
    let nx = THREE.MathUtils.clamp(x, -WORLD_HALF_SIZE + 2, WORLD_HALF_SIZE - 2);
    let nz = THREE.MathUtils.clamp(z, -WORLD_HALF_SIZE + 2, WORLD_HALF_SIZE - 2);
    let hit = nx !== x || nz !== z;

    if (this.city) {
      for (const b of this.city.colliders) {
        const cx = Math.max(b.minX, Math.min(nx, b.maxX));
        const cz = Math.max(b.minZ, Math.min(nz, b.maxZ));
        const dx = nx - cx;
        const dz = nz - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          hit = true;
          const d = Math.sqrt(d2) || 0.001;
          const push = radius - d;
          nx += (dx / d) * push;
          nz += (dz / d) * push;
        }
      }
    }
    return { x: nx, z: nz, hit };
  }

  private updateGameplay(dt: number) {
    // Check if driving a vehicle
    if (this.vehicleId) {
      const veh = this.vehicles.get(this.vehicleId);
      if (veh && veh.state.driverId === this.selfId) {
        this.updateDriving(dt, veh);
        this.publishHudAndNet();
        return;
      } else if (veh) {
        // Passenger seat
        const pIdx = veh.state.passengers.indexOf(this.selfId);
        const seatOffset = pIdx % 2 === 0 ? -0.45 : 0.45;
        this.pos.set(
          veh.mesh.position.x + Math.cos(veh.state.yaw) * seatOffset,
          veh.mesh.position.y + 0.55,
          veh.mesh.position.z - Math.sin(veh.state.yaw) * seatOffset
        );
        this.camera.position.set(this.pos.x, this.pos.y + 0.95, this.pos.z);
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.set(this.pitch, veh.state.yaw + Math.PI + this.yaw, 0);
        this.fpHands.visible = false;
        this.fpLegs.visible = false;
        this.heroRig.root.visible = false;
        audio.setEngineSpeed(Math.abs(veh.state.speed), true);
        this.publishHudAndNet();
        return;
      }
    }

    audio.setEngineSpeed(0, false);

    // On-foot inputs (combine keyboard + mobile joystick)
    let ix = this.touchInput.moveX;
    let iy = this.touchInput.moveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy -= 1;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }

    const sprinting = (this.keys.has('ShiftLeft') || this.touchInput.sprint) && iy > 0.1 && !this.touchInput.crouch;
    const crouching = this.keys.has('KeyC') || this.touchInput.crouch;

    if (this.ragdollTimer > 0) {
      this.ragdollTimer -= dt;
      this.ragdollSpin += dt * 7;
      this.vel.multiplyScalar(0.92);
      this.pos.addScaledVector(this.vel, dt);
      const col = this.resolveCollisions(this.pos.x, this.pos.z, 0.5);
      this.pos.x = col.x;
      this.pos.z = col.z;
      this.actionState = 'ragdoll';
      if (this.ragdollTimer <= 0) this.actionState = 'idle';
    } else {
      const speed = crouching ? 3.2 : sprinting ? 9.6 : 5.8;
      this._fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      const moveVec = this._tmp.set(0, 0, 0).addScaledVector(this._fwd, iy).addScaledVector(this._right, ix);
      const targetVx = moveVec.x * speed;
      const targetVz = moveVec.z * speed;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, targetVx, Math.min(1, dt * 11));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, targetVz, Math.min(1, dt * 11));

      // Gravity & jump
      this.vel.y -= 21 * dt;
      this.pos.addScaledVector(this.vel, dt);
      if (this.pos.y <= 0) {
        this.pos.y = 0;
        this.vel.y = 0;
        this.grounded = true;
      }

      const col = this.resolveCollisions(this.pos.x, this.pos.z, 0.45);
      this.pos.x = col.x;
      this.pos.z = col.z;

      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      if (horizSpeed > 0.35 && this.grounded) {
        audio.playStep(sprinting);
        this.headBob += dt * (sprinting ? 13 : 8.5);
        this.emoteTimer = 0;
        this.emoteId = '';
      }

      if (this.emoteTimer > 0) {
        this.emoteTimer -= dt;
        this.actionState = 'emote';
        if (this.emoteTimer <= 0) this.emoteId = '';
      } else if (!this.grounded) {
        this.actionState = 'jump';
      } else if (this.heldPropId) {
        this.actionState = 'carry';
      } else if (crouching) {
        this.actionState = 'crouch';
      } else if (sprinting && horizSpeed > 1) {
        this.actionState = 'sprint';
      } else if (horizSpeed > 0.4) {
        this.actionState = 'walk';
      } else {
        this.actionState = 'idle';
      }

      // Bump physics props when walking into them!
      for (const pr of this.props.values()) {
        if (pr.state.carrierId) continue;
        const dx = pr.state.x - this.pos.x;
        const dz = pr.state.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.95 && horizSpeed > 0.8) {
          const kick = pr.state.kind === 'football' ? 7.5 : pr.state.kind === 'cart' ? 4.2 : 3.4;
          pr.state.vx += (dx / Math.max(0.1, d)) * kick;
          pr.state.vz += (dz / Math.max(0.1, d)) * kick;
          pr.state.vy += pr.state.kind === 'football' ? 2.6 : 1.0;
          audio.playBounce();
          if (!this.soloMode) {
            net.send({
              type: 'prop_impulse',
              propId: pr.state.id,
              x: pr.state.x,
              y: pr.state.y,
              z: pr.state.z,
              vx: pr.state.vx,
              vy: pr.state.vy,
              vz: pr.state.vz,
            });
          }
        }
      }
    }

    // Carry / Push held prop smoothly in front of player
    if (this.heldPropId) {
      const held = this.props.get(this.heldPropId);
      if (held) {
        const dist = held.state.kind === 'cart' ? 1.55 : 1.05;
        const hy = held.state.kind === 'cart' ? 0.04 : 1.05;
        held.state.x = this.pos.x - Math.sin(this.yaw) * dist;
        held.state.z = this.pos.z - Math.cos(this.yaw) * dist;
        held.state.y = this.pos.y + hy;
        held.state.ry = this.yaw;
      }
    }

    // Check active job checkpoint proximity
    if (this.activeJob) {
      this.jobBeacon.visible = true;
      this.jobBeacon.position.set(this.activeJob.dropoff.x, 0, this.activeJob.dropoff.z);
      const d = Math.hypot(this.pos.x - this.activeJob.dropoff.x, this.pos.z - this.activeJob.dropoff.z);
      if (d < 5.5 && performance.now() - this.lastJobCheckAt > 900) {
        this.lastJobCheckAt = performance.now();
        this.advanceActiveJob(this.pos.x, this.pos.z);
      }
    } else {
      this.jobBeacon.visible = false;
    }

    // Camera positioning (First-Person vs Third-Person; automatically show 3rd-person while emoting so player sees waving/dancing!)
    const showEmoteCam = this.emoteTimer > 0 || this.ragdollTimer > 0;
    const eyeH = crouching ? 1.15 : this.ragdollTimer > 0 ? 0.65 : 1.62;
    const bob = Math.sin(this.headBob) * 0.045;
    if (this.fpsMode === 'first' && !showEmoteCam) {
      this.heroRig.root.visible = false;
      this.fpHands.visible = this.ragdollTimer <= 0;
      this.fpLegs.visible = this.pitch < -0.55;
      this.camera.position.set(this.pos.x, this.pos.y + eyeH + bob, this.pos.z);
      this.camera.rotation.order = 'YXZ';
      const roll = this.ragdollTimer > 0 ? Math.sin(this.ragdollSpin) * 0.5 : 0;
      this.camera.rotation.set(this.pitch, this.yaw, roll);

      // Animate visible hands & legs
      const swing = Math.sin(this.headBob) * (Math.hypot(this.vel.x, this.vel.z) > 0.4 ? 0.14 : 0.01);
      if (this.heldPropId) {
        this.fpLeftArm.position.set(-0.28, -0.18, -0.56);
        this.fpRightArm.position.set(0.28, -0.18, -0.56);
      } else {
        this.fpLeftArm.position.set(-0.34, -0.28 + swing * 0.4, -0.44);
        this.fpRightArm.position.set(0.34, -0.28 - swing * 0.4, -0.44);
      }
      this.fpLegs.position.set(this.pos.x, this.pos.y, this.pos.z);
      this.fpLegs.rotation.y = this.yaw;
      this.fpLeftLeg.rotation.x = swing * 2.1;
      this.fpRightLeg.rotation.x = -swing * 2.1;
    } else {
      this.fpHands.visible = false;
      this.fpLegs.visible = false;
      this.heroRig.root.visible = true;
      this.heroRig.root.position.set(this.pos.x, this.pos.y, this.pos.z);
      this.heroRig.root.rotation.y = showEmoteCam ? this.yaw : this.yaw + Math.PI;
      this.heroRig.update(dt, this.actionState, this.emoteId, this.ragdollSpin, voiceChat.isEnabled());

      const dist = showEmoteCam ? 4.2 : 4.6;
      const cx = this.pos.x + Math.sin(this.yaw) * dist;
      const cz = this.pos.z + Math.cos(this.yaw) * dist;
      this.camera.position.set(cx, this.pos.y + (showEmoteCam ? 2.1 : 2.5) - this.pitch * 1.4, cz);
      this.camera.lookAt(this.pos.x, this.pos.y + 1.25, this.pos.z);
    }

    this.publishHudAndNet();
  }

  private spawnSparks(x: number, y: number, z: number, count = 10) {
    if (this.vfxParticles.length > 75) return;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.vfxParticles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 14,
        vy: 3.5 + Math.random() * 6.5,
        vz: (Math.random() - 0.5) * 14,
        age: 0,
        life: 0.35 + Math.random() * 0.25,
        grow: -1.4,
      });
    }
  }

  private spawnSmoke(x: number, y: number, z: number, dark: boolean) {
    if (this.vfxParticles.length > 85) return;
    const mat = dark ? this.smokeDarkMat : this.smokeLightMat;
    const m = new THREE.Mesh(this.smokeGeo, mat);
    m.position.set(x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5);
    this.scene.add(m);
    this.vfxParticles.push({
      mesh: m,
      vx: (Math.random() - 0.5) * 1.1,
      vy: 1.8 + Math.random() * 1.6,
      vz: (Math.random() - 0.5) * 1.1,
      age: 0,
      life: 0.85 + Math.random() * 0.55,
      grow: 1.6,
    });
  }

  private updateVfx(dt: number) {
    for (let i = this.vfxParticles.length - 1; i >= 0; i--) {
      const p = this.vfxParticles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        this.vfxParticles.splice(i, 1);
        continue;
      }
      if (p.grow < 0) p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const s = Math.max(0.15, 1 + p.grow * (p.age / p.life));
      p.mesh.scale.setScalar(s);
    }
    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - dt * 2.8);
  }

  private applyVehicleDamage(veh: VehicleEntity, impactSpeed: number, hitX: number, hitZ: number) {
    if (impactSpeed < 4.5) return;
    const dmg = Math.min(68, Math.round((impactSpeed - 2.5) * 3.1));
    const curHp = veh.state.health ?? 100;
    const nextHp = Math.max(0, curHp - dmg);
    veh.state.health = nextHp;
    veh.state.wrecked = nextHp <= 0;
    // Permanent crumpled tilt gets stronger as car breaks down
    veh.damageTilt = ((100 - nextHp) / 100) * 0.14 * (hitX >= veh.state.x ? 1 : -1);

    // Darken/char paint progressively toward soot gray
    const soot = new THREE.Color('#1f2937');
    const charRatio = Math.min(0.88, ((100 - nextHp) / 100) * 0.92);
    const col = veh.baseColor.clone().lerp(soot, charRatio);
    for (const mat of veh.bodyMats) {
      mat.color.copy(col);
      mat.roughness = 0.34 + charRatio * 0.56;
    }

    this.spawnSparks(hitX, 0.9, hitZ, Math.min(18, 6 + Math.round(impactSpeed * 0.6)));
    this.spawnSmoke(hitX, 1.15, hitZ, nextHp < 40);
    this.city?.reactToNoise(hitX, hitZ, 28);
    if (nextHp <= 0) {
      this.spawnSparks(veh.state.x, 1.2, veh.state.z, 20);
      this.spawnSmoke(veh.state.x, 1.5, veh.state.z, true);
      veh.state.speed = 0;
      if (veh.state.sirenOn) {
        veh.state.sirenOn = false;
        if (this.vehicleId === veh.state.id) audio.setSiren(false);
      }
    }
  }

  public repairCurrentVehicle() {
    if (!this.vehicleId) return;
    const v = this.vehicles.get(this.vehicleId);
    if (!v) return;
    v.state.health = 100;
    v.state.wrecked = false;
    v.damageTilt = 0;
    v.fireMesh.visible = false;
    for (const mat of v.bodyMats) {
      mat.color.copy(v.baseColor);
      mat.roughness = 0.34;
    }
    audio.playCash();
  }

  private updateDriving(dt: number, veh: VehicleEntity) {
    const s = veh.state;
    const hp = s.health ?? 100;
    const isWrecked = Boolean(s.wrecked) || hp <= 0;

    let throttle = this.touchInput.throttle;
    let steer = this.touchInput.steer;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    throttle = isWrecked ? 0 : THREE.MathUtils.clamp(throttle, -1, 1);
    steer = THREE.MathUtils.clamp(steer, -1, 1);

    const hpFactor = isWrecked ? 0 : hp < 40 ? 0.58 : hp < 70 ? 0.82 : 1.0;
    const effectiveMax = s.maxSpeed * hpFactor;

    if (throttle > 0.05) {
      s.speed = Math.min(effectiveMax, s.speed + s.accel * hpFactor * throttle * dt);
    } else if (throttle < -0.05) {
      s.speed = Math.max(-12 * hpFactor, s.speed + s.accel * 1.35 * throttle * dt);
    } else {
      s.speed *= Math.pow(isWrecked ? 0.08 : 0.28, dt);
      if (Math.abs(s.speed) < 0.08) s.speed = 0;
    }

    s.steer = THREE.MathUtils.lerp(s.steer, steer, Math.min(1, dt * 8));
    if (Math.abs(s.speed) > 0.25) {
      const turnDir = s.speed >= 0 ? 1 : -1;
      s.yaw += s.steer * 1.95 * turnDir * dt * Math.min(1, Math.abs(s.speed) / 6);
    }

    const nx = s.x + Math.sin(s.yaw) * s.speed * dt;
    const nz = s.z + Math.cos(s.yaw) * s.speed * dt;
    const col = this.resolveCollisions(nx, nz, 1.85);
    const now = performance.now();
    if (col.hit && Math.abs(s.speed) > 4.2 && now - this.lastCrashAt > 260) {
      this.lastCrashAt = now;
      const impact = Math.abs(s.speed);
      audio.playBonk();
      this.camShake = Math.min(0.65, impact * 0.025);
      const hitX = col.x + Math.sin(s.yaw) * 1.9;
      const hitZ = col.z + Math.cos(s.yaw) * 1.9;
      this.applyVehicleDamage(veh, impact, hitX, hitZ);
      s.speed *= -0.35;
    }
    s.x = col.x;
    s.z = col.z;

    // Vehicle-to-Vehicle collisions (player cars & parked vehicles!)
    for (const other of this.vehicles.values()) {
      if (other.state.id === s.id) continue;
      const dx = s.x - other.state.x;
      const dz = s.z - other.state.z;
      const dist = Math.hypot(dx, dz);
      const minDist = (veh.length + other.length) * 0.42;
      if (dist < minDist && dist > 0.001) {
        const nxn = dx / dist;
        const nzn = dz / dist;
        const overlap = minDist - dist;
        s.x += nxn * overlap * 0.55;
        s.z += nzn * overlap * 0.55;
        other.state.x = THREE.MathUtils.clamp(other.state.x - nxn * overlap * 0.45, -WORLD_HALF_SIZE + 3, WORLD_HALF_SIZE - 3);
        other.state.z = THREE.MathUtils.clamp(other.state.z - nzn * overlap * 0.45, -WORLD_HALF_SIZE + 3, WORLD_HALF_SIZE - 3);

        const impact = Math.abs(s.speed);
        if (impact > 4.0 && now - this.lastCrashAt > 260) {
          this.lastCrashAt = now;
          audio.playBonk();
          this.camShake = Math.min(0.8, impact * 0.03);
          const midX = (s.x + other.state.x) * 0.5;
          const midZ = (s.z + other.state.z) * 0.5;
          this.applyVehicleDamage(veh, impact, midX, midZ);
          this.applyVehicleDamage(other, impact * 0.9, midX, midZ);
          other.vx -= nxn * Math.min(18, impact * 0.75);
          other.vz -= nzn * Math.min(18, impact * 0.75);
          other.targetPos.set(other.state.x, 0.04, other.state.z);
          s.speed *= -0.32;
        } else {
          s.speed *= 0.85;
        }
      }
    }

    // Collisions with ambient city traffic cars!
    if (this.city) {
      for (const tc of this.city.traffic) {
        const dx = s.x - tc.x;
        const dz = s.z - tc.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 3.6 && dist > 0.001) {
          const nxn = dx / dist;
          const nzn = dz / dist;
          const overlap = 3.6 - dist;
          s.x += nxn * overlap * 0.8;
          s.z += nzn * overlap * 0.8;
          const impact = Math.max(Math.abs(s.speed), tc.stunTimer > 0 ? 0 : tc.speed * 0.65);
          if (impact > 4.2 && now - this.lastCrashAt > 260) {
            this.lastCrashAt = now;
            audio.playBonk();
            this.camShake = Math.min(0.85, impact * 0.032);
            const midX = (s.x + tc.x) * 0.5;
            const midZ = (s.z + tc.z) * 0.5;
            this.applyVehicleDamage(veh, impact, midX, midZ);
            tc.stunTimer = 2.6;
            const soot = new THREE.Color('#334155');
            for (const mat of tc.bodyMats) mat.color.lerp(soot, 0.6);
            s.speed *= -0.36;
          }
        }
      }
    }

    veh.targetPos.set(s.x, 0.04, s.z);

    // Realistic suspension pitch & roll + crumpled damage tilt
    s.pitch = THREE.MathUtils.lerp(s.pitch, -throttle * 0.035 + veh.damageTilt * 0.5, Math.min(1, dt * 6));
    s.roll = THREE.MathUtils.lerp(s.roll, -s.steer * Math.min(1, Math.abs(s.speed) / 14) * 0.075 + veh.damageTilt, Math.min(1, dt * 6));

    // Funny car-to-prop collisions!
    for (const pr of this.props.values()) {
      if (pr.state.carrierId) continue;
      const dx = pr.state.x - s.x;
      const dz = pr.state.z - s.z;
      if (Math.hypot(dx, dz) < 2.2 && Math.abs(s.speed) > 2) {
        pr.state.vx = Math.sin(s.yaw) * s.speed * 1.25 + (Math.random() - 0.5) * 3;
        pr.state.vz = Math.cos(s.yaw) * s.speed * 1.25 + (Math.random() - 0.5) * 3;
        pr.state.vy = 4.5 + Math.abs(s.speed) * 0.25;
        audio.playBonk();
        if (!this.soloMode) {
          net.send({
            type: 'prop_impulse',
            propId: pr.state.id,
            x: pr.state.x,
            y: pr.state.y,
            z: pr.state.z,
            vx: pr.state.vx,
            vy: pr.state.vy,
            vz: pr.state.vz,
          });
        }
      }
    }

    // Update job beacon & auto-progress from car
    if (this.activeJob) {
      this.jobBeacon.visible = true;
      this.jobBeacon.position.set(this.activeJob.dropoff.x, 0, this.activeJob.dropoff.z);
      if (
        Math.hypot(s.x - this.activeJob.dropoff.x, s.z - this.activeJob.dropoff.z) < 7.5 &&
        performance.now() - this.lastJobCheckAt > 900
      ) {
        this.lastJobCheckAt = performance.now();
        this.advanceActiveJob(s.x, s.z);
      }
    } else {
      this.jobBeacon.visible = false;
    }

    // Race checkpoint progress
    if (this.currentActivity === 'race') {
      const cp = RACE_CHECKPOINTS[this.raceCheckpointIdx % RACE_CHECKPOINTS.length];
      this.raceBeacon.visible = true;
      this.raceBeacon.position.set(cp.x, 8, cp.z);
      if (Math.hypot(s.x - cp.x, s.z - cp.z) < 7.5) {
        this.raceCheckpointIdx += 1;
        audio.playCash();
        if (this.raceCheckpointIdx >= RACE_CHECKPOINTS.length) {
          this.raceCheckpointIdx = 0;
          if (this.soloMode) {
            this.onSoloEvent?.({ type: 'activity_score', kind: 'race_win' });
          } else {
            net.send({ type: 'activity_score', kind: 'race_win' });
          }
        }
      }
    } else {
      this.raceBeacon.visible = false;
    }

    this.pos.set(s.x, 0, s.z);
    this.yaw = s.yaw;
    audio.setEngineSpeed(isWrecked ? 0 : Math.abs(s.speed), !isWrecked);

    this.fpHands.visible = false;
    this.fpLegs.visible = false;
    this.heroRig.root.visible = false;

    const sx = (Math.random() - 0.5) * this.camShake;
    const sy = (Math.random() - 0.5) * this.camShake;
    if (this.fpsMode === 'first') {
      // Driver cockpit first-person view
      this.camera.position.set(
        s.x + Math.sin(s.yaw) * 0.45 + sx,
        1.48 + s.pitch * 0.6 + sy,
        s.z + Math.cos(s.yaw) * 0.45
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.pitch * 0.5, s.yaw + Math.PI, s.roll * 0.7);
    } else {
      const camBack = 7.4;
      this.camera.position.set(
        s.x - Math.sin(s.yaw) * camBack + sx,
        3.5 + sy,
        s.z - Math.cos(s.yaw) * camBack
      );
      this.camera.lookAt(s.x + Math.sin(s.yaw) * 3, 1.2, s.z + Math.cos(s.yaw) * 3);
    }
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 72 + Math.min(14, Math.abs(s.speed) * 0.42), Math.min(1, dt * 5));
    this.camera.updateProjectionMatrix();
  }

  private updateRemotePlayers(dt: number) {
    const othersPos: Array<{ id: string; x: number; z: number }> = [];
    for (const [id, rp] of this.remotePlayers) {
      if (rp.state.vehicleId) {
        rp.rig.root.visible = false;
        continue;
      }
      rp.rig.root.visible = true;
      rp.rig.root.position.lerp(rp.target, Math.min(1, dt * 10));
      rp.rig.root.rotation.y = rp.state.yaw + Math.PI;
      rp.rig.update(dt, rp.state.state, rp.state.emote, rp.state.ragdollSpin, rp.state.speaking);
      othersPos.push({ id, x: rp.state.x, z: rp.state.z });
    }
    if (voiceChat.isEnabled()) {
      voiceChat.updateProximityVolumes({ x: this.pos.x, z: this.pos.z }, othersPos);
    }
  }

  private updateVehicles(dt: number) {
    const isNight = this.roomTimeOfDay < 6.2 || this.roomTimeOfDay > 19.2;
    const t = performance.now() * 0.012;
    for (const v of this.vehicles.values()) {
      const s = v.state;
      // Apply knockback drift to rammed parked vehicles
      if (s.driverId !== this.selfId && (Math.abs(v.vx) > 0.1 || Math.abs(v.vz) > 0.1)) {
        const nx = s.x + v.vx * dt;
        const nz = s.z + v.vz * dt;
        const col = this.resolveCollisions(nx, nz, 1.85);
        s.x = col.x;
        s.z = col.z;
        v.targetPos.set(s.x, 0.04, s.z);
        v.vx *= Math.pow(0.08, dt);
        v.vz *= Math.pow(0.08, dt);
        s.yaw += (v.vx - v.vz) * dt * 0.06;
        if (col.hit && Math.hypot(v.vx, v.vz) > 3.5) {
          this.applyVehicleDamage(v, Math.hypot(v.vx, v.vz), s.x, s.z);
          v.vx *= -0.3;
          v.vz *= -0.3;
        }
      }

      if (s.driverId === this.selfId) {
        v.mesh.position.set(s.x, 0.04, s.z);
        v.mesh.rotation.set(s.pitch, s.yaw, s.roll);
      } else {
        v.mesh.position.lerp(v.targetPos, Math.min(1, dt * 10));
        v.mesh.rotation.set(v.damageTilt * 0.5, THREE.MathUtils.lerp(v.mesh.rotation.y, s.yaw, Math.min(1, dt * 10)), v.damageTilt);
      }

      // Emit rising smoke wisps & flickering fire on damaged/wrecked cars!
      const hp = s.health ?? 100;
      if (hp < 65) {
        v.smokeTimer -= dt;
        if (v.smokeTimer <= 0) {
          v.smokeTimer = hp <= 0 ? 0.11 : hp < 35 ? 0.18 : 0.38;
          const hoodX = s.x + Math.sin(s.yaw) * (v.length * 0.32);
          const hoodZ = s.z + Math.cos(s.yaw) * (v.length * 0.32);
          this.spawnSmoke(hoodX, 1.15, hoodZ, hp < 35);
        }
      }
      const burning = hp <= 28 || Boolean(s.wrecked);
      v.fireMesh.visible = burning;
      if (burning) {
        const flick = 0.8 + Math.sin(t * 2.4 + s.x) * 0.28 + Math.cos(t * 3.1) * 0.16;
        v.fireMesh.scale.set(flick, flick * (hp <= 0 ? 1.35 : 0.9), flick);
      }

      const lit = !s.wrecked && (s.lightsOn || (isNight && s.driverId !== null));
      for (const hl of v.headlights) hl.intensity = lit ? 14 : 0;
      for (const g of v.headGlow) g.visible = lit;

      // Flashing Red/Blue Emergency Police Lightbar
      if (v.sirenRed && v.sirenBlue) {
        const flashing = Boolean(s.sirenOn) && !s.wrecked;
        const rMat = v.sirenRed.material as THREE.MeshStandardMaterial;
        const bMat = v.sirenBlue.material as THREE.MeshStandardMaterial;
        if (flashing) {
          const pulse = Math.floor(t * 0.9) % 2 === 0;
          rMat.emissiveIntensity = pulse ? 3.5 : 0.12;
          bMat.emissiveIntensity = !pulse ? 3.5 : 0.12;
        } else {
          rMat.emissiveIntensity = 0.25;
          bMat.emissiveIntensity = 0.25;
        }
      }
    }
  }

  private updateProps(dt: number) {
    for (const pr of this.props.values()) {
      const s = pr.state;
      if (!s.carrierId) {
        // Simple bouncy physics integration
        if (Math.abs(s.vx) > 0.05 || Math.abs(s.vz) > 0.05 || s.y > 0.36 || s.vy !== 0) {
          s.vy -= 18 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.z += s.vz * dt;
          s.rx += s.vz * dt * 0.4;
          s.rz -= s.vx * dt * 0.4;

          if (s.y < 0.35 && (s.kind === 'football' || s.kind === 'basketball')) {
            s.y = 0.35;
            if (Math.abs(s.vy) > 1.8) {
              s.vy = -s.vy * 0.62;
              audio.playBounce();
            } else {
              s.vy = 0;
            }
          } else if (s.y < 0.04) {
            s.y = 0.04;
            s.vy = Math.abs(s.vy) > 2.2 ? -s.vy * 0.35 : 0;
          }
          s.vx *= Math.pow(0.25, dt);
          s.vz *= Math.pow(0.25, dt);
          s.x = THREE.MathUtils.clamp(s.x, -WORLD_HALF_SIZE + 2, WORLD_HALF_SIZE - 2);
          s.z = THREE.MathUtils.clamp(s.z, -WORLD_HALF_SIZE + 2, WORLD_HALF_SIZE - 2);

          // Football Goal detection!
          if (s.kind === 'football' && performance.now() - this.lastGoalAt > 3000) {
            const inZ = Math.abs(s.z - FOOTBALL_FIELD.centerZ) < 2.7;
            if (inZ && s.x > FOOTBALL_FIELD.centerX + FOOTBALL_FIELD.width / 2 - 1.2) {
              this.lastGoalAt = performance.now();
              if (this.soloMode) this.onSoloEvent?.({ type: 'activity_score', kind: 'football_red' });
              else net.send({ type: 'activity_score', kind: 'football_red' });
              s.x = FOOTBALL_FIELD.centerX;
              s.z = FOOTBALL_FIELD.centerZ;
              s.vx = s.vz = 0;
            } else if (inZ && s.x < FOOTBALL_FIELD.centerX - FOOTBALL_FIELD.width / 2 + 1.2) {
              this.lastGoalAt = performance.now();
              if (this.soloMode) this.onSoloEvent?.({ type: 'activity_score', kind: 'football_blue' });
              else net.send({ type: 'activity_score', kind: 'football_blue' });
              s.x = FOOTBALL_FIELD.centerX;
              s.z = FOOTBALL_FIELD.centerZ;
              s.vx = s.vz = 0;
            }
          }

          // Basketball hoop score detection!
          if (s.kind === 'basketball' && performance.now() - this.lastGoalAt > 2500) {
            const dh = Math.hypot(s.x - BASKETBALL_COURT.hoopX, s.z - BASKETBALL_COURT.hoopZ);
            if (dh < 0.75 && Math.abs(s.y - BASKETBALL_COURT.hoopY) < 0.65) {
              this.lastGoalAt = performance.now();
              audio.playCash();
              if (this.soloMode) this.onSoloEvent?.({ type: 'activity_score', kind: 'basketball' });
              else net.send({ type: 'activity_score', kind: 'basketball' });
            }
          }
        }
      }
      pr.mesh.position.set(s.x, s.y, s.z);
      pr.mesh.rotation.set(s.rx, s.ry, s.rz);
    }
  }

  private publishHudAndNet() {
    const now = performance.now();
    if (!this.soloMode && now - this.lastNetSyncAt > 65 && this.selfId) {
      this.lastNetSyncAt = now;
      if (this.vehicleId) {
        const veh = this.vehicles.get(this.vehicleId);
        if (veh && veh.state.driverId === this.selfId) {
          const s = veh.state;
          net.send({
            type: 'vehicle_update',
            vehicleId: s.id,
            x: s.x,
            y: s.y,
            z: s.z,
            yaw: s.yaw,
            pitch: s.pitch,
            roll: s.roll,
            speed: s.speed,
            steer: s.steer,
            lightsOn: s.lightsOn,
            doorOpen: s.doorOpen,
            sirenOn: Boolean(s.sirenOn),
          });
        }
      } else {
        net.send({
          type: 'player_update',
          x: this.pos.x,
          y: this.pos.y,
          z: this.pos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          vx: this.vel.x,
          vy: this.vel.y,
          vz: this.vel.z,
          state: this.actionState,
          emote: this.emoteId,
          emoteAt: this.emoteAt,
          ragdollSpin: this.ragdollSpin,
        });
      }
    }

    if (now - this.lastHudAt > 110) {
      this.lastHudAt = now;
      const inVehicle = this.vehicleId ? this.vehicles.get(this.vehicleId)?.state ?? null : null;
      const nearVehicle = !inVehicle ? this.findNearestVehicle(4.2) : null;
      const nearProp = !this.heldPropId && !inVehicle ? this.findNearestProp(3.0) : null;
      const heldProp = this.heldPropId ? this.props.get(this.heldPropId)?.state ?? null : null;
      const nearLm = this.findNearestLandmark(12);
      const jobDist = this.activeJob
        ? Math.round(Math.hypot(this.pos.x - this.activeJob.dropoff.x, this.pos.z - this.activeJob.dropoff.z))
        : null;

      this.onHud({
        speedKmh: inVehicle ? Math.round(Math.abs(inVehicle.speed) * 3.6) : 0,
        inVehicle,
        nearVehicle,
        nearProp,
        heldProp,
        nearLandmark: nearLm
          ? { id: nearLm.id, nameKey: nearLm.nameKey, interactLabelKey: nearLm.interactLabelKey, jobId: nearLm.jobId }
          : null,
        activeJob: this.activeJob,
        jobDist,
        raceCheckpoint: this.raceCheckpointIdx,
        playerPos: { x: this.pos.x, z: this.pos.z, yaw: this.yaw },
        fpsMode: this.fpsMode,
        ragdolling: this.ragdollTimer > 0,
        crouching: this.actionState === 'crouch',
        sprinting: this.actionState === 'sprint',
        contextLost: this.contextLost,
        vehicleHealth: inVehicle ? (inVehicle.health ?? 100) : 100,
        vehicleWrecked: Boolean(inVehicle?.wrecked) || (inVehicle ? (inVehicle.health ?? 100) <= 0 : false),
        sirenOn: Boolean(inVehicle?.sirenOn),
      });
    }
  }

  private findNearestVehicle(maxDist: number): VehicleState | null {
    let best: VehicleState | null = null;
    let bd = maxDist;
    for (const v of this.vehicles.values()) {
      const d = Math.hypot(v.state.x - this.pos.x, v.state.z - this.pos.z);
      if (d < bd) {
        bd = d;
        best = v.state;
      }
    }
    return best;
  }

  private findNearestProp(maxDist: number): PropState | null {
    let best: PropState | null = null;
    let bd = maxDist;
    for (const p of this.props.values()) {
      if (p.state.carrierId) continue;
      const d = Math.hypot(p.state.x - this.pos.x, p.state.z - this.pos.z);
      if (d < bd) {
        bd = d;
        best = p.state;
      }
    }
    return best;
  }

  private findNearestLandmark(maxDist: number) {
    let best = null;
    let bd = maxDist;
    for (const lm of CITY_LANDMARKS) {
      const d = Math.hypot(lm.x - this.pos.x, lm.z - this.pos.z);
      if (d < bd) {
        bd = d;
        best = lm;
      }
    }
    return best;
  }

  // Public actions called from UI / mobile controls
  setMode(mode: EngineMode) {
    this.mode = mode;
    if (mode === 'playing') {
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
    }
  }

  rotatePreview(dx: number) {
    this.customPreviewYaw += dx * 0.012;
  }

  toggleCameraView() {
    this.fpsMode = this.fpsMode === 'first' ? 'third' : 'first';
    audio.playClick();
  }

  applyLookDelta(dx: number, dy: number) {
    const sens = 0.0042 * this.settings.sensitivity;
    const inv = this.settings.invertY ? -1 : 1;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * inv, -1.35, 1.35);
  }

  jump() {
    if (this.vehicleId) return;
    if (this.grounded && this.ragdollTimer <= 0) {
      this.vel.y = 8.4;
      this.grounded = false;
      audio.playJump();
    }
  }

  triggerRagdoll() {
    if (this.vehicleId) return;
    this.ragdollTimer = 2.4;
    this.vel.x = -Math.sin(this.yaw) * 6.5;
    this.vel.z = -Math.cos(this.yaw) * 6.5;
    this.vel.y = 4.2;
    audio.playBonk();
  }

  playEmote(emoteId: string) {
    this.emoteId = emoteId;
    this.emoteAt = Date.now();
    this.emoteTimer = 4.5;
    this.actionState = 'emote';
    audio.playClick();
  }

  private advanceActiveJob(x: number, z: number) {
    if (!this.activeJob) return;
    if (!this.soloMode) {
      net.send({ type: 'job_progress', activeJobId: this.activeJob.id, x, z });
      return;
    }
    const def = JOBS.find((j) => j.id === this.activeJob!.jobId);
    if (!def) return;
    this.activeJob.step += 1;
    if (this.activeJob.step >= this.activeJob.totalSteps) {
      audio.playCash();
      this.onSoloEvent?.({ type: 'job_complete', jobId: def.id, pay: def.basePay, xp: def.xp });
      this.activeJob = null;
      this.jobBeacon.visible = false;
    } else {
      this.activeJob.dropoff = { ...def.targets[this.activeJob.step % def.targets.length] };
      this.onSoloEvent?.({ type: 'job_checkpoint', step: this.activeJob.step, total: this.activeJob.totalSteps });
    }
  }

  interact() {
    if (this.vehicleId) {
      const veh = this.vehicles.get(this.vehicleId);
      if (this.soloMode) {
        if (veh) {
          veh.state.driverId = null;
          veh.state.speed = 0;
          veh.state.passengers = veh.state.passengers.filter((id) => id !== this.selfId);
          this.pos.set(
            THREE.MathUtils.clamp(veh.state.x + Math.cos(veh.state.yaw) * 2.4, -WORLD_HALF_SIZE + 2, WORLD_HALF_SIZE - 2),
            0,
            THREE.MathUtils.clamp(veh.state.z - Math.sin(veh.state.yaw) * 2.4, -WORLD_HALF_SIZE + 2, WORLD_HALF_SIZE - 2)
          );
          this.vel.set(0, 0, 0);
        }
      } else {
        net.send({ type: 'vehicle_exit' });
      }
      this.vehicleId = null;
      audio.setSiren(false);
      audio.playClick();
      return;
    }
    if (this.heldPropId) {
      this.dropOrThrow(false);
      return;
    }
    const veh = this.findNearestVehicle(4.4);
    if (veh) {
      if (this.soloMode) {
        veh.driverId = this.selfId;
      } else {
        net.send({ type: 'vehicle_enter', vehicleId: veh.id });
      }
      this.vehicleId = veh.id;
      audio.setSiren(Boolean(veh.sirenOn) && !veh.wrecked);
      audio.playClick();
      return;
    }
    const pr = this.findNearestProp(3.2);
    if (pr) {
      if (this.soloMode) {
        pr.carrierId = this.selfId;
      } else {
        net.send({ type: 'prop_pickup', propId: pr.id });
      }
      this.heldPropId = pr.id;
      audio.playClick();
      return;
    }
  }

  dropOrThrow(throwIt: boolean) {
    if (!this.heldPropId) return;
    const held = this.props.get(this.heldPropId);
    const id = this.heldPropId;
    this.heldPropId = null;
    if (held) {
      const power = throwIt ? (held.state.kind === 'basketball' ? 12 : 14) : 1.2;
      const vx = -Math.sin(this.yaw) * power;
      const vz = -Math.cos(this.yaw) * power;
      const vy = throwIt ? (held.state.kind === 'basketball' ? 7.8 : 4.2) : 0.8;
      held.state.vx = vx;
      held.state.vy = vy;
      held.state.vz = vz;
      held.state.carrierId = null;
      if (!this.soloMode) {
        net.send({
          type: 'prop_drop',
          propId: id,
          x: held.state.x,
          y: held.state.y,
          z: held.state.z,
          vx,
          vy,
          vz,
          rx: 0,
          ry: this.yaw,
          rz: 0,
        });
      }
      if (throwIt) audio.playJump();
    }
  }

  honk() {
    if (this.vehicleId) {
      audio.playHorn();
      this.city?.reactToNoise(this.pos.x, this.pos.z, 26);
      if (!this.soloMode) net.send({ type: 'vehicle_horn', vehicleId: this.vehicleId });
    }
  }

  toggleSiren() {
    if (!this.vehicleId) return;
    const v = this.vehicles.get(this.vehicleId);
    if (!v || !v.state.type.startsWith('police')) return;
    v.state.sirenOn = !v.state.sirenOn;
    audio.setSiren(Boolean(v.state.sirenOn) && !v.state.wrecked);
    audio.playRadioChirp();
    if (v.state.sirenOn) this.city?.reactToNoise(this.pos.x, this.pos.z, 34);
  }

  setGpsTarget(target: { x: number; z: number } | null) {
    if (!this.gpsBeacon) return;
    if (target) {
      this.gpsBeacon.visible = true;
      this.gpsBeacon.position.set(target.x, 0, target.z);
    } else {
      this.gpsBeacon.visible = false;
    }
  }

  toggleLights() {
    if (this.vehicleId) {
      const v = this.vehicles.get(this.vehicleId);
      if (v) v.state.lightsOn = !v.state.lightsOn;
      audio.playClick();
    }
  }

  teleportTo(x: number, z: number) {
    this.pos.set(x, 0.2, z);
    this.vel.set(0, 0, 0);
    audio.playClick();
  }

  updateSettings(s: GameSettings) {
    this.settings = s;
    audio.setEnabled(s.soundEnabled);
    this.applyGraphicsSettings(s.graphics);
  }

  private applyGraphicsSettings(q: GameSettings['graphics']) {
    if (!this.renderer) return;
    if (isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      return;
    }
    if (q === 'LOW') {
      this.renderer.setPixelRatio(0.85);
      this.renderer.shadowMap.enabled = false;
    } else if (q === 'MEDIUM') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
      this.renderer.shadowMap.enabled = true;
    } else if (q === 'HIGH') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
      this.renderer.shadowMap.enabled = true;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
    }
  }

  setLocalProfile(nickname: string, customization: PlayerCustomization) {
    this.nickname = nickname;
    this.customization = customization;
    this.heroRig.applyCustomization(customization, nickname);
  }

  // Server sync ingestion
  loadRoomSnapshot(snap: RoomSnapshot, selfId: string, solo = false) {
    this.soloMode = solo;
    this.selfId = selfId;
    this.vehicleId = null;
    this.heldPropId = null;
    this.emoteTimer = 0;
    this.emoteId = '';
    this.ragdollTimer = 0;
    this.roomTimeOfDay = snap.timeOfDay;
    this.roomWeather = snap.weather;
    this.currentActivity = snap.activity.type;

    // Clear old entities
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.root);
      rp.rig.dispose();
    }
    this.remotePlayers.clear();
    for (const v of this.vehicles.values()) this.scene.remove(v.mesh);
    this.vehicles.clear();
    for (const p of this.props.values()) this.scene.remove(p.mesh);
    this.props.clear();

    for (const p of snap.players) {
      if (p.id === selfId) {
        this.pos.set(p.x, p.y, p.z);
        this.yaw = p.yaw;
      } else {
        this.addRemotePlayer(p);
      }
    }
    for (const v of snap.vehicles) this.addVehicle(v);
    for (const pr of snap.props) this.addProp(pr);
    this.syncActiveJobs(snap.activeJobs);
  }

  spawnSoloVehicle(vehicleType: VehicleState['type']) {
    const spec = VEHICLE_CATALOG.find((c) => c.type === vehicleType) ?? VEHICLE_CATALOG[0];
    const sx = THREE.MathUtils.clamp(this.pos.x - Math.sin(this.yaw) * 5.2, -WORLD_HALF_SIZE + 8, WORLD_HALF_SIZE - 8);
    const sz = THREE.MathUtils.clamp(this.pos.z - Math.cos(this.yaw) * 5.2, -WORLD_HALF_SIZE + 8, WORLD_HALF_SIZE - 8);
    const veh: VehicleState = {
      id: `solo_veh_${Date.now()}`,
      type: spec.type,
      modelFile: spec.modelFile,
      color: spec.defaultColor,
      x: sx,
      y: 0,
      z: sz,
      yaw: this.yaw + Math.PI,
      pitch: 0,
      roll: 0,
      speed: 0,
      steer: 0,
      lightsOn: false,
      hornAt: 0,
      doorOpen: false,
      driverId: null,
      passengers: [],
      ownerId: this.selfId,
      plate: 'SOLO-1',
      maxSpeed: spec.maxSpeed,
      accel: spec.accel,
      price: spec.price,
    };
    this.addVehicle(veh);
    audio.playClick();
  }

  addRemotePlayer(p: PlayerNetState) {
    if (p.id === this.selfId || this.remotePlayers.has(p.id)) return;
    const rig = new CharacterRig(true);
    rig.root.position.set(p.x, p.y, p.z);
    this.scene.add(rig.root);
    rig.applyCustomization(p.customization, p.nickname, p.color);
    this.remotePlayers.set(p.id, { state: { ...p }, rig, target: new THREE.Vector3(p.x, p.y, p.z) });
  }

  updateRemotePlayer(patch: Partial<PlayerNetState> & { id: string }) {
    if (patch.id === this.selfId) {
      if (patch.vehicleId !== undefined) this.vehicleId = patch.vehicleId;
      if (patch.heldPropId !== undefined) this.heldPropId = patch.heldPropId;
      return;
    }
    const rp = this.remotePlayers.get(patch.id);
    if (!rp) return;
    Object.assign(rp.state, patch);
    rp.target.set(rp.state.x, rp.state.y, rp.state.z);
    if (patch.customization || patch.nickname) {
      rp.rig.applyCustomization(rp.state.customization, rp.state.nickname, rp.state.color);
    }
  }

  removeRemotePlayer(id: string) {
    const rp = this.remotePlayers.get(id);
    if (!rp) return;
    this.scene.remove(rp.rig.root);
    rp.rig.dispose();
    this.remotePlayers.delete(id);
    voiceChat.removePeer(id);
  }

  async addVehicle(v: VehicleState) {
    if (this.vehicles.has(v.id)) return;
    const spec = VEHICLE_CATALOG.find((c) => c.type === v.type) ?? VEHICLE_CATALOG[0];
    const holder = new THREE.Group();
    const headlights: THREE.SpotLight[] = [];
    const headGlow: THREE.Mesh[] = [];

    const bodyMats: THREE.MeshStandardMaterial[] = [];
    const baseColor = new THREE.Color(v.color || spec.defaultColor);

    try {
      const { object } = await assets.instantiate(`/models/vehicles/${v.modelFile}`, {
        targetLength: spec.length,
        castShadow: true,
        receiveShadow: true,
      });
      // Give every vehicle body rich glossy painted PBR color so none appear white/washed out
      object.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          const isWheel = m.name.toLowerCase().includes('wheel');
          if (!isWheel && m.material && !Array.isArray(m.material)) {
            const std = m.material.clone() as THREE.MeshStandardMaterial;
            std.color.copy(baseColor);
            std.roughness = 0.34;
            std.metalness = 0.34;
            std.envMapIntensity = 0.85;
            m.material = std;
            bodyMats.push(std);
          }
        }
      });
      holder.add(object);
    } catch {
      const mat = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.35, metalness: 0.35 });
      bodyMats.push(mat);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 1.4, spec.length),
        mat
      );
      box.position.y = 0.7;
      holder.add(box);
    }

    // Hood fire cone shown only when heavily damaged/wrecked
    const fireMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.95, 7),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.86 })
    );
    fireMesh.position.set(0, 1.28, spec.length * 0.32);
    fireMesh.visible = false;
    holder.add(fireMesh);

    // Headlight glow discs
    const glowMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
    for (const side of [-0.6, 0.6]) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.18, 10), glowMat);
      disc.position.set(side, 0.68, spec.length * 0.49);
      disc.visible = false;
      holder.add(disc);
      headGlow.push(disc);
    }
    if (!isSoftwareGl) {
      const spot = new THREE.SpotLight('#fef3c7', 0, 26, Math.PI / 5, 0.45);
      spot.position.set(0, 0.9, spec.length * 0.45);
      spot.target.position.set(0, 0.2, spec.length * 0.45 + 10);
      holder.add(spot, spot.target);
      headlights.push(spot);
    }

    // Mount flashing red/blue emergency lightbar on all police vehicles
    let sirenRed: THREE.Mesh | undefined;
    let sirenBlue: THREE.Mesh | undefined;
    if (v.type.startsWith('police')) {
      const barY = v.type === 'police_van' ? 2.18 : v.type === 'police_suv' ? 1.98 : v.type === 'police_moto' ? 1.25 : 1.72;
      const barBase = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.08, 0.28),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.6 })
      );
      barBase.position.set(0, barY, 0.08);
      sirenRed = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.14, 0.26),
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.25 })
      );
      sirenRed.position.set(-0.32, barY + 0.08, 0.08);
      sirenBlue = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.14, 0.26),
        new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 0.25 })
      );
      sirenBlue.position.set(0.32, barY + 0.08, 0.08);
      holder.add(barBase, sirenRed, sirenBlue);
    }

    holder.position.set(v.x, 0.04, v.z);
    holder.rotation.y = v.yaw;
    this.scene.add(holder);
    this.vehicles.set(v.id, {
      state: { ...v, health: v.health ?? 100, wrecked: Boolean(v.wrecked), sirenOn: Boolean(v.sirenOn) },
      mesh: holder,
      baseColor,
      bodyMats,
      headlights,
      headGlow,
      targetPos: new THREE.Vector3(v.x, 0.04, v.z),
      fireMesh,
      smokeTimer: 0,
      vx: 0,
      vz: 0,
      damageTilt: 0,
      length: spec.length,
      sirenRed,
      sirenBlue,
    });
  }

  updateVehicle(patch: Partial<VehicleState> & { id: string }) {
    const v = this.vehicles.get(patch.id);
    if (!v) return;
    if (patch.hornAt && patch.hornAt !== v.state.hornAt) {
      audio.playHorn();
    }
    Object.assign(v.state, patch);
    v.targetPos.set(v.state.x, 0.04, v.state.z);
  }

  async addProp(p: PropState) {
    if (this.props.has(p.id)) return;
    const def = PROP_MODEL_MAP[p.kind];
    let mesh: THREE.Object3D;
    if (p.kind === 'football') {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 14, 12),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 })
      );
    } else if (p.kind === 'basketball') {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 14, 12),
        new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.58 })
      );
    } else {
      try {
        const inst = await assets.instantiate(def.url, { targetHeight: def.height, castShadow: true, receiveShadow: true });
        mesh = inst.object;
      } catch {
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.6, 0.6, 0.6),
          new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.7 })
        );
      }
    }
    mesh.position.set(p.x, p.y, p.z);
    this.scene.add(mesh);
    this.props.set(p.id, { state: { ...p }, mesh, targetPos: new THREE.Vector3(p.x, p.y, p.z) });
  }

  updateProp(p: PropState) {
    const ex = this.props.get(p.id);
    if (!ex) {
      this.addProp(p);
      return;
    }
    if (p.carrierId === this.selfId) return;
    ex.state = { ...p };
    ex.targetPos.set(p.x, p.y, p.z);
  }

  syncActiveJobs(jobs: ActiveJob[]) {
    this.activeJob = jobs.find((j) => j.ownerId === this.selfId || j.coopPartnerIds.includes(this.selfId)) ?? null;
  }

  setRoomEnv(timeOfDay?: number, weather?: 'clear' | 'rain', activityType?: string) {
    if (timeOfDay !== undefined) this.roomTimeOfDay = timeOfDay;
    if (weather !== undefined) this.roomWeather = weather;
    if (activityType !== undefined) {
      this.currentActivity = activityType;
      if (activityType === 'race') this.raceCheckpointIdx = 0;
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
    this.keys.add(e.code);
    if (this.mode !== 'playing') return;
    if (e.code === 'Space') this.jump();
    if (e.code === 'KeyE') this.interact();
    if (e.code === 'KeyF') this.dropOrThrow(true);
    if (e.code === 'KeyR') this.triggerRagdoll();
    if (e.code === 'KeyH') this.honk();
    if (e.code === 'KeyL') this.toggleLights();
    if (e.code === 'KeyG') this.toggleSiren();
    if (e.code === 'KeyV') this.toggleCameraView();
    if (e.code === 'KeyK') this.repairCurrentVehicle();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onOrientation = (e: DeviceOrientationEvent) => {
    if (!this.settings.gyroscope || this.mode !== 'playing') return;
    if (e.gamma !== null && e.beta !== null) {
      this.applyLookDelta(e.gamma * 0.25, (e.beta - 45) * 0.15);
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = () => {
    this.contextLost = false;
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('deviceorientation', this.onOrientation);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('deviceorientation', this.onOrientation);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.city?.dispose();
    this.heroRig.dispose();
    for (const rp of this.remotePlayers.values()) rp.rig.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
