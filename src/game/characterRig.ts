import * as THREE from 'three';
import { assets } from './assetManager';
import { CharacterModelId, PlayerActionState, PlayerCustomization } from '../shared/types';
import { EMOTES } from '../shared/constants';

const MODEL_URLS: Record<CharacterModelId, string> = {
  'male-a': '/models/characters/character-male-a.glb',
  'male-c': '/models/characters/character-male-c.glb',
  'female-a': '/models/characters/character-female-a.glb',
  'female-c': '/models/characters/character-female-c.glb',
  robot: '/models/characters/RobotExpressive.glb',
};

export const CHARACTER_MODEL_URLS = Object.values(MODEL_URLS);

function makeNameSprite(text: string, color = '#ffffff'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(10, 15, 28, 0.78)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 232, 40, 12);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.8, 0.45, 1);
  sprite.position.set(0, 2.22, 0);
  sprite.renderOrder = 10;
  return sprite;
}

function buildAccessoryGroup(custom: PlayerCustomization): THREE.Group {
  const g = new THREE.Group();

  // Hats (positioned around head height ~1.58m on normalized 1.75m character)
  const hatY = custom.model === 'robot' ? 1.66 : 1.56;
  if (custom.hat === 'cap') {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.21, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.55 })
    );
    cap.position.set(0, hatY, 0);
    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.04, 0.24),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.5 })
    );
    brim.position.set(0, hatY - 0.05, 0.16);
    g.add(cap, brim);
  } else if (custom.hat === 'beanie') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.85 })
    );
    dome.position.set(0, hatY - 0.04, 0);
    const pom = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 })
    );
    pom.position.set(0, hatY + 0.18, 0);
    g.add(dome, pom);
  } else if (custom.hat === 'hardhat') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.28, metalness: 0.1 })
    );
    dome.position.set(0, hatY - 0.03, 0);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.26, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.3 })
    );
    rim.position.set(0, hatY - 0.03, 0);
    g.add(dome, rim);
  } else if (custom.hat === 'chef') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.16, 14),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 })
    );
    base.position.set(0, hatY + 0.04, 0);
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 })
    );
    puff.scale.set(1, 0.65, 1);
    puff.position.set(0, hatY + 0.2, 0);
    g.add(base, puff);
  } else if (custom.hat === 'tophat') {
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.27, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 })
    );
    brim.position.set(0, hatY - 0.03, 0);
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.15, 0.34, 16),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 })
    );
    crown.position.set(0, hatY + 0.14, 0);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.156, 0.156, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 })
    );
    band.position.set(0, hatY + 0.02, 0);
    g.add(brim, crown, band);
  } else if (custom.hat === 'crown') {
    const mat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.18 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.12, 16), mat);
    ring.position.set(0, hatY + 0.02, 0);
    g.add(ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 6), mat);
      tip.position.set(Math.cos(a) * 0.16, hatY + 0.12, Math.sin(a) * 0.16);
      g.add(tip);
    }
  }

  // Glasses
  const glY = custom.model === 'robot' ? 1.46 : 1.38;
  const glZ = custom.model === 'robot' ? 0.2 : 0.19;
  if (custom.glasses !== 'none') {
    const frameColor = custom.glasses === 'gold' ? '#f59e0b' : custom.glasses === 'visor' ? '#06b6d4' : '#0f172a';
    const mat = new THREE.MeshStandardMaterial({
      color: frameColor,
      metalness: custom.glasses === 'gold' ? 0.85 : 0.35,
      roughness: 0.2,
    });
    if (custom.glasses === 'visor') {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.08), mat);
      bar.position.set(0, glY, glZ);
      g.add(bar);
    } else {
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), mat);
      left.position.set(-0.085, glY, glZ);
      const right = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), mat);
      right.position.set(0.085, glY, glZ);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.03), mat);
      bridge.position.set(0, glY + 0.01, glZ);
      g.add(left, right, bridge);
    }
  }

  // Accessories
  if (custom.accessory === 'backpack') {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.44, 0.18),
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.65 })
    );
    pack.position.set(0, 0.96, -0.22);
    g.add(pack);
  } else if (custom.accessory === 'scarf') {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.045, 8, 18),
      new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.8 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 1.24, 0);
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.34, 0.04),
      new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.8 })
    );
    tail.position.set(0.12, 1.08, 0.18);
    g.add(scarf, tail);
  } else if (custom.accessory === 'cape') {
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.92, 0.04),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 })
    );
    cape.position.set(0, 0.82, -0.24);
    cape.rotation.x = 0.16;
    g.add(cape);
  } else if (custom.accessory === 'wings') {
    const wingMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
    const lw = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.05), wingMat);
    lw.position.set(-0.38, 1.06, -0.22);
    lw.rotation.z = 0.32;
    const rw = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.05), wingMat);
    rw.position.set(0.38, 1.06, -0.22);
    rw.rotation.z = -0.32;
    g.add(lw, rw);
  }

  return g;
}

