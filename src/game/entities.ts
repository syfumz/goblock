import * as THREE from 'three';
import { EnemyKind } from './types';

export interface PlayerRig {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  heldBlock: THREE.Mesh;
}

// Composite multi-part voxel player model (10 parts across silhouette scales)
export function createPlayerRig(): PlayerRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b18a, roughness: 0.85, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.92, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2d8a9e, roughness: 0.8, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x34497a, roughness: 0.85, metalness: 0.0 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.6, metalness: 0.15 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.25, metalness: 0.1 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.6 });

  // Torso (primary silhouette)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.26), shirtMat);
  torso.position.y = 1.07;
  torso.castShadow = true;
  group.add(torso);

  // Belt accent
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.28), beltMat);
  belt.position.y = 0.76;
  group.add(belt);

  // Head group (pivoted at neck)
  const head = new THREE.Group();
  head.position.set(0, 1.42, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), skinMat);
  skull.position.y = 0.22;
  skull.castShadow = true;
  head.add(skull);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.46), hairMat);
  hair.position.y = 0.4;
  head.add(hair);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.12), hairMat);
  hairBack.position.set(0, 0.28, -0.18);
  head.add(hairBack);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.04), eyeMat);
  eyeL.position.set(-0.1, 0.23, 0.22);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.04), eyeMat);
  eyeR.position.set(0.1, 0.23, 0.22);
  head.add(eyeL, eyeR);
  group.add(head);

  // Arms
  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.38, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.2), shirtMat);
    sleeve.position.y = -0.14;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.36, 0.19), skinMat);
    forearm.position.y = -0.44;
    sleeve.castShadow = true;
    forearm.castShadow = true;
    arm.add(sleeve, forearm);
    return arm;
  };
  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);

  const heldBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.24, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xb58d53, roughness: 0.8 }),
  );
  heldBlock.position.set(0, -0.58, 0.14);
  heldBlock.visible = false;
  rightArm.add(heldBlock);
  group.add(leftArm, rightArm);

  // Legs
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.72, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.56, 0.22), pantsMat);
    thigh.position.y = -0.28;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.26), shoeMat);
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

export interface EnemyRig {
  group: THREE.Group;
  bodyParts: THREE.Mesh[];
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
}

