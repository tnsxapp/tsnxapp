/**
 * Avatar 3D « figurine » (inspiré d'un jouet en vinyle mat) rendu avec three.js.
 * Le personnage est construit en volumes simples, éclairé doucement, puis rendu une fois
 * en image PNG transparente : aucune boucle d'animation, aucun coût batterie.
 */
import {
  ACESFilmicToneMapping,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  VSMShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer,
  type Material,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AvatarConfig, AvatarHair } from '../../core/types';
import { DEFAULT_HAIR_COLOR } from './palette';

export const SKIN_3D = ['#F3D5C0', '#E9BE9C', '#D29A76', '#B07A57', '#865637', '#5A3A25'];

const DENIM = '#4F6A8B';
const DENIM_CUFF = '#5D7999';
const SHOE = '#F4EFE6';
const SOLE = '#E4DDD1';

/** Matière mate type vinyle / pâte : très peu de reflets, beaucoup de douceur. */
const matte = (color: string, roughness = 0.82) => new MeshStandardMaterial({ color: new Color(color), roughness, metalness: 0 });

function mesh(geo: ConstructorParameters<typeof Mesh>[0], mat: Material, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ——— Cheveux ———

const R = 1.3; // rayon de la tête
const HEAD_SCALE: [number, number, number] = [1.0, 1.1, 0.98];

/**
 * Calotte : demi-sphère un peu plus grande que la tête, basculée vers l'arrière.
 * Son bord avant forme naturellement une frange bien droite au-dessus des yeux.
 */
function cap(mat: Material, headY: number, grow = 1.07, tilt = -0.28): Object3D {
  const geo = new SphereGeometry(R * grow, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2);
  const m = mesh(geo, mat, 0, headY, 0);
  m.scale.set(...HEAD_SCALE);
  m.rotation.x = tilt;
  (m.material as MeshStandardMaterial).side = DoubleSide;
  return m;
}

/**
 * Volume de cheveux autour de la tête : coque ellipsoïde ouverte devant (bords arrondis
 * qui suivent la forme du crâne) et coupée bien droite en bas.
 * `gap` = ouverture devant (radians) ; `down` = hauteur de coupe (0,5 = mi-tête, 0,8 = menton).
 */
function shell(mat: Material, headY: number, down: number, gap = 2.15, grow = 1.11): Object3D {
  const front = Math.PI / 2; // dans SphereGeometry, phi = π/2 regarde vers l'avant (+z)
  const top = 0.22; // le dessus est couvert par la calotte : pas de jonction visible
  const geo = new SphereGeometry(R * grow, 72, 40, front + gap / 2, Math.PI * 2 - gap, Math.PI * top, Math.PI * (down - top));
  const m = mesh(geo, mat, 0, headY, 0);
  m.scale.set(HEAD_SCALE[0] * 1.02, HEAD_SCALE[1], HEAD_SCALE[2]);
  (m.material as MeshStandardMaterial).side = DoubleSide;
  return m;
}

/** Raie au milieu : léger creux sombre sur le dessus. */
function part(headY: number, color: string): Object3D {
  const p = mesh(
    new CapsuleGeometry(0.03, 0.75, 4, 8),
    matte(new Color(color).multiplyScalar(0.55).getStyle(), 0.95),
    0,
    headY + 1.2,
    0.62,
  );
  p.rotation.x = -0.95;
  return p;
}

function buildHair(hair: AvatarHair, headY: number, color: string): Object3D {
  const mat = matte(color, 0.86);
  const g = new Group();
  switch (hair) {
    case 'long': // carré jusqu'au menton, comme la référence
      g.add(cap(mat, headY, 1.1, -0.3), shell(mat, headY, 0.82, 1.8, 1.14), part(headY, color));
      break;
    case 'short':
      g.add(cap(mat, headY, 1.06, -0.32), shell(mat, headY, 0.6, 3.5, 1.08), part(headY, color));
      break;
    case 'buzz':
      g.add(cap(matte(new Color(color).lerp(new Color('#8a7a70'), 0.18).getStyle(), 0.9), headY, 1.025, -0.42));
      break;
    case 'curly': {
      g.add(cap(mat, headY, 1.05, -0.36));
      const r = R * 1.1;
      for (let i = 0; i < 34; i++) {
        const t = Math.acos(1 - (i + 0.5) / 34);
        const ph = i * 2.39996;
        const y = Math.cos(t);
        if (y < 0.18) continue;
        const sn = Math.sin(t);
        const x = Math.cos(ph) * sn * r;
        const z = Math.sin(ph) * sn * r * 0.96;
        if (z > 0.55 && y < 0.55) continue; // garder le front et les yeux dégagés
        g.add(mesh(new SphereGeometry(0.4, 20, 14), mat, x, headY + 0.05 + y * r * 1.08, z));
      }
      break;
    }
    case 'ponytail': {
      g.add(cap(mat, headY), shell(mat, headY, 0.6, 3.5, 1.08), part(headY, color));
      const tie = mesh(new SphereGeometry(0.34, 20, 14), mat, 0, headY + 0.35, -1.42);
      const tail = mesh(new CapsuleGeometry(0.33, 1.25, 8, 16), mat, 0, headY - 0.55, -1.55);
      tail.rotation.x = 0.22;
      g.add(tie, tail);
      break;
    }
    case 'bun':
      g.add(cap(mat, headY), shell(mat, headY, 0.6, 3.5, 1.08), part(headY, color));
      g.add(mesh(new SphereGeometry(0.62, 28, 20), mat, 0, headY + 1.62, -0.35));
      break;
  }
  return g;
}

// ——— Personnage ———

export function buildFigure(cfg: AvatarConfig | null): Group {
  const fig = new Group();
  const skinHex = cfg ? (SKIN_3D[cfg.skin] ?? SKIN_3D[2]) : SKIN_3D[1];
  const skin = matte(skinHex, 0.78);
  const outfitHex = cfg ? cfg.outfit : '#FF0F57';
  const outfit = matte(outfitHex, 0.92);
  const outfitDark = matte(new Color(outfitHex).multiplyScalar(0.8).getStyle(), 0.92);
  const f = cfg?.gender === 'f';
  const torsoW = f ? 2.42 : 2.7;
  const headY = 6.82;

  // Baskets épaisses claires
  for (const s of [-1, 1]) {
    fig.add(mesh(new RoundedBoxGeometry(0.88, 0.62, 1.38, 5, 0.28), matte(SHOE, 0.86), s * 0.52, 0.42, 0.16));
    fig.add(mesh(new RoundedBoxGeometry(0.94, 0.22, 1.44, 3, 0.1), matte(SOLE, 0.9), s * 0.52, 0.11, 0.16));
  }
  // Pantalon droit et revers
  for (const s of [-1, 1]) {
    fig.add(mesh(new CylinderGeometry(0.48, 0.45, 2.15, 32), matte(DENIM, 0.95), s * 0.52, 1.98, 0));
    fig.add(mesh(new CylinderGeometry(0.5, 0.5, 0.32, 32), matte(DENIM_CUFF, 0.95), s * 0.52, 0.98, 0));
  }
  // Sweat ample (uni) et col de capuche
  fig.add(mesh(new RoundedBoxGeometry(torsoW, 2.3, 1.62, 6, 0.55), outfit, 0, 4.18, 0));
  const collar = mesh(new TorusGeometry(0.52, 0.2, 16, 40), outfitDark, 0, 5.3, 0.04);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.2, 1, 0.9);
  fig.add(collar);
  // Manches et mains
  for (const s of [-1, 1]) {
    const arm = mesh(new CapsuleGeometry(0.34, 1.45, 8, 20), outfit, s * (torsoW / 2 + 0.18), 4.2, 0);
    arm.rotation.z = s * 0.07;
    fig.add(arm);
    const hand = mesh(new SphereGeometry(0.25, 20, 16), skin, s * (torsoW / 2 + 0.25), 2.96, 0.02);
    hand.scale.set(0.9, 1.25, 0.8);
    fig.add(hand);
  }
  // Tête : grosse, posée sur le col ; visage nu et deux grands yeux noirs
  fig.add(mesh(new CylinderGeometry(0.3, 0.32, 0.4, 20), skin, 0, 5.45, 0));
  const head = mesh(new SphereGeometry(R, 64, 48), skin, 0, headY, 0);
  head.scale.set(...HEAD_SCALE);
  fig.add(head);
  for (const s of [-1, 1]) {
    const eye = mesh(new SphereGeometry(0.19, 24, 16), matte('#141416', 0.5), s * 0.5, headY - 0.12, R * 0.93);
    eye.scale.set(1, 1.05, 0.42);
    fig.add(eye);
  }
  if (cfg) fig.add(buildHair(cfg.hair, headY, cfg.hairColor ?? DEFAULT_HAIR_COLOR));
  else {
    // Casque neutre tant que l'avatar n'est pas personnalisé
    const helmet = cap(outfit, headY, 1.1, -0.22);
    const brim = mesh(new TorusGeometry(R * 1.1, 0.08, 12, 64), outfitDark, 0, headY, 0);
    brim.rotation.x = Math.PI / 2 - 0.22;
    brim.scale.set(1, 0.98, 1);
    fig.add(helmet, brim);
  }
  return fig;
}

