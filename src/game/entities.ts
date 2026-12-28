import * as THREE from 'three';
import { EnemyKind, MobKind, VillagerProfession } from './types';
import { VILLAGER_PROFESSIONS } from './villagerAi';

export interface PlayerRig {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  heldBlock: THREE.Mesh;
  heldItemSlot: THREE.Group;
}

// Shared lightweight box geometry cache for mob parts (better Android memory & draw speed)
const _boxGeoCache = new Map<string, THREE.BoxGeometry>();
function boxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w},${h},${d}`;
  let g = _boxGeoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    _boxGeoCache.set(key, g);
  }
  return g;
}

const _shadowDiscGeo = new THREE.CircleGeometry(0.45, 12);
const _shadowDiscMat = new THREE.MeshBasicMaterial({
  color: 0x000000,
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
});

// Composite multi-part voxel player model with classic layered details
export function createPlayerRig(): PlayerRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b18a, roughness: 0.85, metalness: 0.0 });
  const skinShadeMat = new THREE.MeshStandardMaterial({ color: 0xd19c74, roughness: 0.88, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.92, metalness: 0.0 });
  const hairHiMat = new THREE.MeshStandardMaterial({ color: 0x523927, roughness: 0.9, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2d8a9e, roughness: 0.78, metalness: 0.05 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x226d7d, roughness: 0.82, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x34497a, roughness: 0.85, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.6, metalness: 0.15 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8, metalness: 0.05 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.0 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.1 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x4a311e, roughness: 0.85, metalness: 0.05 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xf0b949, roughness: 0.3, metalness: 0.7 });

  const torso = new THREE.Mesh(boxGeo(0.5, 0.7, 0.26), shirtMat);
  torso.position.y = 1.07;
  torso.castShadow = true;
  group.add(torso);

  // Subtle jacket collar
  const collar = new THREE.Mesh(boxGeo(0.32, 0.07, 0.28), cuffMat);
  collar.position.set(0, 1.39, 0);
  group.add(collar);

  // Leather belt + metallic buckle
  const belt = new THREE.Mesh(boxGeo(0.52, 0.08, 0.28), beltMat);
  belt.position.y = 0.76;
  const buckle = new THREE.Mesh(boxGeo(0.12, 0.08, 0.04), buckleMat);
  buckle.position.set(0, 0.76, 0.14);
  group.add(belt, buckle);

  const head = new THREE.Group();
  head.position.set(0, 1.42, 0);
  const skull = new THREE.Mesh(boxGeo(0.44, 0.44, 0.44), skinMat);
  skull.position.y = 0.22;
  skull.castShadow = true;
  head.add(skull);

  const nose = new THREE.Mesh(boxGeo(0.08, 0.06, 0.04), skinShadeMat);
  nose.position.set(0, 0.18, 0.22);
  head.add(nose);

  const hair = new THREE.Mesh(boxGeo(0.47, 0.14, 0.47), hairMat);
  hair.position.y = 0.4;
  const hairBang = new THREE.Mesh(boxGeo(0.46, 0.08, 0.12), hairHiMat);
  hairBang.position.set(0, 0.35, 0.19);
  const hairBack = new THREE.Mesh(boxGeo(0.47, 0.26, 0.12), hairMat);
  hairBack.position.set(0, 0.26, -0.19);
  const sideL = new THREE.Mesh(boxGeo(0.06, 0.16, 0.24), hairMat);
  sideL.position.set(-0.21, 0.3, -0.06);
  const sideR = new THREE.Mesh(boxGeo(0.06, 0.16, 0.24), hairMat);
  sideR.position.set(0.21, 0.3, -0.06);
  head.add(hair, hairBang, hairBack, sideL, sideR);

  // Expressive voxel eyes (sclera + iris)
  const eyeWhiteL = new THREE.Mesh(boxGeo(0.11, 0.06, 0.03), eyeWhiteMat);
  eyeWhiteL.position.set(-0.1, 0.23, 0.218);
  const eyeWhiteR = new THREE.Mesh(boxGeo(0.11, 0.06, 0.03), eyeWhiteMat);
  eyeWhiteR.position.set(0.1, 0.23, 0.218);
  const eyeL = new THREE.Mesh(boxGeo(0.06, 0.06, 0.04), eyeMat);
  eyeL.position.set(-0.085, 0.23, 0.22);
  const eyeR = new THREE.Mesh(boxGeo(0.06, 0.06, 0.04), eyeMat);
  eyeR.position.set(0.085, 0.23, 0.22);
  head.add(eyeWhiteL, eyeWhiteR, eyeL, eyeR);
  group.add(head);

  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.38, 0);
    const sleeve = new THREE.Mesh(boxGeo(0.19, 0.25, 0.21), shirtMat);
    sleeve.position.y = -0.125;
    const cuff = new THREE.Mesh(boxGeo(0.2, 0.05, 0.22), cuffMat);
    cuff.position.y = -0.25;
    const forearm = new THREE.Mesh(boxGeo(0.17, 0.36, 0.19), skinMat);
    forearm.position.y = -0.44;
    sleeve.castShadow = true;
    forearm.castShadow = true;
    arm.add(sleeve, cuff, forearm);
    return arm;
  };
  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);

  const heldBlock = new THREE.Mesh(
    boxGeo(0.24, 0.24, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xb58d53, roughness: 0.8 }),
  );
  heldBlock.position.set(0, -0.58, 0.14);
  heldBlock.visible = false;
  rightArm.add(heldBlock);

  const heldItemSlot = new THREE.Group();
  heldItemSlot.position.set(0, -0.56, 0.16);
  rightArm.add(heldItemSlot);

  group.add(leftArm, rightArm);

  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.72, 0);
    const thigh = new THREE.Mesh(boxGeo(0.21, 0.56, 0.22), pantsMat);
    thigh.position.y = -0.28;
    const shoe = new THREE.Mesh(boxGeo(0.22, 0.12, 0.26), shoeMat);
    shoe.position.set(0, -0.62, 0.02);
    const sole = new THREE.Mesh(boxGeo(0.23, 0.04, 0.27), soleMat);
    sole.position.set(0, -0.7, 0.02);
    thigh.castShadow = true;
    shoe.castShadow = true;
    leg.add(thigh, shoe, sole);
    return leg;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  group.add(leftLeg, rightLeg);

  return { group, head, leftArm, rightArm, leftLeg, rightLeg, heldBlock, heldItemSlot };
}

export interface MobRig {
  group: THREE.Group;
  bodyParts: THREE.Mesh[];
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  legs: THREE.Group[];
  wings?: [THREE.Group, THREE.Group];
  tail?: THREE.Group;
  woolMesh?: THREE.Mesh;
  collarMesh?: THREE.Mesh;
  carriedBlockMesh?: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
}

export type EnemyRig = MobRig;

export function createEnemyRig(kind: EnemyKind): EnemyRig {
  return createMobRig(kind);
}

export function createMobRig(kind: MobKind, variantColor?: number): MobRig {
  const group = new THREE.Group();
  const bodyParts: THREE.Mesh[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const legs: THREE.Group[] = [];

  const trackMat = (params: THREE.MeshStandardMaterialParameters) => {
    const mat = new THREE.MeshStandardMaterial(params);
    flashMaterials.push(mat);
    return mat;
  };

  const trackMesh = (w: number, h: number, d: number, mat: THREE.MeshStandardMaterial) => {
    const m = new THREE.Mesh(boxGeo(w, h, d), mat);
    m.castShadow = true;
    bodyParts.push(m);
    return m;
  };

  const addQuadLegs = (
    xOff: number,
    zFront: number,
    zBack: number,
    w: number,
    h: number,
    mat: THREE.MeshStandardMaterial,
  ) => {
    const coords: [number, number][] = [
      [-xOff, zFront],
      [xOff, zFront],
      [-xOff, zBack],
      [xOff, zBack],
    ];
    for (const [lx, lz] of coords) {
      const leg = new THREE.Group();
      leg.position.set(lx, h, lz);
      const mesh = trackMesh(w, h, w, mat);
      mesh.position.y = -h / 2;
      leg.add(mesh);
      group.add(leg);
      legs.push(leg);
    }
  };

  const addEyes = (
    parent: THREE.Group,
    xOff: number,
    y: number,
    z: number,
    w: number,
    h: number,
    mat: THREE.MeshStandardMaterial,
  ) => {
    const eL = trackMesh(w, h, 0.04, mat);
    eL.position.set(-xOff, y, z);
    const eR = trackMesh(w, h, 0.04, mat);
    eR.position.set(xOff, y, z);
    parent.add(eL, eR);
  };

  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const head = new THREE.Group();

  let wings: [THREE.Group, THREE.Group] | undefined;
  let tail: THREE.Group | undefined;
  let woolMesh: THREE.Mesh | undefined;
  let collarMesh: THREE.Mesh | undefined;
  let carriedBlockMesh: THREE.Mesh | undefined;
  let shadowScale = 1.0;

  if (kind === 'cow') {
    const hide = trackMat({ color: variantColor ?? 0x4b3626, roughness: 0.9 });
    const patch = trackMat({ color: 0xdedad2, roughness: 0.9 });
    const snoutMat = trackMat({ color: 0xc2a99c, roughness: 0.85 });
    const eyeMat = trackMat({ color: 0x16181d, roughness: 0.3 });

    const body = trackMesh(0.72, 0.62, 1.08, hide);
    body.position.set(0, 0.86, 0);
    const patch1 = trackMesh(0.74, 0.28, 0.42, patch);
    patch1.position.set(0, 0.95, 0.16);
    group.add(body, patch1);

    head.position.set(0, 1.06, 0.56);
    const skull = trackMesh(0.46, 0.46, 0.42, hide);
    skull.position.set(0, 0.08, 0.2);
    const snout = trackMesh(0.32, 0.2, 0.12, snoutMat);
    snout.position.set(0, -0.02, 0.42);
    const hornL = trackMesh(0.08, 0.18, 0.08, patch);
    hornL.position.set(-0.24, 0.32, 0.16);
    const hornR = trackMesh(0.08, 0.18, 0.08, patch);
    hornR.position.set(0.24, 0.32, 0.16);
    addEyes(head, 0.14, 0.14, 0.41, 0.08, 0.06, eyeMat);
    head.add(skull, snout, hornL, hornR);
    group.add(head);

    addQuadLegs(0.22, 0.36, -0.36, 0.18, 0.56, hide);
    shadowScale = 1.25;
  } else if (kind === 'pig') {
    const pink = trackMat({ color: variantColor ?? 0xf1a5ad, roughness: 0.85 });
    const snoutMat = trackMat({ color: 0xd97d87, roughness: 0.8 });
    const eyeMat = trackMat({ color: 0x1e1e24, roughness: 0.3 });

    const body = trackMesh(0.6, 0.48, 0.88, pink);
    body.position.set(0, 0.58, 0);
    group.add(body);

    head.position.set(0, 0.72, 0.46);
    const skull = trackMesh(0.44, 0.42, 0.42, pink);
    skull.position.set(0, 0.04, 0.18);
    const snout = trackMesh(0.22, 0.16, 0.1, snoutMat);
    snout.position.set(0, -0.04, 0.4);
    addEyes(head, 0.13, 0.08, 0.39, 0.07, 0.06, eyeMat);
    head.add(skull, snout);
    group.add(head);

    addQuadLegs(0.18, 0.28, -0.28, 0.16, 0.36, pink);
    shadowScale = 1.05;
  } else if (kind === 'sheep') {
    const woolMat = trackMat({ color: variantColor ?? 0xf1f5f9, roughness: 0.96 });
    const skinMat = trackMat({ color: 0xc2a38a, roughness: 0.85 });
    const eyeMat = trackMat({ color: 0x1a1c22, roughness: 0.3 });

    const core = trackMesh(0.56, 0.48, 0.84, skinMat);
    core.position.set(0, 0.78, 0);
    woolMesh = trackMesh(0.7, 0.62, 0.98, woolMat);
    woolMesh.position.set(0, 0.8, 0);
    group.add(core, woolMesh);

    head.position.set(0, 0.95, 0.48);
    const skull = trackMesh(0.38, 0.38, 0.44, skinMat);
    skull.position.set(0, 0.05, 0.18);
    const cap = trackMesh(0.4, 0.14, 0.34, woolMat);
    cap.position.set(0, 0.24, 0.12);
    addEyes(head, 0.12, 0.08, 0.4, 0.07, 0.06, eyeMat);
    head.add(skull, cap);
    group.add(head);

    addQuadLegs(0.18, 0.28, -0.28, 0.16, 0.54, skinMat);
    shadowScale = 1.1;
  } else if (kind === 'chicken') {
    const white = trackMat({ color: 0xf8fafc, roughness: 0.9 });
    const beak = trackMat({ color: 0xf59e0b, roughness: 0.7 });
    const wattle = trackMat({ color: 0xef4444, roughness: 0.8 });
    const eyeMat = trackMat({ color: 0x18181b, roughness: 0.25 });

    const body = trackMesh(0.36, 0.34, 0.46, white);
    body.position.set(0, 0.44, 0);
    group.add(body);

    head.position.set(0, 0.64, 0.22);
    const skull = trackMesh(0.24, 0.28, 0.24, white);
    skull.position.set(0, 0.08, 0.04);
    const bill = trackMesh(0.18, 0.08, 0.14, beak);
    bill.position.set(0, 0.05, 0.19);
    const red = trackMesh(0.1, 0.1, 0.06, wattle);
    red.position.set(0, -0.02, 0.17);
    addEyes(head, 0.08, 0.12, 0.16, 0.05, 0.05, eyeMat);
    head.add(skull, bill, red);
    group.add(head);

    const wingL = new THREE.Group();
    wingL.position.set(-0.2, 0.56, 0);
    const wlM = trackMesh(0.06, 0.24, 0.34, white);
    wlM.position.y = -0.1;
    wingL.add(wlM);
    const wingR = new THREE.Group();
    wingR.position.set(0.2, 0.56, 0);
    const wrM = trackMesh(0.06, 0.24, 0.34, white);
    wrM.position.y = -0.1;
    wingR.add(wrM);
    group.add(wingL, wingR);
    wings = [wingL, wingR];

    const lLeg = new THREE.Group();
    lLeg.position.set(-0.1, 0.28, 0);
    const lMesh = trackMesh(0.08, 0.28, 0.08, beak);
    lMesh.position.y = -0.14;
    lLeg.add(lMesh);
    const rLeg = new THREE.Group();
    rLeg.position.set(0.1, 0.28, 0);
    const rMesh = trackMesh(0.08, 0.28, 0.08, beak);
    rMesh.position.y = -0.14;
    rLeg.add(rMesh);
    group.add(lLeg, rLeg);
    legs.push(lLeg, rLeg);
    shadowScale = 0.65;
  } else if (kind === 'horse') {
    const coat = trackMat({ color: variantColor ?? 0x784a2a, roughness: 0.85 });
    const mane = trackMat({ color: 0x261d17, roughness: 0.92 });
    const hoof = trackMat({ color: 0x1f1d1b, roughness: 0.7 });
    const muzzleMat = trackMat({ color: 0x4b3626, roughness: 0.88 });
    const eyeMat = trackMat({ color: 0x111317, roughness: 0.25 });

    const body = trackMesh(0.64, 0.56, 1.38, coat);
    body.position.set(0, 1.06, 0);
    group.add(body);

    head.position.set(0, 1.24, 0.58);
    const neck = trackMesh(0.28, 0.62, 0.34, coat);
    neck.position.set(0, 0.22, 0.14);
    neck.rotation.x = 0.42;
    const skull = trackMesh(0.32, 0.28, 0.44, coat);
    skull.position.set(0, 0.52, 0.34);
    const muzzle = trackMesh(0.24, 0.22, 0.24, muzzleMat);
    muzzle.position.set(0, 0.49, 0.62);
    const earL = trackMesh(0.08, 0.16, 0.08, coat);
    earL.position.set(-0.1, 0.72, 0.2);
    const earR = trackMesh(0.08, 0.16, 0.08, coat);
    earR.position.set(0.1, 0.72, 0.2);
    const maneM = trackMesh(0.12, 0.58, 0.12, mane);
    maneM.position.set(0, 0.28, -0.02);
    maneM.rotation.x = 0.42;
    addEyes(head, 0.16, 0.56, 0.34, 0.06, 0.06, eyeMat);
    head.add(neck, skull, muzzle, earL, earR, maneM);
    group.add(head);

    tail = new THREE.Group();
    tail.position.set(0, 1.26, -0.68);
    const tailM = trackMesh(0.14, 0.56, 0.14, mane);
    tailM.position.set(0, -0.26, -0.06);
    tail.add(tailM);
    group.add(tail);

    const horseLegCoords: [number, number][] = [
      [-0.21, 0.49],
      [0.21, 0.49],
      [-0.21, -0.49],
      [0.21, -0.49],
    ];
    for (const [lx, lz] of horseLegCoords) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.78, lz);
      const upper = trackMesh(0.19, 0.62, 0.19, coat);
      upper.position.y = -0.31;
      const cap = trackMesh(0.2, 0.16, 0.2, hoof);
      cap.position.y = -0.7;
      leg.add(upper, cap);
      group.add(leg);
      legs.push(leg);
    }
    shadowScale = 1.45;
  } else if (kind === 'wolf') {
    const fur = trackMat({ color: variantColor ?? 0xd1d5db, roughness: 0.9 });
    const chest = trackMat({ color: 0xe5e7eb, roughness: 0.92 });
    const collarMat = trackMat({ color: 0xef4444, roughness: 0.6 });
    const eyeMat = trackMat({ color: 0x18181b, roughness: 0.3 });

    const body = trackMesh(0.38, 0.36, 0.78, fur);
    body.position.set(0, 0.58, 0);
    const mane = trackMesh(0.46, 0.42, 0.36, chest);
    mane.position.set(0, 0.6, 0.24);
    collarMesh = trackMesh(0.44, 0.1, 0.1, collarMat);
    collarMesh.position.set(0, 0.62, 0.42);
    collarMesh.visible = false;
    group.add(body, mane, collarMesh);

    head.position.set(0, 0.66, 0.44);
    const skull = trackMesh(0.34, 0.32, 0.32, fur);
    skull.position.set(0, 0.04, 0.14);
    const snout = trackMesh(0.18, 0.14, 0.2, chest);
    snout.position.set(0, -0.02, 0.34);
    const earL = trackMesh(0.1, 0.12, 0.06, fur);
    earL.position.set(-0.12, 0.24, 0.08);
    const earR = trackMesh(0.1, 0.12, 0.06, fur);
    earR.position.set(0.12, 0.24, 0.08);
    addEyes(head, 0.1, 0.08, 0.3, 0.06, 0.05, eyeMat);
    head.add(skull, snout, earL, earR);
    group.add(head);

    tail = new THREE.Group();
    tail.position.set(0, 0.64, -0.38);
    const tailM = trackMesh(0.12, 0.12, 0.42, fur);
    tailM.position.set(0, 0.06, -0.18);
    tailM.rotation.x = 0.4;
    tail.add(tailM);
    group.add(tail);

    addQuadLegs(0.13, 0.26, -0.26, 0.11, 0.42, fur);
    shadowScale = 0.9;
  } else if (kind === 'cat') {
    const fur = trackMat({ color: variantColor ?? 0xf59e0b, roughness: 0.88 });
    const collarMat = trackMat({ color: 0x38bdf8, roughness: 0.6 });
    const eyeMat = trackMat({ color: 0x10b981, roughness: 0.25 });

    const body = trackMesh(0.28, 0.26, 0.66, fur);
    body.position.set(0, 0.44, 0);
    collarMesh = trackMesh(0.32, 0.08, 0.08, collarMat);
    collarMesh.position.set(0, 0.46, 0.32);
    collarMesh.visible = false;
    group.add(body, collarMesh);

    head.position.set(0, 0.54, 0.34);
    const skull = trackMesh(0.28, 0.24, 0.26, fur);
    skull.position.set(0, 0.02, 0.1);
    const earL = trackMesh(0.08, 0.1, 0.06, fur);
    earL.position.set(-0.1, 0.17, 0.06);
    const earR = trackMesh(0.08, 0.1, 0.06, fur);
    earR.position.set(0.1, 0.17, 0.06);
    addEyes(head, 0.08, 0.04, 0.23, 0.05, 0.05, eyeMat);
    head.add(skull, earL, earR);
    group.add(head);

    tail = new THREE.Group();
    tail.position.set(0, 0.48, -0.32);
    const tailM = trackMesh(0.08, 0.08, 0.36, fur);
    tailM.position.set(0, 0.12, -0.14);
    tailM.rotation.x = 0.7;
    tail.add(tailM);
    group.add(tail);

    addQuadLegs(0.1, 0.22, -0.22, 0.09, 0.32, fur);
    shadowScale = 0.7;
  } else if (kind === 'rabbit') {
    const fur = trackMat({ color: variantColor ?? 0xb48a64, roughness: 0.92 });
    const nose = trackMat({ color: 0xf9a8d4, roughness: 0.7 });
    const eyeMat = trackMat({ color: 0x18181b, roughness: 0.25 });

    const body = trackMesh(0.28, 0.26, 0.38, fur);
    body.position.set(0, 0.24, 0);
    group.add(body);

    head.position.set(0, 0.36, 0.18);
    const skull = trackMesh(0.24, 0.22, 0.24, fur);
    skull.position.set(0, 0.04, 0.06);
    const earL = trackMesh(0.07, 0.24, 0.05, fur);
    earL.position.set(-0.07, 0.24, 0.02);
    const earR = trackMesh(0.07, 0.24, 0.05, fur);
    earR.position.set(0.07, 0.24, 0.02);
    const noseM = trackMesh(0.06, 0.05, 0.04, nose);
    noseM.position.set(0, 0.01, 0.18);
    addEyes(head, 0.08, 0.07, 0.18, 0.04, 0.04, eyeMat);
    head.add(skull, earL, earR, noseM);
    group.add(head);

    addQuadLegs(0.09, 0.12, -0.12, 0.08, 0.14, fur);
    shadowScale = 0.55;
  } else if (kind === 'zombie') {
    const skin = trackMat({ color: 0x5c8c4c, roughness: 0.85 });
    const shirt = trackMat({ color: 0x3b606e, roughness: 0.9 });
    const pants = trackMat({ color: 0x2f3b52, roughness: 0.9 });
    const eye = trackMat({ color: 0x162413, roughness: 0.25, emissive: 0x1f3a12, emissiveIntensity: 0.35 });

    const torso = trackMesh(0.5, 0.68, 0.26, shirt);
    torso.position.y = 1.06;
    group.add(torso);

    head.position.set(0, 1.4, 0);
    const skull = trackMesh(0.42, 0.42, 0.42, skin);
    skull.position.y = 0.21;
    addEyes(head, 0.1, 0.22, 0.21, 0.09, 0.06, eye);
    head.add(skull);
    group.add(head);

    leftArm.position.set(-0.34, 1.32, 0);
    rightArm.position.set(0.34, 1.32, 0);
    const armL = trackMesh(0.18, 0.56, 0.18, skin);
    armL.position.set(0, 0, 0.24);
    armL.rotation.x = Math.PI / 2;
    const armR = trackMesh(0.18, 0.56, 0.18, skin);
    armR.position.set(0, 0, 0.24);
    armR.rotation.x = Math.PI / 2;
    leftArm.add(armL);
    rightArm.add(armR);
    group.add(leftArm, rightArm);

    leftLeg.position.set(-0.13, 0.72, 0);
    rightLeg.position.set(0.13, 0.72, 0);
    const legL = trackMesh(0.2, 0.72, 0.2, pants);
    legL.position.y = -0.36;
    const legR = trackMesh(0.2, 0.72, 0.2, pants);
    legR.position.y = -0.36;
    leftLeg.add(legL);
    rightLeg.add(legR);
    group.add(leftLeg, rightLeg);
    legs.push(leftLeg, rightLeg);
  } else if (kind === 'skeleton') {
    const bone = trackMat({ color: 0xd9d7cf, roughness: 0.75 });
    const dark = trackMat({ color: 0x202226, roughness: 0.35, emissive: 0x991b1b, emissiveIntensity: 0.6 });
    const bowWood = trackMat({ color: 0x6b4527, roughness: 0.85 });

    const spine = trackMesh(0.14, 0.7, 0.12, bone);
    spine.position.y = 1.08;
    const rib1 = trackMesh(0.42, 0.09, 0.22, bone);
    rib1.position.y = 1.3;
    const rib2 = trackMesh(0.38, 0.09, 0.2, bone);
    rib2.position.y = 1.12;
    group.add(spine, rib1, rib2);

    head.position.set(0, 1.44, 0);
    const skull = trackMesh(0.4, 0.4, 0.4, bone);
    skull.position.y = 0.2;
    addEyes(head, 0.09, 0.21, 0.2, 0.08, 0.07, dark);
    head.add(skull);
    group.add(head);

    leftArm.position.set(-0.28, 1.34, 0);
    rightArm.position.set(0.28, 1.34, 0);
    const armL = trackMesh(0.11, 0.56, 0.11, bone);
    armL.position.y = -0.28;
    const armR = trackMesh(0.11, 0.56, 0.11, bone);
    armR.position.set(0, 0, 0.22);
    armR.rotation.x = Math.PI / 2;
    const bow = trackMesh(0.08, 0.62, 0.08, bowWood);
    bow.position.set(0, 0, 0.46);
    leftArm.add(armL);
    rightArm.add(armR, bow);
    group.add(leftArm, rightArm);

    leftLeg.position.set(-0.11, 0.72, 0);
    rightLeg.position.set(0.11, 0.72, 0);
    const legL = trackMesh(0.11, 0.72, 0.11, bone);
    legL.position.y = -0.36;
    const legR = trackMesh(0.11, 0.72, 0.11, bone);
    legR.position.y = -0.36;
    leftLeg.add(legL);
    rightLeg.add(legR);
    group.add(leftLeg, rightLeg);
    legs.push(leftLeg, rightLeg);
  } else if (kind === 'creeper') {
    const moss = trackMat({ color: 0x3b8f39, roughness: 0.88 });
    const mossDark = trackMat({ color: 0x265e25, roughness: 0.92 });
    const core = trackMat({ color: 0x162413, roughness: 0.2, emissive: 0x8ef542, emissiveIntensity: 0.25 });

    const body = trackMesh(0.46, 0.86, 0.28, moss);
    body.position.y = 0.86;
    group.add(body);

    head.position.set(0, 1.29, 0);
    const skull = trackMesh(0.46, 0.46, 0.46, moss);
    skull.position.y = 0.23;
    const mouth = trackMesh(0.18, 0.14, 0.04, core);
    mouth.position.set(0, 0.12, 0.23);
    addEyes(head, 0.1, 0.27, 0.23, 0.1, 0.1, core);
    head.add(skull, mouth);
    group.add(head);

    addQuadLegs(0.14, 0.16, -0.16, 0.18, 0.42, mossDark);
  } else if (kind === 'spider') {
    const dark = trackMat({ color: 0x262024, roughness: 0.88 });
    const eyeRed = trackMat({ color: 0xef4444, roughness: 0.2, emissive: 0xdc2626, emissiveIntensity: 0.85 });

    const abdomen = trackMesh(0.62, 0.44, 0.66, dark);
    abdomen.position.set(0, 0.44, -0.34);
    const thorax = trackMesh(0.44, 0.34, 0.38, dark);
    thorax.position.set(0, 0.4, 0.12);
    group.add(abdomen, thorax);

    head.position.set(0, 0.42, 0.32);
    const skull = trackMesh(0.44, 0.36, 0.36, dark);
    skull.position.set(0, 0, 0.14);
    addEyes(head, 0.12, 0.06, 0.32, 0.08, 0.07, eyeRed);
    head.add(skull);
    group.add(head);

    // 8 splayed spider legs
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.24, 0.34, 0.22 - k * 0.18);
        const seg = trackMesh(0.56, 0.09, 0.09, dark);
        seg.position.set(side * 0.24, -0.12, 0);
        seg.rotation.z = side * -0.45;
        leg.add(seg);
        group.add(leg);
        legs.push(leg);
      }
    }
    shadowScale = 1.25;
  } else {
    // Enderman: tall slender dark figure with glowing purple eyes
    const obsidian = trackMat({ color: 0x121218, roughness: 0.85 });
    const eyePurple = trackMat({ color: 0xd8b4fe, roughness: 0.15, emissive: 0xa855f7, emissiveIntensity: 1.1 });

    const torso = trackMesh(0.44, 0.7, 0.22, obsidian);
    torso.position.y = 1.72;
    group.add(torso);

    head.position.set(0, 2.08, 0);
    const skull = trackMesh(0.42, 0.42, 0.42, obsidian);
    skull.position.y = 0.21;
    addEyes(head, 0.11, 0.18, 0.21, 0.12, 0.06, eyePurple);
    head.add(skull);
    group.add(head);

    leftArm.position.set(-0.28, 2.04, 0);
    rightArm.position.set(0.28, 2.04, 0);
    const armL = trackMesh(0.11, 1.38, 0.11, obsidian);
    armL.position.y = -0.69;
    const armR = trackMesh(0.11, 1.38, 0.11, obsidian);
    armR.position.y = -0.69;
    leftArm.add(armL);
    rightArm.add(armR);
    group.add(leftArm, rightArm);

    carriedBlockMesh = new THREE.Mesh(
      boxGeo(0.36, 0.36, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x6f9e42, roughness: 0.85 }),
    );
    carriedBlockMesh.position.set(0, 1.24, 0.42);
    carriedBlockMesh.visible = false;
    group.add(carriedBlockMesh);

    leftLeg.position.set(-0.11, 1.38, 0);
    rightLeg.position.set(0.11, 1.38, 0);
    const legL = trackMesh(0.11, 1.38, 0.11, obsidian);
    legL.position.y = -0.69;
    const legR = trackMesh(0.11, 1.38, 0.11, obsidian);
    legR.position.y = -0.69;
    leftLeg.add(legL);
    rightLeg.add(legR);
    group.add(leftLeg, rightLeg);
    legs.push(leftLeg, rightLeg);
  }

  // Keep leftLeg / rightLeg synced for legacy animation references
  if (!leftLeg.parent && legs.length >= 2) {
    // legs array drives quadrupeds & spider; keep dummy refs unused safely
  }

  const shadowDisc = new THREE.Mesh(_shadowDiscGeo, _shadowDiscMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  shadowDisc.scale.setScalar(shadowScale);
  group.add(shadowDisc);

  return {
    group,
    bodyParts,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    legs,
    wings,
    tail,
    woolMesh,
    collarMesh,
    carriedBlockMesh,
    flashMaterials,
  };
}

export interface VillagerRig {
  group: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  arms: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
}

export function createVillagerRig(profession: VillagerProfession, isBaby = false): VillagerRig {
  const meta = VILLAGER_PROFESSIONS[profession];
  const group = new THREE.Group();
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const trackMat = (params: THREE.MeshStandardMaterialParameters) => {
    const mat = new THREE.MeshStandardMaterial(params);
    flashMaterials.push(mat);
    return mat;
  };

  const skinMat = trackMat({ color: 0xc29572, roughness: 0.85 });
  const robeMat = trackMat({ color: meta.robeColor, roughness: 0.9 });
  const accentMat = trackMat({ color: meta.accentColor, roughness: 0.82 });
  const hatMat = trackMat({ color: meta.hatColor, roughness: 0.88 });
  const eyeMat = trackMat({ color: 0x163820, roughness: 0.25 });
  const browMat = trackMat({ color: 0x3b2618, roughness: 0.9 });
  const shoeMat = trackMat({ color: 0x2f251e, roughness: 0.85 });

  // Long classic villager robe body
  const robe = new THREE.Mesh(boxGeo(0.52, 0.88, 0.34), robeMat);
  robe.position.y = 0.98;
  robe.castShadow = true;
  group.add(robe);

  // Profession sash / apron accent
  const apron = new THREE.Mesh(boxGeo(0.46, 0.56, 0.08), accentMat);
  apron.position.set(0, 0.84, 0.16);
  group.add(apron);

  // Classic crossed villager arms in front of chest
  const arms = new THREE.Group();
  arms.position.set(0, 1.24, 0.06);
  const armL = new THREE.Mesh(boxGeo(0.18, 0.42, 0.18), robeMat);
  armL.position.set(-0.28, -0.1, 0.12);
  armL.rotation.x = -0.82;
  const armR = new THREE.Mesh(boxGeo(0.18, 0.42, 0.18), robeMat);
  armR.position.set(0.28, -0.1, 0.12);
  armR.rotation.x = -0.82;
  const armBar = new THREE.Mesh(boxGeo(0.52, 0.18, 0.18), robeMat);
  armBar.position.set(0, -0.22, 0.26);
  const hands = new THREE.Mesh(boxGeo(0.26, 0.16, 0.16), skinMat);
  hands.position.set(0, -0.22, 0.28);
  armL.castShadow = true;
  armR.castShadow = true;
  armBar.castShadow = true;
  arms.add(armL, armR, armBar, hands);
  group.add(arms);

  // Tall classic villager head with iconic prominent nose
  const head = new THREE.Group();
  head.position.set(0, 1.44, 0);
  const skull = new THREE.Mesh(boxGeo(0.46, 0.56, 0.46), skinMat);
  skull.position.y = 0.28;
  skull.castShadow = true;
  const nose = new THREE.Mesh(boxGeo(0.12, 0.22, 0.16), skinMat);
  nose.position.set(0, 0.18, 0.28);
  const brow = new THREE.Mesh(boxGeo(0.36, 0.06, 0.05), browMat);
  brow.position.set(0, 0.34, 0.23);
  const eyeL = new THREE.Mesh(boxGeo(0.08, 0.07, 0.04), eyeMat);
  eyeL.position.set(-0.11, 0.28, 0.23);
  const eyeR = new THREE.Mesh(boxGeo(0.08, 0.07, 0.04), eyeMat);
  eyeR.position.set(0.11, 0.28, 0.23);
  head.add(skull, nose, brow, eyeL, eyeR);

  // Distinct profession headgear (farmer brim hat, librarian cap, etc.)
  if (profession === 'farmer') {
    const brim = new THREE.Mesh(boxGeo(0.76, 0.07, 0.76), hatMat);
    brim.position.y = 0.5;
    const crown = new THREE.Mesh(boxGeo(0.48, 0.18, 0.48), hatMat);
    crown.position.y = 0.6;
    head.add(brim, crown);
  } else if (profession === 'librarian' || profession === 'cleric' || profession === 'fisherman') {
    const cap = new THREE.Mesh(boxGeo(0.49, 0.16, 0.49), hatMat);
    cap.position.y = 0.54;
    head.add(cap);
  } else {
    const band = new THREE.Mesh(boxGeo(0.48, 0.09, 0.48), hatMat);
    band.position.y = 0.48;
    head.add(band);
  }
  group.add(head);

  // Legs beneath robe
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.56, 0);
    const col = new THREE.Mesh(boxGeo(0.2, 0.56, 0.22), shoeMat);
    col.position.y = -0.28;
    col.castShadow = true;
    leg.add(col);
    return leg;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  group.add(leftLeg, rightLeg);

  const shadowDisc = new THREE.Mesh(_shadowDiscGeo, _shadowDiscMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  shadowDisc.scale.setScalar(0.95);
  group.add(shadowDisc);

  if (isBaby) {
    group.scale.setScalar(0.58);
  }

  return { group, head, leftLeg, rightLeg, arms, flashMaterials };
}

export interface IronGolemRig {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
}

export function createIronGolemRig(): IronGolemRig {
  const group = new THREE.Group();
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const trackMat = (params: THREE.MeshStandardMaterialParameters) => {
    const mat = new THREE.MeshStandardMaterial(params);
    flashMaterials.push(mat);
    return mat;
  };

  const ironMat = trackMat({ color: 0xd9d7d2, roughness: 0.55, metalness: 0.35 });
  const trimMat = trackMat({ color: 0x9ca3af, roughness: 0.65, metalness: 0.25 });
  const vineMat = trackMat({ color: 0x4d7c2b, roughness: 0.9 });
  const eyeMat = trackMat({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.55, roughness: 0.2 });

  // Broad upper chest + narrow waist
  const chest = new THREE.Mesh(boxGeo(1.06, 0.72, 0.58), ironMat);
  chest.position.y = 1.66;
  chest.castShadow = true;
  const waist = new THREE.Mesh(boxGeo(0.58, 0.34, 0.38), trimMat);
  waist.position.y = 1.14;
  waist.castShadow = true;
  const vine = new THREE.Mesh(boxGeo(0.32, 0.52, 0.08), vineMat);
  vine.position.set(0.28, 1.56, 0.29);
  group.add(chest, waist, vine);

  // Classic villager-like iron head
  const head = new THREE.Group();
  head.position.set(0, 2.02, 0.08);
  const skull = new THREE.Mesh(boxGeo(0.48, 0.54, 0.46), ironMat);
  skull.position.y = 0.27;
  skull.castShadow = true;
  const nose = new THREE.Mesh(boxGeo(0.12, 0.24, 0.16), trimMat);
  nose.position.set(0, 0.14, 0.28);
  const eyeL = new THREE.Mesh(boxGeo(0.09, 0.07, 0.04), eyeMat);
  eyeL.position.set(-0.11, 0.28, 0.23);
  const eyeR = new THREE.Mesh(boxGeo(0.09, 0.07, 0.04), eyeMat);
  eyeR.position.set(0.11, 0.28, 0.23);
  head.add(skull, nose, eyeL, eyeR);
  group.add(head);

  // Long heavy iron arms
  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.96, 0);
    const mesh = new THREE.Mesh(boxGeo(0.26, 1.48, 0.32), ironMat);
    mesh.position.y = -0.74;
    mesh.castShadow = true;
    arm.add(mesh);
    return arm;
  };
  const leftArm = makeArm(-0.66);
  const rightArm = makeArm(0.66);
  group.add(leftArm, rightArm);

  // Sturdy legs
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 1.0, 0);
    const mesh = new THREE.Mesh(boxGeo(0.32, 1.0, 0.32), ironMat);
    mesh.position.y = -0.5;
    mesh.castShadow = true;
    leg.add(mesh);
    return leg;
  };
  const leftLeg = makeLeg(-0.26);
  const rightLeg = makeLeg(0.26);
  group.add(leftLeg, rightLeg);

  const shadowDisc = new THREE.Mesh(_shadowDiscGeo, _shadowDiscMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  shadowDisc.scale.setScalar(1.65);
  group.add(shadowDisc);

  return { group, head, leftArm, rightArm, leftLeg, rightLeg, flashMaterials };
}

export interface RemotePlayerRig {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  nameSprite: THREE.Sprite;
  shirtMat: THREE.MeshStandardMaterial;
  heldMesh: THREE.Mesh;
  heldItemSlot: THREE.Group;
  nameTex: THREE.CanvasTexture;
  dispose: () => void;
}

function createNameTagTexture(name: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const label = name.slice(0, 18) || 'Pemain';
    ctx.font = 'bold 28px monospace';
    const textW = Math.min(228, ctx.measureText(label).width);
    const boxW = Math.max(96, textW + 28);
    const boxX = (canvas.width - boxW) / 2;
    ctx.fillStyle = 'rgba(10, 15, 24, 0.78)';
    ctx.fillRect(boxX, 10, boxW, 44);
    ctx.fillStyle = accentHex;
    ctx.fillRect(boxX, 10, 6, 44);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2 + 2, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createRemotePlayerRig(name: string, skinColor: string): RemotePlayerRig {
  const group = new THREE.Group();
  const disposables: (THREE.Material | THREE.BufferGeometry | THREE.Texture)[] = [];

  const trackMat = (params: THREE.MeshStandardMaterialParameters) => {
    const mat = new THREE.MeshStandardMaterial(params);
    disposables.push(mat);
    return mat;
  };

  const skinMat = trackMat({ color: 0xe6b893, roughness: 0.8 });
  const skinShadeMat = trackMat({ color: 0xcf9b72, roughness: 0.86 });
  const hairMat = trackMat({ color: 0x3f2a1d, roughness: 0.9 });
  const shirtMat = trackMat({ color: skinColor || '#22c55e', roughness: 0.78 });
  const beltMat = trackMat({ color: 0x3b2a1c, roughness: 0.85 });
  const buckleMat = trackMat({ color: 0xf0b949, roughness: 0.35, metalness: 0.65 });
  const pantsMat = trackMat({ color: 0x26466d, roughness: 0.85 });
  const shoeMat = trackMat({ color: 0x334155, roughness: 0.9 });
  const eyeWhiteMat = trackMat({ color: 0xf8fafc, roughness: 0.3 });
  const eyeMat = trackMat({ color: 0x0f172a, roughness: 0.4 });

  const torso = new THREE.Mesh(boxGeo(0.5, 0.68, 0.26), shirtMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  const belt = new THREE.Mesh(boxGeo(0.52, 0.08, 0.28), beltMat);
  belt.position.y = 0.76;
  const buckle = new THREE.Mesh(boxGeo(0.11, 0.08, 0.04), buckleMat);
  buckle.position.set(0, 0.76, 0.14);
  group.add(torso, belt, buckle);

  const head = new THREE.Group();
  head.position.set(0, 1.4, 0);
  const skull = new THREE.Mesh(boxGeo(0.46, 0.46, 0.46), skinMat);
  skull.position.y = 0.23;
  skull.castShadow = true;
  const nose = new THREE.Mesh(boxGeo(0.08, 0.06, 0.04), skinShadeMat);
  nose.position.set(0, 0.18, 0.23);
  const hairTop = new THREE.Mesh(boxGeo(0.49, 0.14, 0.49), hairMat);
  hairTop.position.y = 0.41;
  const hairBack = new THREE.Mesh(boxGeo(0.49, 0.24, 0.12), hairMat);
  hairBack.position.set(0, 0.28, -0.19);
  const eyeWhiteL = new THREE.Mesh(boxGeo(0.11, 0.06, 0.03), eyeWhiteMat);
  eyeWhiteL.position.set(-0.1, 0.24, 0.228);
  const eyeWhiteR = new THREE.Mesh(boxGeo(0.11, 0.06, 0.03), eyeWhiteMat);
  eyeWhiteR.position.set(0.1, 0.24, 0.228);
  const eyeL = new THREE.Mesh(boxGeo(0.06, 0.06, 0.04), eyeMat);
  eyeL.position.set(-0.085, 0.24, 0.23);
  const eyeR = new THREE.Mesh(boxGeo(0.06, 0.06, 0.04), eyeMat);
  eyeR.position.set(0.085, 0.24, 0.23);
  head.add(skull, nose, hairTop, hairBack, eyeWhiteL, eyeWhiteR, eyeL, eyeR);
  group.add(head);

  const makeArm = (x: number, withHeld: boolean) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.36, 0);
    const sleeve = new THREE.Mesh(boxGeo(0.2, 0.24, 0.2), shirtMat);
    sleeve.position.y = -0.1;
    const fore = new THREE.Mesh(boxGeo(0.18, 0.44, 0.18), skinMat);
    fore.position.y = -0.38;
    fore.castShadow = true;
    arm.add(sleeve, fore);
    let held: THREE.Mesh | null = null;
    let slot: THREE.Group | null = null;
    if (withHeld) {
      const heldMat = trackMat({ color: 0x94a3b8, roughness: 0.7 });
      held = new THREE.Mesh(boxGeo(0.22, 0.22, 0.22), heldMat);
      held.position.set(0, -0.52, 0.18);
      held.visible = false;
      slot = new THREE.Group();
      slot.position.set(0, -0.54, 0.16);
      arm.add(held, slot);
    }
    return { arm, held, slot };
  };
  const left = makeArm(-0.35, false);
  const right = makeArm(0.35, true);
  group.add(left.arm, right.arm);

  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.72, 0);
    const pant = new THREE.Mesh(boxGeo(0.22, 0.56, 0.22), pantsMat);
    pant.position.y = -0.28;
    pant.castShadow = true;
    const shoe = new THREE.Mesh(boxGeo(0.23, 0.16, 0.25), shoeMat);
    shoe.position.set(0, -0.64, 0.02);
    leg.add(pant, shoe);
    return leg;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  group.add(leftLeg, rightLeg);

  const shadowDisc = new THREE.Mesh(_shadowDiscGeo, _shadowDiscMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  shadowDisc.scale.setScalar(0.95);
  group.add(shadowDisc);

  const nameTex = createNameTagTexture(name, skinColor || '#22c55e');
  disposables.push(nameTex);
  const spriteMat = new THREE.SpriteMaterial({
    map: nameTex,
    transparent: true,
    depthTest: false,
  });
  disposables.push(spriteMat);
  const nameSprite = new THREE.Sprite(spriteMat);
  nameSprite.position.set(0, 2.28, 0);
  nameSprite.scale.set(1.8, 0.45, 1);
  nameSprite.renderOrder = 10;
  group.add(nameSprite);

  return {
    group,
    head,
    leftArm: left.arm,
    rightArm: right.arm,
    leftLeg,
    rightLeg,
    nameSprite,
    shirtMat,
    heldMesh: right.held!,
    heldItemSlot: right.slot!,
    nameTex,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}


