import * as THREE from 'three';
import {
  DISTRACTIONS,
  HIDING_SPOTS,
  HOUSE_WALLS,
  ITEM_META,
  OUTFITS,
  ROOM_ZONES,
} from './levels';
import type {
  ActivePickupRuntime,
  FamilyRole,
  ItemType,
  LevelConfig,
  OutfitId,
  ProjectileType,
  Rect2D,
} from './types';

export interface CharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  head: THREE.Object3D;
  propMesh?: THREE.Object3D;
  visionCone?: THREE.Mesh;
  visionMat?: THREE.MeshBasicMaterial;
  telegraphRing?: THREE.Mesh;
  telegraphLine?: THREE.Mesh;
  alertHalo?: THREE.Mesh;
  alertHaloMat?: THREE.MeshBasicMaterial;
  hitFlashMats: THREE.MeshStandardMaterial[];
}

export interface CutawayWallRef {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  trimMat?: THREE.MeshStandardMaterial;
  rect: Rect2D;
  targetOpacity: number;
}

export interface WorldVisuals {
  root: THREE.Group;
  cutawayWalls: CutawayWallRef[];
  ceilingFans: THREE.Object3D[];
  diyaLights: THREE.PointLight[];
  tvScreenMat: THREE.MeshStandardMaterial;
  cookerWeight: THREE.Object3D;
  deadboltLampMat: THREE.MeshStandardMaterial;
  exitPads: Map<string, { ring: THREE.Mesh; mat: THREE.MeshBasicMaterial }>;
  pickupMeshes: Map<string, THREE.Group>;
  hidingSpotMarkers: Map<string, THREE.Mesh>;
  extraObstacleMeshes: THREE.Object3D[];
  dispose: () => void;
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  color: THREE.Color;
}

export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly capacity: number;

  constructor(capacity = 180) {
    this.capacity = capacity;
    const geo = new THREE.DodecahedronGeometry(0.14, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.05,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < capacity; i++) {
      this.slots.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1,
        scale: 0,
        color: white.clone(),
      });
      this.mesh.setMatrixAt(i, zeroMat);
      this.mesh.setColorAt(i, white);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    scale = 1,
    maxAge = 0.65,
  ): void {
    const s = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    s.active = true;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.age = 0;
    s.maxAge = maxAge;
    s.scale = scale;
    s.color.setHex(colorHex);
    this.mesh.setColorAt(this.cursor === 0 ? this.capacity - 1 : this.cursor - 1, s.color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public burst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 3.2,
    scale = 1.0,
    maxAge = 0.55,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.emit(
        x + (Math.random() - 0.5) * 0.2,
        y + Math.random() * 0.25,
        z + (Math.random() - 0.5) * 0.2,
        Math.cos(a) * spd,
        1.2 + Math.random() * 2.4,
        Math.sin(a) * spd,
        colorHex,
        scale * (0.7 + Math.random() * 0.6),
        maxAge * (0.7 + Math.random() * 0.5),
      );
    }
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.dummy.position.set(0, -20, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy -= 4.2 * dt;
      if (s.y < 0.08) {
        s.y = 0.08;
        s.vy *= -0.35;
      }
      const life = 1 - s.age / s.maxAge;
      const sc = s.scale * Math.max(0.01, life);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.age * 4, s.age * 3, 0);
      this.dummy.scale.set(sc, sc, sc);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(12, 8, 5, 0.55)');
  grad.addColorStop(0.65, 'rgba(12, 8, 5, 0.25)');
  grad.addColorStop(1, 'rgba(12, 8, 5, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorTextures(maxAniso: number) {
  const terrazzo = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#E8DCC8';
      ctx.fillRect(0, 0, s, s);
      // Tile grout grid
      ctx.strokeStyle = '#C9B99F';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
      ctx.beginPath();
      ctx.moveTo(s / 2, 0);
      ctx.lineTo(s / 2, s);
      ctx.moveTo(0, s / 2);
      ctx.lineTo(s, s / 2);
      ctx.stroke();
      // Classic Indian mosaic terrazzo stone chips
      const colors = ['#C2845A', '#7C6C5A', '#D6B688', '#8F4F3A', '#B5A58E', '#574B42'];
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = colors[i % colors.length];
        const x = ((i * 73) % (s - 12)) + 6;
        const y = ((i * 137) % (s - 12)) + 6;
        const r = 2 + (i % 4);
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.65, (i % 6) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    6,
    5,
    maxAniso,
  );

  const granite = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#5D6164';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#474B4E';
      ctx.lineWidth = 3;
      ctx.strokeRect(1, 1, s - 2, s - 2);
      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#797E82' : '#404447';
        ctx.fillRect((i * 53) % s, (i * 97) % s, 3, 3);
      }
    },
    4,
    5,
    maxAniso,
  );

  const wood = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#8F5A36';
      ctx.fillRect(0, 0, s, s);
      const planks = 4;
      const ph = s / planks;
      for (let p = 0; p < planks; p++) {
        ctx.fillStyle = p % 2 === 0 ? '#99623C' : '#85512F';
        ctx.fillRect(0, p * ph, s, ph - 2);
        ctx.strokeStyle = '#5C351C';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, p * ph);
        ctx.lineTo(s, p * ph);
        ctx.stroke();
      }
    },
    3,
    4,
    maxAniso,
  );

  const marble = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#F5EFE2';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#D9CEB8';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.strokeStyle = 'rgba(182, 165, 138, 0.45)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * 44);
        ctx.bezierCurveTo(s * 0.3, i * 44 + 18, s * 0.7, i * 44 - 16, s, i * 44 + 10);
        ctx.stroke();
      }
    },
    3,
    3,
    maxAniso,
  );

  const terracotta = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#B86644';
      ctx.fillRect(0, 0, s, s);
      const step = s / 4;
      ctx.strokeStyle = '#8A452A';
      ctx.lineWidth = 3;
      for (let x = 0; x < s; x += step) {
        for (let y = 0; y < s; y += step) {
          ctx.fillStyle = (x / step + y / step) % 2 === 0 ? '#BF6C49' : '#AE5E3C';
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
          ctx.strokeRect(x, y, step, step);
        }
      }
    },
    8,
    2,
    maxAniso,
  );

  const rug = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#9C2B2B';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#E5B24C';
      ctx.lineWidth = 14;
      ctx.strokeRect(16, 16, s - 32, s - 32);
      ctx.strokeStyle = '#1E6E6E';
      ctx.lineWidth = 6;
      ctx.strokeRect(32, 32, s - 64, s - 64);
      // Diamond motif
      ctx.fillStyle = '#E89B35';
      ctx.beginPath();
      ctx.moveTo(s / 2, 54);
      ctx.lineTo(s - 54, s / 2);
      ctx.lineTo(s / 2, s - 54);
      ctx.lineTo(54, s / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F5E6CA';
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, 24, 0, Math.PI * 2);
      ctx.fill();
    },
    1,
    1,
    maxAniso,
  );

  const rangoli = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      const cx = s / 2;
      const cy = s / 2;
      const petals = 8;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.fillStyle = i % 2 === 0 ? '#E88B23' : '#C62E2E';
        ctx.beginPath();
        ctx.ellipse(54, 0, 42, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F7DC6F';
        ctx.beginPath();
        ctx.arc(76, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#176B6B';
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF3D1';
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();
    },
    1,
    1,
    maxAniso,
  );

  return { terrazzo, granite, wood, marble, terracotta, rug, rangoli };
}