export interface RenderOptions {
  width: number;
  height: number;
  /** 'body' : personnage entier ; 'head' : tête seule (vignettes de coiffure) */
  framing?: 'body' | 'head';
  /** Angle de vue horizontal (radians), 0 = de face */
  yaw?: number;
}

let renderer: WebGLRenderer | null = null;

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Rend le personnage en PNG transparent (data URL). */
export function renderAvatar(cfg: AvatarConfig | null, { width, height, yaw = -0.18, framing = 'body' }: RenderOptions): string {
  if (!renderer) {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = VSMShadowMap;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
  }
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);

  const scene = new Scene();
  const fig = buildFigure(cfg);
  fig.rotation.y = yaw;
  scene.add(fig);

  // Ombre portée douce au sol (seule l'ombre est visible, le sol reste transparent)
  const ground = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Éclairage de studio doux : ciel/sol + lumière principale + débouchage + contre-jour
  scene.add(new HemisphereLight(0xfff6ea, 0x8a7f74, 1.55));
  const key = new DirectionalLight(0xffffff, 2.2);
  key.position.set(-4, 14, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 14;
  key.shadow.blurSamples = 24;
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 10;
  key.shadow.camera.bottom = -2;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new DirectionalLight(0xfff1e0, 0.55);
  fill.position.set(8, 5, 6);
  scene.add(fill);
  const rim = new DirectionalLight(0xffffff, 0.7);
  rim.position.set(2, 9, -9);
  scene.add(rim);

  // Caméra un peu longue focale, légèrement plongeante : rendu « figurine posée »
  const camera = new PerspectiveCamera(framing === 'head' ? 15 : 20, width / height, 0.1, 200);
  if (framing === 'head') {
    camera.position.set(0, 7.6, 18);
    camera.lookAt(0, 7.05, 0);
  } else {
    camera.position.set(0, 5.6, 30);
    camera.lookAt(0, 4.2, 0);
  }

  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');

  scene.traverse((o) => {
    const m = o as Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
  });
  return url;
}