export class CharacterRig {
  public root = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private modelObj: THREE.Object3D | null = null;
  private accessories: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentClip = '';
  private nameSprite: THREE.Sprite | null = null;
  private loadedModelId: CharacterModelId | null = null;
  private customizationKey = '';
  private phase = Math.random() * 10;
  private bones: {
    armL?: THREE.Object3D;
    armR?: THREE.Object3D;
    legL?: THREE.Object3D;
    legR?: THREE.Object3D;
    head?: THREE.Object3D;
    torso?: THREE.Object3D;
  } = {};
  private boneRest = new Map<THREE.Object3D, THREE.Euler>();

  constructor(private showName = true) {
    this.root.add(this.bodyPivot);
    // Soft grounded contact shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 20),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.32, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.root.add(shadow);
  }

  async applyCustomization(custom: PlayerCustomization, nickname?: string, tagColor?: string) {
    const key = JSON.stringify(custom);
    if (this.loadedModelId !== custom.model) {
      this.loadedModelId = custom.model;
      const url = MODEL_URLS[custom.model] || MODEL_URLS['male-a'];
      try {
        const inst = await assets.instantiate(url, { targetHeight: 1.75, castShadow: true, receiveShadow: true });
        if (this.modelObj) this.bodyPivot.remove(this.modelObj);
        this.modelObj = inst.object;
        this.bodyPivot.add(this.modelObj);

        // Setup AnimationMixer with real GLB skeletal clips
        this.mixer = new THREE.AnimationMixer(this.modelObj);
        this.actions.clear();
        this.currentClip = '';
        for (const clip of inst.animations) {
          this.actions.set(clip.name.toLowerCase(), this.mixer.clipAction(clip));
        }
        // Cache key bone nodes for expressive procedural overlays (wave, clap, punch, kick, dance...)
        this.bones = {};
        this.boneRest.clear();
        const findBone = (names: string[]) => {
          let found: THREE.Object3D | undefined;
          this.modelObj?.traverse((obj) => {
            if (found) return;
            const n = obj.name.toLowerCase();
            if (names.includes(n)) found = obj;
          });
          return found;
        };
        this.bones.armL = findBone(['arm-left', 'upperarm.l', 'arm.l', 'leftarm']);
        this.bones.armR = findBone(['arm-right', 'upperarm.r', 'arm.r', 'rightarm']);
        this.bones.legL = findBone(['leg-left', 'thigh.l', 'leftupleg']);
        this.bones.legR = findBone(['leg-right', 'thigh.r', 'rightupleg']);
        this.bones.head = findBone(['head']);
        this.bones.torso = findBone(['torso', 'abdomen', 'spine']);
        for (const b of Object.values(this.bones)) {
          if (b) this.boneRest.set(b, b.rotation.clone());
        }

        this.playBestClip('idle');
      } catch (err) {
        console.warn('Failed to load character GLB:', url, err);
      }
    }

    if (this.customizationKey !== key) {
      this.customizationKey = key;
      if (this.accessories) {
        this.bodyPivot.remove(this.accessories);
      }
      this.accessories = buildAccessoryGroup(custom);
      this.bodyPivot.add(this.accessories);

      // Apply subtle tint override for outfit/shirt flair without destroying colormap textures
      if (this.modelObj && custom.model === 'robot') {
        const tint = new THREE.Color(
          custom.outfit === 'gold' ? '#fbbf24' : custom.outfit === 'clown' ? '#ec4899' : custom.shirtColor
        );
        this.modelObj.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const mesh = o as THREE.Mesh;
            if (mesh.material && !Array.isArray(mesh.material)) {
              const std = mesh.material.clone() as THREE.MeshStandardMaterial;
              if (std.name.toLowerCase().includes('main') || std.color.r > 0.5) {
                std.color.lerp(tint, 0.6);
              }
              mesh.material = std;
            }
          }
        });
      }
    }

    if (this.showName && nickname) {
      if (this.nameSprite) {
        this.nameSprite.material.map?.dispose();
        this.nameSprite.material.dispose();
        this.root.remove(this.nameSprite);
      }
      this.nameSprite = makeNameSprite(nickname, tagColor);
      this.root.add(this.nameSprite);
    }
  }

  private playBestClip(name: string) {
    if (!this.mixer || this.actions.size === 0) return;
    const target = name.toLowerCase();
    let clipKey = '';
    if (this.actions.has(target)) {
      clipKey = target;
    } else {
      // Smart alias matching between Kenney & RobotExpressive rigs
      const aliases: Record<string, string[]> = {
        idle: ['idle', 'standing', 'static'],
        walk: ['walk', 'walking'],
        sprint: ['sprint', 'running', 'walk'],
        jump: ['jump', 'walkjump'],
        crouch: ['crouch', 'sitting', 'sit'],
        sit: ['sit', 'sitting', 'drive'],
        drive: ['drive', 'sit', 'sitting'],
        fall: ['fall', 'die', 'death'],
        dance: ['dance', 'wave', 'jump'],
        wave: ['wave', 'emote-yes'],
        yes: ['yes', 'emote-yes', 'thumbsup'],
        no: ['no', 'emote-no'],
        die: ['die', 'death'],
        punch: ['punch', 'attack-melee-right'],
        'attack-kick-right': ['attack-kick-right', 'punch'],
        'holding-both': ['holding-both', 'pick-up', 'standing'],
        'interact-right': ['interact-right', 'wave'],
        thumbsup: ['thumbsup', 'emote-yes'],
        walkjump: ['walkjump', 'jump'],
        standing: ['standing', 'idle'],
      };
      for (const candidate of aliases[target] || ['idle']) {
        if (this.actions.has(candidate)) {
          clipKey = candidate;
          break;
        }
      }
    }
    if (!clipKey || clipKey === this.currentClip) return;
    const prev = this.actions.get(this.currentClip);
    const next = this.actions.get(clipKey);
    if (!next) return;
    next.reset().setEffectiveWeight(1).fadeIn(0.18).play();
    if (prev && prev !== next) prev.fadeOut(0.18);
    this.currentClip = clipKey;
  }

  update(dt: number, state: PlayerActionState, emoteId: string, ragdollSpin = 0, speaking = false) {
    this.phase += dt;
    if (this.mixer) this.mixer.update(dt);

    // Reset procedural overlay transform
    this.bodyPivot.position.set(0, 0, 0);
    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.scale.set(1, 1, 1);

    if (state === 'ragdoll') {
      this.playBestClip('die');
      this.bodyPivot.position.y = 0.35 + Math.abs(Math.sin(this.phase * 7)) * 0.25;
      this.bodyPivot.rotation.x = Math.PI * 0.48 + Math.sin(this.phase * 9 + ragdollSpin) * 0.4;
      this.bodyPivot.rotation.z = Math.cos(this.phase * 8 + ragdollSpin) * 0.65;
      return;
    }

    if (state === 'emote' && emoteId) {
      const def = EMOTES.find((e) => e.id === emoteId);
      this.playBestClip(def?.clipHint || 'dance');

      const t = this.phase;
      const setBone = (bone: THREE.Object3D | undefined, rx = 0, ry = 0, rz = 0) => {
        if (!bone) return;
        const rest = this.boneRest.get(bone);
        bone.rotation.set((rest?.x ?? 0) + rx, (rest?.y ?? 0) + ry, (rest?.z ?? 0) + rz);
      };

      // Distinctive real-bone + body motion so ALL 32 emotes clearly wave hands, dance, kick, punch, clap!
      switch (emoteId) {
        case 'wave':
          setBone(this.bones.armR, -2.55, 0, 0.35 + Math.sin(t * 11) * 0.52);
          setBone(this.bones.armL, 0.12, 0, -0.15);
          setBone(this.bones.head, 0, Math.sin(t * 4) * 0.18, 0.1);
          this.bodyPivot.rotation.z = Math.sin(t * 5.5) * 0.06;
          break;
        case 'clap':
          setBone(this.bones.armL, -1.45, -0.45 + Math.abs(Math.sin(t * 12)) * 0.45, -0.2);
          setBone(this.bones.armR, -1.45, 0.45 - Math.abs(Math.sin(t * 12)) * 0.45, 0.2);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 6)) * 0.06;
          break;
        case 'thumbsup':
          setBone(this.bones.armR, -1.55, -0.15, 0.1);
          setBone(this.bones.head, -0.1, 0, 0.15);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 5)) * 0.06;
          break;
        case 'salute':
          setBone(this.bones.armR, -2.25, -0.5, 0.55);
          setBone(this.bones.torso, -0.06, 0, 0);
          break;
        case 'point':
          setBone(this.bones.armR, -1.55, 0, 0.05 * Math.sin(t * 6));
          setBone(this.bones.torso, 0.08, -0.15, 0);
          break;
        case 'peace':
          setBone(this.bones.armL, -2.3, 0.2, -0.4 + Math.sin(t * 6) * 0.15);
          setBone(this.bones.armR, -2.3, -0.2, 0.4 - Math.sin(t * 6) * 0.15);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 6)) * 0.1;
          break;
        case 'hug':
          setBone(this.bones.armL, -1.4, -0.55 - Math.sin(t * 4) * 0.18, 0);
          setBone(this.bones.armR, -1.4, 0.55 + Math.sin(t * 4) * 0.18, 0);
          setBone(this.bones.torso, 0.12, 0, 0);
          break;
        case 'surrender':
          setBone(this.bones.armL, -2.75, 0, -0.25 + Math.sin(t * 8) * 0.12);
          setBone(this.bones.armR, -2.75, 0, 0.25 - Math.sin(t * 8) * 0.12);
          this.bodyPivot.rotation.z = Math.sin(t * 10) * 0.05;
          break;
        case 'facepalm':
          setBone(this.bones.armR, -2.35, -0.45, 0.35);
          setBone(this.bones.head, 0.38, Math.sin(t * 6) * 0.22, 0);
          setBone(this.bones.torso, 0.2, 0, 0);
          break;
        case 'dance':
          setBone(this.bones.armL, -1.6 + Math.sin(t * 7) * 0.85, 0, -0.45);
          setBone(this.bones.armR, -1.6 - Math.sin(t * 7) * 0.85, 0, 0.45);
          setBone(this.bones.legL, Math.sin(t * 7) * 0.35, 0, 0);
          setBone(this.bones.legR, -Math.sin(t * 7) * 0.35, 0, 0);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 7)) * 0.18;
          this.bodyPivot.rotation.z = Math.sin(t * 3.5) * 0.14;
          break;
        case 'disco':
          setBone(this.bones.armR, -2.55 + Math.sin(t * 6) * 0.9, 0, 0.4);
          setBone(this.bones.armL, -0.8 - Math.sin(t * 6) * 0.9, 0, -0.4);
          this.bodyPivot.rotation.y = Math.sin(t * 3) * 0.45;
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 6)) * 0.15;
          break;
        case 'hiphop':
          setBone(this.bones.armL, -1.2 + Math.cos(t * 8) * 0.6, 0.3, -0.5);
          setBone(this.bones.armR, -1.2 - Math.cos(t * 8) * 0.6, -0.3, 0.5);
          setBone(this.bones.torso, 0.22 + Math.sin(t * 8) * 0.12, Math.sin(t * 4) * 0.35, 0);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 8)) * 0.16;
          break;
        case 'robot': {
          const step = Math.round(Math.sin(t * 4.5));
          setBone(this.bones.armL, step * -1.45, 0, -0.2);
          setBone(this.bones.armR, -step * -1.45 - 0.8, 0, 0.2);
          setBone(this.bones.head, 0, Math.round(Math.cos(t * 4.5)) * 0.55, 0);
          this.bodyPivot.rotation.y = step * 0.3;
          break;
        }
        case 'shuffle':
          setBone(this.bones.legL, Math.sin(t * 11) * 0.6, 0, 0.15);
          setBone(this.bones.legR, -Math.sin(t * 11) * 0.6, 0, -0.15);
          setBone(this.bones.armL, Math.cos(t * 11) * 0.65, 0, -0.3);
          setBone(this.bones.armR, -Math.cos(t * 11) * 0.65, 0, 0.3);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 11)) * 0.22;
          break;
        case 'victory':
        case 'celebrate':
        case 'jump_joy':
          setBone(this.bones.armL, -2.7, 0, -0.35 + Math.sin(t * 10) * 0.2);
          setBone(this.bones.armR, -2.7, 0, 0.35 - Math.sin(t * 10) * 0.2);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 7.5)) * 0.45;
          this.bodyPivot.rotation.y = t * 2.0;
          break;
        case 'air_guitar':
          setBone(this.bones.armL, -1.25, -0.4, 0.2);
          setBone(this.bones.armR, -0.95 + Math.sin(t * 14) * 0.38, 0.3, 0.1);
          setBone(this.bones.torso, 0.18, 0.25, Math.sin(t * 7) * 0.15);
          this.bodyPivot.rotation.z = Math.sin(t * 7) * 0.14;
          break;
        case 'wiggle':
        case 'twerk':
          setBone(this.bones.armL, -0.8, 0, -0.75);
          setBone(this.bones.armR, -0.8, 0, 0.75);
          setBone(this.bones.torso, 0.32, 0, Math.sin(t * 15) * 0.28);
          this.bodyPivot.position.y = Math.sin(t * 15) * 0.08;
          this.bodyPivot.rotation.z = Math.sin(t * 15) * 0.18;
          break;
        case 'chicken':
          setBone(this.bones.armL, -0.35, 0, -1.05 - Math.sin(t * 12) * 0.7);
          setBone(this.bones.armR, -0.35, 0, 1.05 + Math.sin(t * 12) * 0.7);
          setBone(this.bones.head, Math.sin(t * 12) * 0.25, 0, 0);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 10)) * 0.24;
          break;
        case 'laugh':
          setBone(this.bones.armL, -1.1, -0.3, 0);
          setBone(this.bones.armR, -1.1, 0.3, 0);
          setBone(this.bones.torso, -0.15 + Math.sin(t * 16) * 0.16, 0, 0);
          setBone(this.bones.head, -0.25 + Math.sin(t * 16) * 0.18, 0, 0);
          break;
        case 'cry':
          setBone(this.bones.armL, -2.2, -0.3, -0.25);
          setBone(this.bones.armR, -2.2, 0.3, 0.25);
          setBone(this.bones.head, 0.32, Math.sin(t * 10) * 0.22, 0);
          setBone(this.bones.torso, 0.24 + Math.sin(t * 10) * 0.06, 0, 0);
          break;
        case 'bow':
          setBone(this.bones.armL, 0.35, 0, -0.15);
          setBone(this.bones.armR, 0.35, 0, 0.15);
          this.bodyPivot.rotation.x = 0.58 + Math.sin(t * 2.5) * 0.18;
          break;
        case 'punch':
          setBone(this.bones.armR, -1.55 + Math.sin(t * 14) * 0.45, 0, 0);
          setBone(this.bones.armL, -1.35 - Math.sin(t * 14) * 0.45, 0, 0);
          setBone(this.bones.torso, 0.1, Math.sin(t * 14) * 0.38, 0);
          break;
        case 'kick':
          setBone(this.bones.legR, -1.25 - Math.sin(t * 8) * 0.45, 0, 0);
          setBone(this.bones.armL, -0.8, 0, -0.5);
          setBone(this.bones.armR, 0.4, 0, 0.5);
          this.bodyPivot.rotation.x = -0.14;
          break;
        case 'silly_walk':
          setBone(this.bones.legL, Math.sin(t * 8) * 1.1, 0, 0);
          setBone(this.bones.legR, -Math.sin(t * 8) * 1.1, 0, 0);
          setBone(this.bones.armL, -Math.sin(t * 8) * 0.9, 0, -0.5);
          setBone(this.bones.armR, Math.sin(t * 8) * 0.9, 0, 0.5);
          this.bodyPivot.rotation.z = Math.sin(t * 8) * 0.25;
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 8)) * 0.24;
          break;
        case 'funny_run':
          setBone(this.bones.armL, -1.9 + Math.sin(t * 16) * 0.5, 0, -0.65);
          setBone(this.bones.armR, -1.9 - Math.sin(t * 16) * 0.5, 0, 0.65);
          setBone(this.bones.legL, Math.sin(t * 16) * 1.0, 0, 0);
          setBone(this.bones.legR, -Math.sin(t * 16) * 1.0, 0, 0);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 16)) * 0.2;
          break;
        case 'sit':
          setBone(this.bones.legL, -1.45, 0, 0);
          setBone(this.bones.legR, -1.45, 0, 0);
          this.bodyPivot.position.y = -0.35;
          break;
        case 'slip_fall':
        case 'lie_down':
        case 'sleep':
          setBone(this.bones.armL, -0.5, 0, -0.6);
          setBone(this.bones.armR, -0.5, 0, 0.6);
          this.bodyPivot.position.y = 0.2;
          this.bodyPivot.rotation.x = -Math.PI * 0.46;
          break;
        case 'flex':
          setBone(this.bones.armL, -1.65, 0.3, -1.15);
          setBone(this.bones.armR, -1.65, -0.3, 1.15);
          this.bodyPivot.scale.set(1.08, 1.03 + Math.sin(t * 5) * 0.04, 1.08);
          break;
        default:
          setBone(this.bones.armR, -2.0, 0, 0.35 + Math.sin(t * 9) * 0.4);
          this.bodyPivot.position.y = Math.abs(Math.sin(t * 5)) * 0.08;
          break;
      }
    } else if (state === 'drive' || state === 'sit') {
      this.playBestClip('drive');
    } else if (state === 'sprint') {
      this.playBestClip('sprint');
    } else if (state === 'walk' || state === 'carry') {
      this.playBestClip(state === 'carry' ? 'holding-both' : 'walk');
    } else if (state === 'jump') {
      this.playBestClip('jump');
    } else if (state === 'crouch') {
      this.playBestClip('crouch');
      this.bodyPivot.scale.y = 0.8;
    } else if (state === 'fall') {
      this.playBestClip('fall');
    } else {
      this.playBestClip('idle');
    }

    // Visual speaking bounce on name tag
    if (this.nameSprite) {
      const s = speaking ? 1.12 + Math.sin(this.phase * 12) * 0.08 : 1.0;
      this.nameSprite.scale.set(1.8 * s, 0.45 * s, 1);
    }
  }

  dispose() {
    if (this.nameSprite) {
      this.nameSprite.material.map?.dispose();
      this.nameSprite.material.dispose();
    }
    this.mixer?.stopAllAction();
  }
}