export function buildHouseWorld(
  level: LevelConfig,
  pickups: ActivePickupRuntime[],
  maxAniso: number,
  isSoftwareGl: boolean,
): WorldVisuals {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const textures = createFloorTextures(maxAniso);
  Object.values(textures).forEach((t) => track(t));

  // Outer warm courtyard ground + Indian compound garden path & neem trees
  const courtyardGeo = track(new THREE.PlaneGeometry(120, 120));
  const courtyardMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a3324,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const courtyard = new THREE.Mesh(courtyardGeo, courtyardMat);
  courtyard.rotation.x = -Math.PI / 2;
  courtyard.position.y = -0.18;
  courtyard.receiveShadow = !isSoftwareGl;
  root.add(courtyard);

  // Stone driveway & garden walkway wrapping the south/west perimeter
  const pathMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5c4e41, roughness: 0.88, metalness: 0.02 }),
  );
  const southWalk = new THREE.Mesh(track(new THREE.PlaneGeometry(36, 5.2)), pathMat);
  southWalk.rotation.x = -Math.PI / 2;
  southWalk.position.set(0, -0.15, 14.5);
  root.add(southWalk);
  const westWalk = new THREE.Mesh(track(new THREE.PlaneGeometry(4.5, 28)), pathMat);
  westWalk.rotation.x = -Math.PI / 2;
  westWalk.position.set(-16.5, -0.15, 1.5);
  root.add(westWalk);

  // Compound perimeter neem/mango trees & warm evening garden bollard lamps
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x4f3524, roughness: 0.9 }));
  const canopyMatA = track(new THREE.MeshStandardMaterial({ color: 0x2d5e37, roughness: 0.82 }));
  const canopyMatB = track(new THREE.MeshStandardMaterial({ color: 0x3b7644, roughness: 0.8 }));
  const gardenGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffd27d,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
    }),
  );
  [
    [-17.2, -7.5, 1.15],
    [-17.5, 5.8, 1.0],
    [-11.5, 14.2, 1.2],
    [16.8, -5.0, 1.1],
    [17.0, 8.2, 1.05],
    [2.0, -14.8, 1.25],
  ].forEach(([tx, tz, sc]) => {
    const tree = new THREE.Group();
    tree.position.set(tx, -0.18, tz);
    tree.scale.setScalar(sc);
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.34, 2.3, 8)), trunkMat);
    trunk.position.y = 1.15;
    tree.add(trunk);
    const crown1 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(1.35, 0)), canopyMatA);
    crown1.position.set(0, 2.8, 0);
    tree.add(crown1);
    const crown2 = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.95, 0)), canopyMatB);
    crown2.position.set(0.65, 3.35, 0.35);
    tree.add(crown2);
    root.add(tree);
  });

  [
    [-15.2, 10.0],
    [-15.2, 0.5],
    [-3.4, 13.4],
    [6.4, 13.4],
  ].forEach(([lx, lz]) => {
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 1.15, 8)), trunkMat);
    post.position.set(lx, 0.4, lz);
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 8, 8)), gardenGlowMat);
    bulb.position.set(lx, 1.05, lz);
    root.add(post, bulb);
  });

  // Exterior raised concrete plinth beneath the Indian house
  const plinthGeo = track(new THREE.BoxGeometry(28.4, 0.24, 23.4));
  const plinthMat = track(
    new THREE.MeshStandardMaterial({ color: 0x4b3c31, roughness: 0.85, metalness: 0.05 }),
  );
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.set(0, -0.12, 0.5);
  plinth.receiveShadow = !isSoftwareGl;
  root.add(plinth);

  // Room Floors
  const floorMats = {
    terrazzo: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.terrazzo,
        roughness: 0.55,
        metalness: 0.06,
      }),
    ),
    granite: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.granite,
        roughness: 0.35,
        metalness: 0.12,
      }),
    ),
    wood: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.wood,
        roughness: 0.65,
        metalness: 0.04,
      }),
    ),
    marble: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.marble,
        roughness: 0.28,
        metalness: 0.08,
      }),
    ),
    terracotta: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.terracotta,
        roughness: 0.78,
        metalness: 0.02,
      }),
    ),
  };

  for (const r of ROOM_ZONES) {
    const fGeo = track(new THREE.PlaneGeometry(r.w, r.d));
    const mesh = new THREE.Mesh(fGeo, floorMats[r.floorType]);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(r.x, 0.01, r.z);
    mesh.receiveShadow = !isSoftwareGl;
    root.add(mesh);
  }

  // Living Room Woven Rajasthani Dhurrie Rug (offset Y = 0.03 to prevent Z-fighting)
  const rugGeo = track(new THREE.PlaneGeometry(4.8, 3.6));
  const rugMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rug,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const rugMesh = new THREE.Mesh(rugGeo, rugMat);
  rugMesh.rotation.x = -Math.PI / 2;
  rugMesh.position.set(-0.6, 0.03, 4.4);
  rugMesh.receiveShadow = !isSoftwareGl;
  root.add(rugMesh);

  // Prayer Area Rangoli Mandala Decal (offset Y = 0.035)
  const rangoliGeo = track(new THREE.PlaneGeometry(2.4, 2.4));
  const rangoliMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rangoli,
      transparent: true,
      roughness: 0.85,
      depthWrite: false,
    }),
  );
  const rangoli = new THREE.Mesh(rangoliGeo, rangoliMat);
  rangoli.rotation.x = -Math.PI / 2;
  rangoli.position.set(10.0, 0.035, -6.2);
  root.add(rangoli);

  // Structural Walls + Cutaway Material Tracking
  const cutawayWalls: CutawayWallRef[] = [];
  const trimMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.65, metalness: 0.06 }),
  );
  const ironMat = track(
    new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.35, metalness: 0.78 }),
  );

  for (const w of HOUSE_WALLS) {
    const h = w.h ?? 3.0;
    const isRailing = w.id.startsWith('balc_');
    if (isRailing) {
      // Wrought-iron balcony railing composite
      const railGroup = new THREE.Group();
      const topBar = new THREE.Mesh(
        track(new THREE.BoxGeometry(w.w, 0.08, w.d)),
        ironMat,
      );
      topBar.position.set(w.x, h, w.z);
      railGroup.add(topBar);
      const midBar = new THREE.Mesh(
        track(new THREE.BoxGeometry(w.w, 0.05, w.d * 0.7)),
        ironMat,
      );
      midBar.position.set(w.x, h * 0.5, w.z);
      railGroup.add(midBar);
      const count = Math.max(3, Math.floor(Math.max(w.w, w.d) / 0.85));
      const postGeo = track(new THREE.CylinderGeometry(0.03, 0.03, h, 8));
      for (let i = 0; i <= count; i++) {
        const t = i / count - 0.5;
        const post = new THREE.Mesh(postGeo, ironMat);
        post.position.set(
          w.x + (w.w > w.d ? t * w.w : 0),
          h * 0.5,
          w.z + (w.d >= w.w ? t * w.d : 0),
        );
        railGroup.add(post);
      }
      root.add(railGroup);
      continue;
    }

    const mat = track(
      new THREE.MeshStandardMaterial({
        color: w.z < -8 ? 0xebdbc5 : 0xf2e4cf,
        roughness: 0.82,
        metalness: 0.02,
        transparent: Boolean(w.cutaway),
        opacity: 1,
      }),
    );
    const wallGeo = track(new THREE.BoxGeometry(w.w, h, w.d));
    const mesh = new THREE.Mesh(wallGeo, mat);
    mesh.position.set(w.x, h * 0.5, w.z);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    root.add(mesh);

    // Teakwood baseboard trim (fades together with cutaway walls!)
    const wallTrimMat = w.cutaway
      ? track(
          new THREE.MeshStandardMaterial({
            color: 0x5c3a21,
            roughness: 0.65,
            metalness: 0.06,
            transparent: true,
            opacity: 1,
          }),
        )
      : trimMat;
    const baseMesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(w.w + 0.04, 0.18, w.d + 0.04)),
      wallTrimMat,
    );
    baseMesh.position.set(w.x, 0.09, w.z);
    root.add(baseMesh);

    if (w.cutaway) {
      cutawayWalls.push({ mesh, mat, trimMat: wallTrimMat, rect: w, targetOpacity: 1 });
    }
  }

  // --- COMPOSITE INDIAN HOUSEHOLD FURNITURE (3-12 parts per hero prop!) ---
  const teakMat = track(
    new THREE.MeshStandardMaterial({ color: 0x6b3e22, roughness: 0.52, metalness: 0.06 }),
  );
  const darkTeakMat = track(
    new THREE.MeshStandardMaterial({ color: 0x452412, roughness: 0.45, metalness: 0.08 }),
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdca83b, roughness: 0.25, metalness: 0.82 }),
  );
  const steelMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.85 }),
  );
  const marigoldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72, metalness: 0.0 }),
  );
  const cushionMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb93c2c, roughness: 0.85, metalness: 0.0 }),
  );
  const tealFabricMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1d6f6f, roughness: 0.85, metalness: 0.0 }),
  );
  const creamMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf4ebd9, roughness: 0.75, metalness: 0.02 }),
  );

  // 1. Living Room Sofa (7 parts)
  const sofa = new THREE.Group();
  sofa.position.set(-0.6, 0, 5.6);
  const sofaBase = new THREE.Mesh(track(new THREE.BoxGeometry(3.7, 0.32, 1.0)), teakMat);
  sofaBase.position.y = 0.24;
  sofa.add(sofaBase);
  const sofaBack = new THREE.Mesh(track(new THREE.BoxGeometry(3.7, 0.65, 0.24)), cushionMat);
  sofaBack.position.set(0, 0.68, 0.38);
  sofa.add(sofaBack);
  for (let i = -1; i <= 1; i++) {
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 0.2, 0.82)), cushionMat);
    seat.position.set(i * 1.16, 0.48, -0.04);
    sofa.add(seat);
  }
  const armL = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.56, 1.0)), teakMat);
  armL.position.set(-1.78, 0.45, 0);
  sofa.add(armL);
  const armR = armL.clone();
  armR.position.x = 1.78;
  sofa.add(armR);
  // Gold bolsters
  const bolsterGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 10));
  const bolsterL = new THREE.Mesh(bolsterGeo, marigoldMat);
  bolsterL.rotation.x = Math.PI / 2;
  bolsterL.position.set(-1.5, 0.66, 0.05);
  sofa.add(bolsterL);
  const bolsterR = bolsterL.clone();
  bolsterR.position.x = 1.5;
  sofa.add(bolsterR);
  root.add(sofa);

  // 2. Coffee Table + Brass Chai Tray
  const coffee = new THREE.Group();
  coffee.position.set(-0.6, 0, 3.9);
  const cTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.85, 0.08, 0.88)), teakMat);
  cTop.position.y = 0.48;
  coffee.add(cTop);
  const legGeo = track(new THREE.BoxGeometry(0.09, 0.48, 0.09));
  [
    [-0.82, -0.35],
    [0.82, -0.35],
    [-0.82, 0.35],
    [0.82, 0.35],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, darkTeakMat);
    leg.position.set(lx, 0.24, lz);
    coffee.add(leg);
  });
  const tray = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.24, 0.04, 14)), brassMat);
  tray.position.set(0.2, 0.54, 0);
  coffee.add(tray);
  const cupGeo = track(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 10));
  const cup1 = new THREE.Mesh(cupGeo, creamMat);
  cup1.position.set(0.14, 0.61, 0.06);
  coffee.add(cup1);
  const cup2 = cup1.clone();
  cup2.position.set(0.29, 0.61, -0.05);
  coffee.add(cup2);
  root.add(coffee);

  // 3. Living Room TV Console & Television (Distraction!)
  const tvGroup = new THREE.Group();
  tvGroup.position.set(3.8, 0, 2.6);
  const tvCab = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.62, 0.68)), darkTeakMat);
  tvCab.position.y = 0.31;
  tvGroup.add(tvCab);
  const tvFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.26, 0.78, 0.16)), ironMat);
  tvFrame.position.set(0, 1.04, -0.05);
  tvGroup.add(tvFrame);
  const tvScreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.1,
    }),
  );
  const tvScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(1.12, 0.64)), tvScreenMat);
  tvScreen.position.set(0, 1.04, 0.04);
  tvGroup.add(tvScreen);
  root.add(tvGroup);

  // 4. Kitchen Granite Counter + Gas Stove + Pressure Cooker + Utensils Rack
  const kitchenGrp = new THREE.Group();
  const counterBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 0.92, 6.4)), creamMat);
  counterBase.position.set(12.4, 0.46, 3.0);
  kitchenGrp.add(counterBase);
  const counterTop = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.32, 0.08, 6.5)),
    track(new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.22, metalness: 0.25 })),
  );
  counterTop.position.set(12.4, 0.96, 3.0);
  kitchenGrp.add(counterTop);

  // Gas stove + Stainless Pressure Cooker at (12.2, 1.0, 1.5)
  const stoveBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.1, 1.2)), steelMat);
  stoveBody.position.set(12.3, 1.05, 1.5);
  kitchenGrp.add(stoveBody);
  const cookerPot = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.24, 0.22, 0.34, 16)),
    steelMat,
  );
  cookerPot.position.set(12.28, 1.27, 1.5);
  kitchenGrp.add(cookerPot);
  const cookerHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.06, 0.07)), ironMat);
  cookerHandle.position.set(11.98, 1.38, 1.5);
  kitchenGrp.add(cookerHandle);
  const cookerWeight = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 10)),
    ironMat,
  );
  cookerWeight.position.set(12.28, 1.5, 1.5);
  kitchenGrp.add(cookerWeight);

  // Steel Utensils Stack at (12.2, 1.0, 5.2)
  for (let i = 0; i < 4; i++) {
    const plate = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.22 - i * 0.02, 0.22 - i * 0.02, 0.04, 14)),
      steelMat,
    );
    plate.position.set(12.25, 1.04 + i * 0.06, 5.2);
    kitchenGrp.add(plate);
  }
  const brassPot = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.18, 0.22, 0.28, 12)),
    brassMat,
  );
  brassPot.position.set(12.35, 1.14, 4.65);
  kitchenGrp.add(brassPot);

  // Retro Fridge at (7.1, 0, 7.2)
  const fridgeMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2c7a7b, roughness: 0.28, metalness: 0.25 }),
  );
  const fridge = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 1.98, 1.05)), fridgeMat);
  fridge.position.set(7.1, 0.99, 7.2);
  kitchenGrp.add(fridge);
  const fridgeHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.55, 0.08)), steelMat);
  fridgeHandle.position.set(7.55, 1.25, 6.64);
  kitchenGrp.add(fridgeHandle);
  root.add(kitchenGrp);

  // 5. Carved Teak Mandir / Prayer Area (9 parts + glowing brass diyas!)
  const mandir = new THREE.Group();
  mandir.position.set(10.2, 0, -9.1);
  const mBase = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.72, 1.25)), darkTeakMat);
  mBase.position.y = 0.36;
  mandir.add(mBase);
  const mBack = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.3, 1.35, 0.14)),
    track(new THREE.MeshStandardMaterial({ color: 0x8c1d18, roughness: 0.78 })),
  );
  mBack.position.set(0, 1.38, -0.5);
  mandir.add(mBack);
  const mRoof = new THREE.Mesh(track(new THREE.BoxGeometry(2.7, 0.16, 1.35)), teakMat);
  mRoof.position.y = 2.08;
  mandir.add(mRoof);
  const mDome = new THREE.Mesh(track(new THREE.ConeGeometry(0.65, 0.65, 6)), brassMat);
  mDome.position.set(0, 2.48, -0.1);
  mandir.add(mDome);
  [-1.08, 1.08].forEach((px) => {
    const pillar = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.08, 0.1, 1.36, 10)),
      teakMat,
    );
    pillar.position.set(px, 1.38, 0.45);
    mandir.add(pillar);
  });
  // Marigold garland beads across top arch
  const beadGeo = track(new THREE.SphereGeometry(0.09, 8, 8));
  for (let i = -5; i <= 5; i++) {
    const bead = new THREE.Mesh(beadGeo, i % 2 === 0 ? marigoldMat : cushionMat);
    bead.position.set(i * 0.21, 1.94 - Math.cos(i * 0.32) * 0.12, 0.56);
    mandir.add(bead);
  }
  // Brass Temple Bell
  const bell = new THREE.Mesh(track(new THREE.ConeGeometry(0.13, 0.22, 10)), brassMat);
  bell.position.set(0, 1.82, 0.48);
  mandir.add(bell);
  // Glowing Brass Diya lamps
  const flameMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xff9f1c,
      emissiveIntensity: 2.2,
    }),
  );
  [-0.58, 0.58].forEach((dx) => {
    const diyaBase = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.11, 0.06, 0.06, 10)),
      brassMat,
    );
    diyaBase.position.set(dx, 0.76, 0.32);
    mandir.add(diyaBase);
    const flame = new THREE.Mesh(track(new THREE.ConeGeometry(0.045, 0.14, 8)), flameMat);
    flame.position.set(dx, 0.86, 0.32);
    mandir.add(flame);
  });
  root.add(mandir);

  const diyaLights: THREE.PointLight[] = [];
  const mandirLight = new THREE.PointLight(0xffa94d, 2.4, 9.5, 1.6);
  mandirLight.position.set(10.2, 1.6, -8.1);
  root.add(mandirLight);
  diyaLights.push(mandirLight);

  // Warm Living Room overhead pendant light
  const livingLight = new THREE.PointLight(0xffe4b5, 1.6, 14, 1.5);
  livingLight.position.set(0, 2.8, 4.5);
  root.add(livingLight);
  diyaLights.push(livingLight);

  // 6. Beds (Parents, Grandparents, Sibling)
  const buildBed = (x: number, z: number, w: number, d: number, quiltHex: number) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.35, d)), teakMat);
    frame.position.y = 0.26;
    b.add(frame);
    const headboard = new THREE.Mesh(track(new THREE.BoxGeometry(w, 1.05, 0.16)), darkTeakMat);
    headboard.position.set(0, 0.62, -d * 0.5 + 0.08);
    b.add(headboard);
    const mattress = new THREE.Mesh(track(new THREE.BoxGeometry(w - 0.16, 0.24, d - 0.2)), creamMat);
    mattress.position.y = 0.52;
    b.add(mattress);
    const quiltMat = track(
      new THREE.MeshStandardMaterial({ color: quiltHex, roughness: 0.85, metalness: 0.0 }),
    );
    const quilt = new THREE.Mesh(
      track(new THREE.BoxGeometry(w - 0.12, 0.26, d * 0.62)),
      quiltMat,
    );
    quilt.position.set(0, 0.54, d * 0.16);
    b.add(quilt);
    [-w * 0.25, w * 0.25].forEach((px) => {
      const pillow = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.16, 0.4)), creamMat);
      pillow.position.set(px, 0.7, -d * 0.32);
      b.add(pillow);
    });
    root.add(b);
  };
  buildBed(-10.8, -7.8, 2.75, 2.55, 0x8e2430); // Parents' King Bed
  buildBed(-2.8, -7.8, 2.4, 2.35, 0xd49a38); // Grandparents' Charpai Bed
  buildBed(-12.0, 6.5, 1.95, 2.35, 0x2a5b84); // Sibling's Bed

  // 7. Godrej Steel Almirahs (Cupboard Hiding Spots!)
  const buildAlmirah = (x: number, z: number, colorHex: number) => {
    const a = new THREE.Group();
    a.position.set(x, 0, z);
    const bodyMat = track(
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.45 }),
    );
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(1.45, 2.15, 0.85)), bodyMat);
    body.position.y = 1.075;
    a.add(body);
    const seam = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 2.0, 0.04)), ironMat);
    seam.position.set(0, 1.08, 0.43);
    a.add(seam);
    const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.28, 0.08)), steelMat);
    handle.position.set(0.12, 1.15, 0.45);
    a.add(handle);
    const mirror = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.45, 1.15)),
      track(new THREE.MeshStandardMaterial({ color: 0xbfd4e2, roughness: 0.08, metalness: 0.92 })),
    );
    mirror.position.set(-0.36, 1.25, 0.435);
    a.add(mirror);
    root.add(a);
  };
  buildAlmirah(-6.5, -9.3, 0x6c7c71); // Classic Olive Godrej Almirah
  buildAlmirah(4.3, -9.2, 0x5c361d); // Grandpa's Teak Cupboard

  // 8. Parents' Dressing Table + Security Deadbolt Switch Box
  const dresser = new THREE.Group();
  dresser.position.set(-12.4, 0, -4.2);
  const dBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.88, 1.75)), teakMat);
  dBody.position.y = 0.44;
  dresser.add(dBody);
  const dMirror = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.1, 0.9, 0.85)),
    track(new THREE.MeshStandardMaterial({ color: 0xc5d8e5, roughness: 0.1, metalness: 0.85 })),
  );
  dMirror.position.set(-0.35, 1.32, 0);
  dresser.add(dMirror);
  // Security Deadbolt Switch Box on dresser
  const switchBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.34, 0.28)), ironMat);
  switchBox.position.set(0.2, 1.06, 0.45);
  dresser.add(switchBox);
  const deadboltLampMat = track(
    new THREE.MeshStandardMaterial({
      color: level.requiresDeadbolt ? 0xef4444 : 0x22c55e,
      emissive: level.requiresDeadbolt ? 0xef4444 : 0x22c55e,
      emissiveIntensity: 1.8,
    }),
  );
  const switchLamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 10, 10)), deadboltLampMat);
  switchLamp.position.set(0.32, 1.12, 0.45);
  dresser.add(switchLamp);
  root.add(dresser);

  // 9. Sibling's Study Desk + Curtain Hiding Spots
  const desk = new THREE.Group();
  desk.position.set(-12.2, 0, 2.7);
  const deskTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.08, 1.35)), teakMat);
  deskTop.position.y = 0.78;
  desk.add(deskTop);
  const deskSide = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.78, 0.12)), darkTeakMat);
  deskSide.position.set(0, 0.39, 0.58);
  desk.add(deskSide);
  const deskSide2 = deskSide.clone();
  deskSide2.position.z = -0.58;
  desk.add(deskSide2);
  const lampShade = new THREE.Mesh(track(new THREE.ConeGeometry(0.16, 0.22, 10)), marigoldMat);
  lampShade.position.set(-0.25, 1.12, -0.35);
  desk.add(lampShade);
  root.add(desk);

  // Draped Curtain Hiding Spots
  const buildCurtain = (x: number, z: number, rotY: number, mat: THREE.Material) => {
    const c = new THREE.Group();
    c.position.set(x, 0, z);
    c.rotation.y = rotY;
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8)), brassMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.y = 2.45;
    c.add(rod);
    for (let i = -2; i <= 2; i++) {
      const fold = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.13, 0.16, 2.38, 8)),
        mat,
      );
      fold.position.set(i * 0.24, 1.2, 0);
      c.add(fold);
    }
    root.add(c);
  };
  buildCurtain(-6.0, 7.6, 0, tealFabricMat);
  buildCurtain(6.2, -8.8, Math.PI / 2, marigoldMat);

  // 10. Staircase steps & Secret Linen Chute Hatch
  const stairs = new THREE.Group();
  stairs.position.set(-12.6, 0, -0.2);
  for (let i = 0; i < 6; i++) {
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 0.22, 0.45)), teakMat);
    step.position.set(0, 0.11 + i * 0.22, -1.1 + i * 0.44);
    stairs.add(step);
  }
  root.add(stairs);

  // Balcony Potted Tulsi & Bougainvillea Plants
  const potMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb85838, roughness: 0.85, metalness: 0.0 }),
  );
  const leafMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2d7a47, roughness: 0.75, metalness: 0.0 }),
  );
  const bloomMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9468f, roughness: 0.7, metalness: 0.0 }),
  );
  [
    [-4.5, 10.6],
    [0.2, 10.7],
    [12.4, 10.6],
  ].forEach(([px, pz]) => {
    const pGrp = new THREE.Group();
    pGrp.position.set(px, 0, pz);
    const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 10)), potMat);
    pot.position.y = 0.21;
    pGrp.add(pot);
    const bush = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.36, 0)), leafMat);
    bush.position.y = 0.68;
    pGrp.add(bush);
    const flower = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.18, 0)), bloomMat);
    flower.position.set(0.18, 0.88, 0.1);
    pGrp.add(flower);
    root.add(pGrp);
  });

  // Rotating Overhead Ceiling Fans (Living Room & Grandparents' Room)
  const ceilingFans: THREE.Object3D[] = [];
  const buildCeilingFan = (x: number, z: number) => {
    const fan = new THREE.Group();
    fan.position.set(x, 3.05, z);
    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 12)), brassMat);
    fan.add(hub);
    for (let i = 0; i < 3; i++) {
      const bladePivot = new THREE.Group();
      bladePivot.rotation.y = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.025, 0.16)), darkTeakMat);
      blade.position.x = 0.56;
      bladePivot.add(blade);
      fan.add(bladePivot);
    }
    root.add(fan);
    ceilingFans.push(fan);
  };
  buildCeilingFan(-0.6, 4.4);
  buildCeilingFan(0.0, -5.6);

  // Extra Level-Specific Obstacles (laundry baskets, trunks, crates)
  const extraObstacleMeshes: THREE.Object3D[] = [];
  for (const obs of level.extraObstacles) {
    const grp = new THREE.Group();
    grp.position.set(obs.x, 0, obs.z);
    const h = obs.h ?? 0.85;
    const base = new THREE.Mesh(
      track(new THREE.BoxGeometry(obs.w, h, obs.d)),
      track(new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.72, metalness: 0.08 })),
    );
    base.position.y = h * 0.5;
    grp.add(base);
    const strap = new THREE.Mesh(
      track(new THREE.BoxGeometry(obs.w + 0.04, 0.1, obs.d + 0.04)),
      brassMat,
    );
    strap.position.y = h * 0.72;
    grp.add(strap);
    root.add(grp);
    extraObstacleMeshes.push(grp);
  }

  // Subtle floor markers for Hiding Spots (so player reads hiding spots naturally)
  const hidingSpotMarkers = new Map<string, THREE.Mesh>();
  const hideRingGeo = track(new THREE.RingGeometry(0.45, 0.58, 20));
  for (const spot of HIDING_SPOTS) {
    const hMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(hideRingGeo, hMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spot.x, 0.032, spot.z);
    root.add(ring);
    hidingSpotMarkers.set(spot.id, ring);
  }

  // Subtle amber interaction floor rings for Distractions
  const distRingGeo = track(new THREE.RingGeometry(0.42, 0.55, 20));
  for (const d of DISTRACTIONS) {
    if (d.type === 'deadbolt_switch' && !level.requiresDeadbolt) continue;
    const dMat = track(
      new THREE.MeshBasicMaterial({
        color: d.type === 'deadbolt_switch' ? 0xef4444 : 0xf59e0b,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(distRingGeo, dMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(d.x, 0.034, d.z);
    root.add(ring);
  }

  // Secret Passage glowing trapdoor rings
  for (const sp of level.secretPassages) {
    [sp.from, sp.to].forEach((pt) => {
      const pRing = new THREE.Mesh(
        track(new THREE.RingGeometry(0.42, 0.62, 18)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0xa855f7,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        ),
      );
      pRing.rotation.x = -Math.PI / 2;
      pRing.position.set(pt.x, 0.036, pt.z);
      root.add(pRing);
    });
  }

  // Escape Route glowing thresholds + Main Front Door frame
  const frontDoor = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 2.35, 0.18)), darkTeakMat);
  frontDoor.position.set(-3.4, 1.18, 8.42);
  root.add(frontDoor);
  const peephole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10)), brassMat);
  peephole.rotation.x = Math.PI / 2;
  peephole.position.set(-3.4, 1.55, 8.42);
  root.add(peephole);

  const exitPads = new Map<string, { ring: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
  for (const er of level.escapeRoutes) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: er.requiresKey || er.requiresRope || er.requiresDeadboltOff ? 0xf59e0b : 0x22c55e,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(track(new THREE.RingGeometry(0.65, 0.95, 24)), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(er.x, 0.04, er.z);
    root.add(ring);
    exitPads.set(er.id, { ring, mat });
  }

  // Item Pickups
  const pickupMeshes = new Map<string, THREE.Group>();
  for (const p of pickups) {
    const meshGrp = createPickupMesh(p.type, track);
    meshGrp.position.set(p.x, 0.45, p.z);
    root.add(meshGrp);
    pickupMeshes.set(p.id, meshGrp);
  }

  return {
    root,
    cutawayWalls,
    ceilingFans,
    diyaLights,
    tvScreenMat,
    cookerWeight,
    deadboltLampMat,
    exitPads,
    pickupMeshes,
    hidingSpotMarkers,
    extraObstacleMeshes,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

function createPickupMesh(
  type: ItemType,
  track: <T extends { dispose: () => void }>(d: T) => T,
): THREE.Group {
  const grp = new THREE.Group();
  const hex = parseInt(ITEM_META[type].color.replace('#', ''), 16);

  const glowRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.28, 0.42, 18)),
    track(
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = -0.4;
  grp.add(glowRing);

  const mainMat = track(
    new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.28,
      roughness: 0.35,
      metalness: type === 'house_key' ? 0.85 : 0.12,
    }),
  );

  if (type === 'house_key') {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.14, 0.035, 8, 16)), mainMat);
    const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.28, 0.04)), mainMat);
    blade.position.y = -0.22;
    grp.add(ring, blade);
  } else if (type === 'cake') {
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 12)), mainMat);
    const icing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 12)),
      track(new THREE.MeshStandardMaterial({ color: 0xfff5f7, roughness: 0.4 })),
    );
    icing.position.y = 0.12;
    const cherry = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.055, 8, 8)),
      track(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25 })),
    );
    cherry.position.y = 0.2;
    grp.add(base, icing, cherry);
  } else if (type === 'grandpa_specs') {
    const lensL = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.024, 8, 14)), mainMat);
    lensL.position.x = -0.14;
    const lensR = lensL.clone();
    lensR.position.x = 0.14;
    const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.03, 0.03)), mainMat);
    grp.add(lensL, lensR, bridge);
  } else if (type === 'balcony_rope') {
    const coil = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.07, 8, 16)), mainMat);
    coil.rotation.x = Math.PI / 2;
    grp.add(coil);
  } else if (type === 'red_pen') {
    const pen = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 0.48, 10)), mainMat);
    pen.rotation.z = Math.PI / 4;
    grp.add(pen);
  } else {
    // Book / Report Card / Money note
    const slab = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.1, 0.26)), mainMat);
    slab.rotation.x = 0.3;
    grp.add(slab);
  }

  return grp;
}