export function createEnemyRig(kind: EnemyKind): EnemyRig {
  const group = new THREE.Group();
  const bodyParts: THREE.Mesh[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const trackMat = (params: THREE.MeshStandardMaterialParameters) => {
    const mat = new THREE.MeshStandardMaterial(params);
    flashMaterials.push(mat);
    return mat;
  };

  const trackMesh = (geo: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    bodyParts.push(m);
    return m;
  };

  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const head = new THREE.Group();

  if (kind === 'zombie') {
    const skin = trackMat({ color: 0x5c8c4c, roughness: 0.85, metalness: 0 });
    const shirt = trackMat({ color: 0x3b606e, roughness: 0.9, metalness: 0 });
    const pants = trackMat({ color: 0x2f3b52, roughness: 0.9, metalness: 0 });
    const eye = trackMat({ color: 0x162413, roughness: 0.25, emissive: 0x1f3a12, emissiveIntensity: 0.35 });

    const torso = trackMesh(new THREE.BoxGeometry(0.5, 0.68, 0.26), shirt);
    torso.position.y = 1.06;
    group.add(torso);

    head.position.set(0, 1.4, 0);
    const skull = trackMesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skin);
    skull.position.y = 0.21;
    const eyeL = trackMesh(new THREE.BoxGeometry(0.09, 0.06, 0.04), eye);
    eyeL.position.set(-0.1, 0.22, 0.21);
    const eyeR = trackMesh(new THREE.BoxGeometry(0.09, 0.06, 0.04), eye);
    eyeR.position.set(0.1, 0.22, 0.21);
    head.add(skull, eyeL, eyeR);
    group.add(head);

    leftArm.position.set(-0.34, 1.32, 0);
    rightArm.position.set(0.34, 1.32, 0);
    const armL = trackMesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), skin);
    armL.position.set(0, 0, 0.24);
    armL.rotation.x = Math.PI / 2;
    const armR = trackMesh(new THREE.BoxGeometry(0.18, 0.56, 0.18), skin);
    armR.position.set(0, 0, 0.24);
    armR.rotation.x = Math.PI / 2;
    leftArm.add(armL);
    rightArm.add(armR);
    group.add(leftArm, rightArm);

    leftLeg.position.set(-0.13, 0.72, 0);
    rightLeg.position.set(0.13, 0.72, 0);
    const legL = trackMesh(new THREE.BoxGeometry(0.2, 0.72, 0.2), pants);
    legL.position.y = -0.36;
    const legR = trackMesh(new THREE.BoxGeometry(0.2, 0.72, 0.2), pants);
    legR.position.y = -0.36;
    leftLeg.add(legL);
    rightLeg.add(legR);
    group.add(leftLeg, rightLeg);
  } else if (kind === 'skeleton') {
    const bone = trackMat({ color: 0xd9d7cf, roughness: 0.75, metalness: 0.05 });
    const dark = trackMat({ color: 0x202226, roughness: 0.35, emissive: 0x991b1b, emissiveIntensity: 0.6 });
    const bowWood = trackMat({ color: 0x6b4527, roughness: 0.85, metalness: 0 });

    const spine = trackMesh(new THREE.BoxGeometry(0.14, 0.7, 0.12), bone);
    spine.position.y = 1.08;
    const rib1 = trackMesh(new THREE.BoxGeometry(0.42, 0.09, 0.22), bone);
    rib1.position.y = 1.3;
    const rib2 = trackMesh(new THREE.BoxGeometry(0.38, 0.09, 0.2), bone);
    rib2.position.y = 1.12;
    group.add(spine, rib1, rib2);

    head.position.set(0, 1.44, 0);
    const skull = trackMesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), bone);
    skull.position.y = 0.2;
    const eyeL = trackMesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), dark);
    eyeL.position.set(-0.09, 0.21, 0.2);
    const eyeR = trackMesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), dark);
    eyeR.position.set(0.09, 0.21, 0.2);
    head.add(skull, eyeL, eyeR);
    group.add(head);

    leftArm.position.set(-0.28, 1.34, 0);
    rightArm.position.set(0.28, 1.34, 0);
    const armL = trackMesh(new THREE.BoxGeometry(0.11, 0.56, 0.11), bone);
    armL.position.y = -0.28;
    const armR = trackMesh(new THREE.BoxGeometry(0.11, 0.56, 0.11), bone);
    armR.position.set(0, 0, 0.22);
    armR.rotation.x = Math.PI / 2;
    const bow = trackMesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), bowWood);
    bow.position.set(0, 0, 0.46);
    leftArm.add(armL);
    rightArm.add(armR, bow);
    group.add(leftArm, rightArm);

    leftLeg.position.set(-0.11, 0.72, 0);
    rightLeg.position.set(0.11, 0.72, 0);
    const legL = trackMesh(new THREE.BoxGeometry(0.11, 0.72, 0.11), bone);
    legL.position.y = -0.36;
    const legR = trackMesh(new THREE.BoxGeometry(0.11, 0.72, 0.11), bone);
    legR.position.y = -0.36;
    leftLeg.add(legL);
    rightLeg.add(legR);
    group.add(leftLeg, rightLeg);
  } else {
    // Charger (Creeper-inspired 4-legged moss block stalker with emissive telegraph core)
    const moss = trackMat({ color: 0x3b8f39, roughness: 0.88, metalness: 0 });
    const mossDark = trackMat({ color: 0x265e25, roughness: 0.92, metalness: 0 });
    const core = trackMat({ color: 0x162413, roughness: 0.2, emissive: 0x8ef542, emissiveIntensity: 0.25 });

    const body = trackMesh(new THREE.BoxGeometry(0.46, 0.86, 0.28), moss);
    body.position.y = 0.86;
    group.add(body);

    head.position.set(0, 1.29, 0);
    const skull = trackMesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), moss);
    skull.position.y = 0.23;
    const eyeL = trackMesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), core);
    eyeL.position.set(-0.1, 0.27, 0.23);
    const eyeR = trackMesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), core);
    eyeR.position.set(0.1, 0.27, 0.23);
    const mouth = trackMesh(new THREE.BoxGeometry(0.18, 0.14, 0.04), core);
    mouth.position.set(0, 0.12, 0.23);
    head.add(skull, eyeL, eyeR, mouth);
    group.add(head);

    leftLeg.position.set(-0.14, 0.42, 0);
    rightLeg.position.set(0.14, 0.42, 0);
    const fL = trackMesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), mossDark);
    fL.position.set(0, -0.21, 0.16);
    const bL = trackMesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), mossDark);
    bL.position.set(0, -0.21, -0.16);
    const fR = trackMesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), mossDark);
    fR.position.set(0, -0.21, 0.16);
    const bR = trackMesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), mossDark);
    bR.position.set(0, -0.21, -0.16);
    leftLeg.add(fL, bL);
    rightLeg.add(fR, bR);
    group.add(leftLeg, rightLeg);
  }

  // Contact shadow disc grounded under every actor
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  return { group, bodyParts, leftLeg, rightLeg, leftArm, rightArm, head, flashMaterials };
}
