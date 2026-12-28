import * as THREE from 'three';
import { EnemyKind, MobKind } from './types';

export interface PlayerRig {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  heldBlock: THREE.Mesh;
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

// Composite multi-part voxel player model
export function createPlayerRig(): PlayerRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b18a, roughness: 0.85, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.92, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2d8a9e, roughness: 0.8, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x34497a, roughness: 0.85, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.6, metalness: 0.15 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.25, metalness: 0.1 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.6 });

  const torso = new THREE.Mesh(boxGeo(0.5, 0.7, 0.26), shirtMat);
  torso.position.y = 1.07;
  torso.castShadow = true;
  group.add(torso);

  const belt = new THREE.Mesh(boxGeo(0.52, 0.08, 0.28), beltMat);
  belt.position.y = 0.76;
  group.add(belt);

  const head = new THREE.Group();
  head.position.set(0, 1.42, 0);
  const skull = new THREE.Mesh(boxGeo(0.44, 0.44, 0.44), skinMat);
  skull.position.y = 0.22;
  skull.castShadow = true;
  head.add(skull);

  const hair = new THREE.Mesh(boxGeo(0.46, 0.14, 0.46), hairMat);
  hair.position.y = 0.4;
  head.add(hair);

  const hairBack = new THREE.Mesh(boxGeo(0.46, 0.22, 0.12), hairMat);
  hairBack.position.set(0, 0.28, -0.18);
  head.add(hairBack);

  const eyeL = new THREE.Mesh(boxGeo(0.08, 0.06, 0.04), eyeMat);
  eyeL.position.set(-0.1, 0.23, 0.22);
  const eyeR = new THREE.Mesh(boxGeo(0.08, 0.06, 0.04), eyeMat);
  eyeR.position.set(0.1, 0.23, 0.22);
  head.add(eyeL, eyeR);
  group.add(head);

  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.38, 0);
    const sleeve = new THREE.Mesh(boxGeo(0.18, 0.28, 0.2), shirtMat);
    sleeve.position.y = -0.14;
    const forearm = new THREE.Mesh(boxGeo(0.17, 0.36, 0.19), skinMat);
    forearm.position.y = -0.44;
    sleeve.castShadow = true;
    forearm.castShadow = true;
    arm.add(sleeve, forearm);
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
  group.add(leftArm, rightArm);

  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.72, 0);
    const thigh = new THREE.Mesh(boxGeo(0.21, 0.56, 0.22), pantsMat);
    thigh.position.y = -0.28;
    const shoe = new THREE.Mesh(boxGeo(0.22, 0.16, 0.26), shoeMat);
    shoe.position.set(0, -0.64, 0.02);
    thigh.castShadow = true;
    shoe.castShadow = true;
    leg.add(thigh, shoe);
    return leg;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  group.add(leftLeg, rightLeg);

  return { group, head, leftArm, rightArm, leftLeg, rightLeg, heldBlock };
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