const sharedShadowTex = typeof document !== 'undefined' ? createContactShadowTexture() : null;

/**
 * Builds a composite 7-11 part stylized 3D character rig with grounded pivot,
 * soft contact shadow, vision cone (for enemies), and ability telegraphs.
 */
export function createCharacterRig(
  kind: 'player' | FamilyRole,
  outfitId: OutfitId = 'grounded_pajamas',
  visionRange = 0,
  visionHalfAngle = 0.65,
): CharacterRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const hitFlashMats: THREE.MeshStandardMaterial[] = [];

  // Grounded contact shadow disc
  if (sharedShadowTex) {
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 18),
      new THREE.MeshBasicMaterial({
        map: sharedShadowTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);
  }

  const outfit = OUTFITS.find((o) => o.id === outfitId) ?? OUTFITS[0];

  const palette = {
    player: {
      skin: 0xd99b6c,
      shirt: outfit.shirtColor,
      pants: outfit.pantsColor,
      accent: outfit.accentColor,
      hair: 0x1b1512,
      scaleY: 0.96,
    },
    mother: {
      skin: 0xd49464,
      shirt: 0xc81d4e, // Vibrant magenta-crimson silk saree
      pants: 0x991b3b,
      accent: 0xeab308, // Gold zari border
      hair: 0x181311,
      scaleY: 1.04,
    },
    father: {
      skin: 0xc9885b,
      shirt: 0xe6dcc8, // Crisp cream kurta/shirt
      pants: 0x2e3440,
      accent: 0x7c2d12, // Belt leather brown
      hair: 0x262322,
      scaleY: 1.12,
    },
    sibling: {
      skin: 0xdca072,
      shirt: 0xf59e0b,
      pants: 0x334155,
      accent: 0x06b6d4,
      hair: 0x1e1815,
      scaleY: 0.84,
    },
    grandmother: {
      skin: 0xd19468,
      shirt: 0xe8c5a0, // Soft cream-peach cotton saree
      pants: 0xd6ae87,
      accent: 0x9f1239,
      hair: 0xcbd5e1, // Silver bun
      scaleY: 0.92,
    },
    grandfather: {
      skin: 0xc8895e,
      shirt: 0xf8fafc, // Crisp white kurta-dhoti
      pants: 0xe2e8f0,
      accent: 0x78350f,
      hair: 0xd1d5db,
      scaleY: 0.98,
    },
  }[kind];

  const makeMat = (color: number, roughness = 0.7, metalness = 0.04) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    hitFlashMats.push(m);
    return m;
  };

  const skinMat = makeMat(palette.skin, 0.65);
  const shirtMat = makeMat(palette.shirt, 0.72);
  const pantsMat = makeMat(palette.pants, 0.8);
  const accentMat = makeMat(palette.accent, 0.35, 0.25);
  const hairMat = makeMat(palette.hair, 0.6);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });

  // Legs (pivoted at hip y = 0.52)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.13, 0.52, 0);
  const legMeshGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.48, 8);
  const lLegMesh = new THREE.Mesh(legMeshGeo, pantsMat);
  lLegMesh.position.y = -0.24;
  leftLeg.add(lLegMesh);
  const shoeGeo = new THREE.BoxGeometry(0.14, 0.09, 0.22);
  const lShoe = new THREE.Mesh(shoeGeo, hairMat);
  lShoe.position.set(0, -0.47, 0.04);
  leftLeg.add(lShoe);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.13, 0.52, 0);
  const rLegMesh = new THREE.Mesh(legMeshGeo, pantsMat);
  rLegMesh.position.y = -0.24;
  rightLeg.add(rLegMesh);
  const rShoe = new THREE.Mesh(shoeGeo, hairMat);
  rShoe.position.set(0, -0.47, 0.04);
  rightLeg.add(rShoe);
  bodyGroup.add(rightLeg);

  // Torso (saree skirt cone for mother/grandmother, tunic/kurta cylinder for others)
  if (kind === 'mother' || kind === 'grandmother') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.33, 0.66, 12), shirtMat);
    skirt.position.y = 0.52;
    bodyGroup.add(skirt);
    const blouse = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.42, 12), shirtMat);
    blouse.position.y = 1.02;
    bodyGroup.add(blouse);
    // Zari pallu sash
    const pallu = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.38), accentMat);
    pallu.position.set(0, 1.04, 0);
    pallu.rotation.z = 0.52;
    bodyGroup.add(pallu);
  } else {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.26, 0.64, 12), shirtMat);
    torso.position.y = 0.86;
    bodyGroup.add(torso);
    // Collar/belt accent
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.09, 12), accentMat);
    trim.position.y = 0.62;
    bodyGroup.add(trim);
  }

  // Arms
  const armGeo = new THREE.CylinderGeometry(0.068, 0.06, 0.46, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.3, 1.12, 0);
  const lArmMesh = new THREE.Mesh(armGeo, shirtMat);
  lArmMesh.position.y = -0.18;
  leftArm.add(lArmMesh);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skinMat);
  lHand.position.y = -0.42;
  leftArm.add(lHand);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.3, 1.12, 0);
  const rArmMesh = new THREE.Mesh(armGeo, shirtMat);
  rArmMesh.position.y = -0.18;
  rightArm.add(rArmMesh);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skinMat);
  rHand.position.y = -0.42;
  rightArm.add(rHand);
  bodyGroup.add(rightArm);

  // Character-specific iconic held prop
  let propMesh: THREE.Object3D | undefined;
  if (kind === 'mother') {
    // Wooden rolling pin / chappal hand prop
    const prop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.44, 8),
      makeMat(0x9a6035, 0.6),
    );
    prop.rotation.x = Math.PI / 2;
    prop.position.set(0, -0.42, 0.22);
    rightArm.add(prop);
    propMesh = prop;
  } else if (kind === 'father') {
    // Exaggerated Cartoon Belt Prop (coiled golden-buckled slapstick prop)
    const beltGrp = new THREE.Group();
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.05, 0.55),
      makeMat(0x5c260e, 0.5),
    );
    strap.position.set(0, -0.42, 0.26);
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.1, 0.12),
      makeMat(0xfbbf24, 0.25, 0.85),
    );
    buckle.position.set(0, -0.42, 0.54);
    beltGrp.add(strap, buckle);
    rightArm.add(beltGrp);
    propMesh = beltGrp;
  } else if (kind === 'grandfather') {
    const cane = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.025, 0.85, 8),
      makeMat(0x6b3e22, 0.55),
    );
    cane.position.set(0, -0.58, 0.12);
    rightArm.add(cane);
    propMesh = cane;
  }

  // Head + Hair + Expressive features
  const head = new THREE.Group();
  head.position.set(0, 1.4, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
  head.add(skull);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.position.y = 0.03;
  head.add(hairCap);

  // Eyes
  const eyeGeo = new THREE.SphereGeometry(0.028, 6, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.075, 0.02, 0.195);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.075;
  head.add(eyeL, eyeR);

  // Character-distinctive head details
  if (kind === 'mother') {
    // Traditional bun + white jasmine gajra + red bindi
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), hairMat);
    bun.position.set(0, 0.02, -0.22);
    head.add(bun);
    const gajra = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.03, 6, 12),
      makeMat(0xfffbeb, 0.8),
    );
    gajra.position.set(0, 0.02, -0.18);
    head.add(gajra);
    const bindi = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xdc2626 }),
    );
    bindi.position.set(0, 0.085, 0.215);
    head.add(bindi);
  } else if (kind === 'father') {
    // Iconic Indian Dad Moustache + Glasses
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.05), hairMat);
    stache.position.set(0, -0.055, 0.215);
    head.add(stache);
    const frameMat = makeMat(0x1f2937, 0.3, 0.6);
    const gL = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12), frameMat);
    gL.position.set(-0.075, 0.02, 0.215);
    const gR = gL.clone();
    gR.position.x = 0.075;
    head.add(gL, gR);
  } else if (kind === 'sibling') {
    // Cheeky backwards cap
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.23, 0.08, 12),
      accentMat,
    );
    cap.position.y = 0.14;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.18), accentMat);
    brim.position.set(0, 0.12, -0.2);
    head.add(cap, brim);
  } else if (kind === 'grandmother') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), hairMat);
    bun.position.set(0, 0.04, -0.21);
    head.add(bun);
  } else if (kind === 'grandfather') {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), hairMat);
    stache.position.set(0, -0.055, 0.21);
    head.add(stache);
  } else if (kind === 'player') {
    // Backpack accent for party gear!
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.16), accentMat);
    bag.position.set(0, 0.9, -0.24);
    bodyGroup.add(bag);
  }

  bodyGroup.add(head);
  bodyGroup.scale.set(1, palette.scaleY, 1);

  // Vision cone & Telegraph meshes for patrolling family members
  let visionCone: THREE.Mesh | undefined;
  let visionMat: THREE.MeshBasicMaterial | undefined;
  let telegraphRing: THREE.Mesh | undefined;
  let telegraphLine: THREE.Mesh | undefined;
  let alertHalo: THREE.Mesh | undefined;
  let alertHaloMat: THREE.MeshBasicMaterial | undefined;

  if (visionRange > 0) {
    // Wedge on XZ plane facing +Z
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const a = -visionHalfAngle + (i / segs) * (visionHalfAngle * 2);
      // Shape is XY, we rotate X by -PI/2 so +Y becomes -Z; let's map +Z via sin/cos
      shape.lineTo(Math.sin(a) * visionRange, -Math.cos(a) * visionRange);
    }
    shape.closePath();
    const coneGeo = new THREE.ShapeGeometry(shape);
    visionMat = new THREE.MeshBasicMaterial({
      color: kind === 'sibling' ? 0xfbbf24 : 0xf59e0b,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    visionCone = new THREE.Mesh(coneGeo, visionMat);
    visionCone.rotation.x = -Math.PI / 2;
    visionCone.position.y = 0.045;
    group.add(visionCone);

    // Overhead status halo ring
    alertHaloMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    alertHalo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 16), alertHaloMat);
    alertHalo.rotation.x = Math.PI / 2;
    alertHalo.position.y = 1.98;
    group.add(alertHalo);

    // Expanding telegraph ground ring (for Sneeze / Belt / Roti / Chappal windups)
    telegraphRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.0, 28),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.06;
    telegraphRing.visible = false;
    group.add(telegraphRing);

    // Aim sightline for Roti / Chappal
    telegraphLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 6.5),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    telegraphLine.rotation.x = -Math.PI / 2;
    telegraphLine.position.set(0, 0.07, 3.25);
    telegraphLine.visible = false;
    group.add(telegraphLine);
  }

  return {
    group,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    propMesh,
    visionCone,
    visionMat,
    telegraphRing,
    telegraphLine,
    alertHalo,
    alertHaloMat,
    hitFlashMats,
  };
}

