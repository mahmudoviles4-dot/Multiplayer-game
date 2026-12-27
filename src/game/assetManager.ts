import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export class AssetManager {
  private loader = new GLTFLoader();
  private cache = new Map<string, Promise<GLTF>>();
  private resolved = new Map<string, GLTF>();
  private maxAniso = 4;

  setMaxAnisotropy(n: number) {
    this.maxAniso = Math.max(1, Math.min(n, 8));
  }

  loadGLTF(url: string): Promise<GLTF> {
    const hit = this.cache.get(url);
    if (hit) return hit;

    const p = new Promise<GLTF>((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = !isSoftwareGl;
              mesh.receiveShadow = true;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const m of mats) {
                const std = m as THREE.MeshStandardMaterial;
                if (std && std.map) {
                  std.map.colorSpace = THREE.SRGBColorSpace;
                  std.map.anisotropy = this.maxAniso;
                }
                if (std && typeof std.roughness === 'number') {
                  std.envMapIntensity = 0.65;
                }
              }
            }
          });
          this.resolved.set(url, gltf);
          resolve(gltf);
        },
        undefined,
        (err) => {
          this.cache.delete(url);
          reject(err);
        }
      );
    });
    this.cache.set(url, p);
    return p;
  }

  /**
   * Clones a loaded GLB (skeleton-safe if skinned) and normalizes it so its
   * bottom sits flush at y = 0 and its height or max dimension matches target.
   */
  async instantiate(
    url: string,
    opts: { targetHeight?: number; targetLength?: number; castShadow?: boolean; receiveShadow?: boolean } = {}
  ): Promise<{ object: THREE.Group; animations: THREE.AnimationClip[]; size: THREE.Vector3 }> {
    const gltf = await this.loadGLTF(url);
    let hasSkin = false;
    gltf.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) hasSkin = true;
    });

    const cloned = (hasSkin ? SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true)) as THREE.Object3D;
    const wrapper = new THREE.Group();
    wrapper.add(cloned);

    // Clone materials on skinned/customizable meshes so tinting doesn't leak
    if (opts.castShadow !== undefined || opts.receiveShadow !== undefined) {
      cloned.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          if (opts.castShadow !== undefined) m.castShadow = !isSoftwareGl && opts.castShadow;
          if (opts.receiveShadow !== undefined) m.receiveShadow = opts.receiveShadow;
        }
      });
    }

    const box = new THREE.Box3().setFromObject(cloned);
    const rawSize = box.getSize(new THREE.Vector3());
    let scale = 1;
    if (opts.targetHeight && rawSize.y > 0.001) {
      scale = opts.targetHeight / rawSize.y;
    } else if (opts.targetLength) {
      const horiz = Math.max(rawSize.x, rawSize.z);
      if (horiz > 0.001) scale = opts.targetLength / horiz;
    }

    cloned.scale.setScalar(scale);
    cloned.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(cloned);
    const center = scaledBox.getCenter(new THREE.Vector3());
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= scaledBox.min.y;

    const finalSize = scaledBox.getSize(new THREE.Vector3());
    return {
      object: wrapper,
      animations: gltf.animations || [],
      size: finalSize,
    };
  }

  async preload(urls: string[], onProgress?: (pct: number) => void): Promise<void> {
    let done = 0;
    const total = Math.max(1, urls.length);
    await Promise.all(
      urls.map(async (url) => {
        try {
          await this.loadGLTF(url);
        } catch (err) {
          console.warn('Model preload failed:', url, err);
        } finally {
          done += 1;
          onProgress?.(Math.round((done / total) * 100));
        }
      })
    );
  }
}

export const assets = new AssetManager();