export function createProjectileMesh(type: ProjectileType): THREE.Group {
  const grp = new THREE.Group();
  if (type === 'boomerang_roti') {
    const roti = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16),
      new THREE.MeshStandardMaterial({
        color: 0xe6b873,
        emissive: 0xb45309,
        emissiveIntensity: 0.22,
        roughness: 0.85,
      }),
    );
    const spot1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.07, 8),
      new THREE.MeshStandardMaterial({ color: 0x6b3e1a, roughness: 0.9 }),
    );
    spot1.position.set(0.14, 0, 0.1);
    const spot2 = spot1.clone();
    spot2.position.set(-0.15, 0, -0.08);
    grp.add(roti, spot1, spot2);
  } else if (type === 'flying_chappal') {
    // Iconic blue & white rubber Hawai Chappal!
    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.08, 0.62),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xef4444,
        emissiveIntensity: 0.25,
        roughness: 0.6,
      }),
    );
    const blueLayer = new THREE.Mesh(
      new THREE.BoxGeometry(0.29, 0.04, 0.63),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 }),
    );
    blueLayer.position.y = -0.04;
    const strapL = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.07, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 }),
    );
    strapL.position.set(-0.07, 0.06, -0.04);
    strapL.rotation.y = 0.35;
    const strapR = strapL.clone();
    strapR.position.x = 0.07;
    strapR.rotation.y = -0.35;
    grp.add(sole, blueLayer, strapL, strapR);
  } else if (type === 'sneeze_shockwave') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.14, 10, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.8,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    grp.add(ring);
  } else {
    // Belt Crack cartoonish arc wave
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.11, 8, 22, Math.PI * 1.1),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.85,
      }),
    );
    arc.rotation.x = Math.PI / 2;
    grp.add(arc);
  }
  return grp;
}
