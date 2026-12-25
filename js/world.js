// 世界：天穹、地形、森林、草丛、树屋、光柱、漂浮花粉
import * as THREE from './three.module.js';

function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildWorld(scene) {
  const rnd = mulberry32(42);
  const dummy = new THREE.Object3D();

  // ---- 高度场（地形与所有摆放共用，保证贴合） ----
  function rawH(x, z) {
    return 0.85 * Math.sin(x * 0.075) * Math.cos(z * 0.065)
         + 0.45 * Math.sin(x * 0.19 + 1.7) * Math.sin(z * 0.16 - 0.6)
         + 0.22 * Math.sin(x * 0.41 - 2.2) * Math.cos(z * 0.37 + 1.1);
  }
  const START = { x: 0, z: 20 };
  const HOUSE = { x: 12, z: -38 };
  const H0 = rawH(START.x, START.z);
  const H1 = rawH(HOUSE.x, HOUSE.z);
  function heightAt(x, z) {
    let h = rawH(x, z);
    const w0 = smooth((Math.hypot(x - START.x, z - START.z) - 3.5) / 6);
    h = H0 * (1 - w0) + h * w0;
    const w1 = smooth((Math.hypot(x - HOUSE.x, z - HOUSE.z) - 4.5) / 6);
    h = H1 * (1 - w1) + h * w1;
    return h;
  }

  // ---- 地形 ----
  const SIZE = 170, SEG = 110;
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color(0x5f8f43);
  const cDry = new THREE.Color(0x9fae56);
  const cDark = new THREE.Color(0x3f6634);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);
    const n = 0.5 + 0.5 * Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2.1);
    const big = 0.5 + 0.5 * Math.sin(x * 0.052 + 1.3) * Math.cos(z * 0.047 - 0.7);
    tmp.copy(cGrass).lerp(cDry, (n * 0.4 + big * 0.6) * 0.8);
    tmp.lerp(cDark, Math.max(0, Math.min(1, -y * 0.35)) * 0.5);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- 天穹（渐变 shader） ----
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(230, 24, 14),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        // ACES 预补偿：OutputPass 统一调色，天色需在线性空间预先增饱增亮，否则被洗灰
        cTop: { value: new THREE.Color().setRGB(0.05, 0.13, 0.80, THREE.LinearSRGBColorSpace) },
        cMid: { value: new THREE.Color().setRGB(1.85, 0.58, 0.07, THREE.LinearSRGBColorSpace) },
        cBot: { value: new THREE.Color().setRGB(1.35, 0.72, 0.25, THREE.LinearSRGBColorSpace) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'varying vec3 vP; uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cBot;',
        'void main(){',
        '  float h = normalize(vP).y;',
        '  vec3 c = h > 0.0 ? mix(cMid, cTop, pow(h, 0.85)) : mix(cMid, cBot, pow(-h, 0.5));',
        '  gl_FragColor = vec4(c, 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}',
      ].join('\n'),
    })
  );
  scene.add(sky);

  // ---- 橡果点位（确定性随机，避开树屋与起点） ----
  const acornSpots = [];
  let guard = 0;
  while (acornSpots.length < 8 && guard < 500) {
    guard++;
    const a = rnd() * Math.PI * 2;
    const r = 9 + rnd() * 38;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 - 6;
    if (Math.hypot(x - HOUSE.x, z - HOUSE.z) < 8) continue;
    if (Math.hypot(x - START.x, z - START.z) < 6) continue;
    let ok = true;
    for (const s of acornSpots) if (Math.hypot(x - s.x, z - s.z) < 9) { ok = false; break; }
    if (ok) acornSpots.push({ x, z, y: heightAt(x, z) });
  }

  // ---- 树木摆放 ----
  const treePos = [];
  guard = 0;
  while (treePos.length < 92 && guard < 3000) {
    guard++;
    const a = rnd() * Math.PI * 2;
    const r = 5 + Math.sqrt(rnd()) * 62;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - HOUSE.x, z - HOUSE.z) < 7.5) continue;
    if (Math.hypot(x - START.x, z - START.z) < 5) continue;
    let ok = true;
    for (const s of acornSpots) if (Math.hypot(x - s.x, z - s.z) < 3.4) { ok = false; break; }
    if (ok) for (const p of treePos) if (Math.hypot(x - p.x, z - p.z) < 2.8) { ok = false; break; }
    if (ok) treePos.push({ x, z, y: heightAt(x, z), s: 0.75 + rnd() * 0.7, kind: rnd() < 0.6 ? 0 : 1, rot: rnd() * Math.PI });
  }

  // 树干
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 7);
  trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6e4a2f }), treePos.length);
  trunks.castShadow = true; trunks.frustumCulled = false;
  treePos.forEach((p, i) => {
    const hgt = (p.kind === 0 ? 2.6 : 1.9) * p.s;
    dummy.position.set(p.x, p.y - 0.1, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(p.s, hgt, p.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunks);

  // 松树冠（双层锥）
  const pines = treePos.filter((p) => p.kind === 0);
  const coneGeo = new THREE.ConeGeometry(1, 1, 8);
  coneGeo.translate(0, 0.5, 0);
  const pineMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const pines1 = new THREE.InstancedMesh(coneGeo, pineMat, Math.max(1, pines.length));
  const pines2 = new THREE.InstancedMesh(coneGeo, pineMat, Math.max(1, pines.length));
  pines1.castShadow = true; pines2.castShadow = true;
  pines1.frustumCulled = false; pines2.frustumCulled = false;
  const cPineA = new THREE.Color(0x3f6b3a), cPineB = new THREE.Color(0x557f3e), cWarm = new THREE.Color(0xb98a3c);
  pines.forEach((p, i) => {
    dummy.rotation.set(0, p.rot, 0);
    dummy.position.set(p.x, p.y + 1.5 * p.s, p.z);
    dummy.scale.set(1.5 * p.s, 2.2 * p.s, 1.5 * p.s);
    dummy.updateMatrix(); pines1.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, p.y + 3.1 * p.s, p.z);
    dummy.scale.set(1.05 * p.s, 1.9 * p.s, 1.05 * p.s);
    dummy.updateMatrix(); pines2.setMatrixAt(i, dummy.matrix);
    const col = (rnd() < 0.12 ? cWarm : (rnd() < 0.5 ? cPineA : cPineB)).clone();
    pines1.setColorAt(i, col);
    pines2.setColorAt(i, col.clone().multiplyScalar(1.12));
  });
  scene.add(pines1, pines2);

  // 阔叶树冠（扁球）
  const blobs = treePos.filter((p) => p.kind === 1);
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  const blobMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const blobsA = new THREE.InstancedMesh(blobGeo, blobMat, Math.max(1, blobs.length));
  const blobsB = new THREE.InstancedMesh(blobGeo, blobMat, Math.max(1, blobs.length));
  blobsA.castShadow = true; blobsB.castShadow = true;
  blobsA.frustumCulled = false; blobsB.frustumCulled = false;
  const cLeafA = new THREE.Color(0x5d8a41), cLeafB = new THREE.Color(0x74a04a);
  blobs.forEach((p, i) => {
    dummy.rotation.set(p.rot, p.rot * 1.3, 0);
    dummy.position.set(p.x, p.y + 2.5 * p.s, p.z);
    dummy.scale.set(1.35 * p.s, 1.15 * p.s, 1.35 * p.s);
    dummy.updateMatrix(); blobsA.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x + 0.5 * p.s, p.y + 3.3 * p.s, p.z - 0.4 * p.s);
    dummy.scale.set(0.9 * p.s, 0.8 * p.s, 0.9 * p.s);
    dummy.updateMatrix(); blobsB.setMatrixAt(i, dummy.matrix);
    const col = (rnd() < 0.1 ? cWarm : (rnd() < 0.5 ? cLeafA : cLeafB));
    blobsA.setColorAt(i, col);
    blobsB.setColorAt(i, col.clone().multiplyScalar(1.15));
  });
  scene.add(blobsA, blobsB);

  // ---- 草丛（instanced 锥叶） ----
  const bladeGeo = new THREE.ConeGeometry(0.055, 0.42, 4);
  bladeGeo.translate(0, 0.21, 0);
  const grass = new THREE.InstancedMesh(bladeGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), 620);
  grass.frustumCulled = false;
  const gCols = [new THREE.Color(0x6fa04a), new THREE.Color(0x86b25a), new THREE.Color(0xa8b45e)];
  for (let i = 0; i < 620; i++) {
    const cx = (rnd() - 0.5) * 130, cz = (rnd() - 0.5) * 130;
    const x = cx + (rnd() - 0.5) * 1.6, z = cz + (rnd() - 0.5) * 1.6;
    dummy.position.set(x, heightAt(x, z) - 0.03, z);
    dummy.rotation.set((rnd() - 0.5) * 0.5, rnd() * Math.PI, (rnd() - 0.5) * 0.5);
    const s = 0.7 + rnd() * 0.9;
    dummy.scale.set(s, s * (0.8 + rnd() * 0.8), s);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    grass.setColorAt(i, gCols[(rnd() * 3) | 0]);
  }
  scene.add(grass);

  // ---- 蕨类（压扁的大锥） ----
  const fernGeo = new THREE.ConeGeometry(0.5, 0.9, 5);
  fernGeo.translate(0, 0.45, 0);
  const ferns = new THREE.InstancedMesh(fernGeo, new THREE.MeshLambertMaterial({ color: 0x4c7a3c }), 130);
  ferns.frustumCulled = false;
  for (let i = 0; i < 130; i++) {
    const x = (rnd() - 0.5) * 128, z = (rnd() - 0.5) * 128;
    dummy.position.set(x, heightAt(x, z) - 0.05, z);
    dummy.rotation.set((rnd() - 0.5) * 0.35, rnd() * Math.PI, (rnd() - 0.5) * 0.35);
    dummy.scale.set(1.4 + rnd() * 0.8, 0.8 + rnd() * 0.7, 0.5 + rnd() * 0.3);
    dummy.updateMatrix();
    ferns.setMatrixAt(i, dummy.matrix);
  }
  scene.add(ferns);

  // ---- 小花 ----
  const stemGeo = new THREE.CylinderGeometry(0.02, 0.025, 0.34, 4);
  stemGeo.translate(0, 0.17, 0);
  const headsGeo = new THREE.SphereGeometry(0.085, 7, 6);
  const stems = new THREE.InstancedMesh(stemGeo, new THREE.MeshLambertMaterial({ color: 0x55793a }), 74);
  const heads = new THREE.InstancedMesh(headsGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), 74);
  stems.frustumCulled = false; heads.frustumCulled = false;
  const fCols = [new THREE.Color(0xe88aa0), new THREE.Color(0xf2d06b), new THREE.Color(0xf5f0e2), new THREE.Color(0xc79ae8)];
  for (let i = 0; i < 74; i++) {
    const x = (rnd() - 0.5) * 120, z = (rnd() - 0.5) * 120;
    const y = heightAt(x, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(x, y, z);
    dummy.updateMatrix(); stems.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 0.36 + rnd() * 0.06, z);
    dummy.scale.setScalar(0.8 + rnd() * 0.5);
    dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
    heads.setColorAt(i, fCols[(rnd() * 4) | 0]);
  }
  scene.add(stems, heads);

  // ---- 蘑菇 ----
  const mStemGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.26, 6);
  mStemGeo.translate(0, 0.13, 0);
  const mCapGeo = new THREE.SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const mStems = new THREE.InstancedMesh(mStemGeo, new THREE.MeshLambertMaterial({ color: 0xefe6cf }), 36);
  const mCaps = new THREE.InstancedMesh(mCapGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), 36);
  mStems.frustumCulled = false; mCaps.frustumCulled = false;
  const mCols = [new THREE.Color(0xc9553d), new THREE.Color(0xd98e3c), new THREE.Color(0xb5493a)];
  for (let i = 0; i < 36; i++) {
    const x = (rnd() - 0.5) * 120, z = (rnd() - 0.5) * 120;
    const y = heightAt(x, z);
    const s = 0.7 + rnd() * 0.9;
    dummy.rotation.set(0, rnd() * Math.PI, 0);
    dummy.scale.setScalar(s);
    dummy.position.set(x, y, z);
    dummy.updateMatrix(); mStems.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 0.24 * s, z);
    dummy.updateMatrix(); mCaps.setMatrixAt(i, dummy.matrix);
    mCaps.setColorAt(i, mCols[(rnd() * 3) | 0]);
  }
  scene.add(mStems, mCaps);

  // ---- 石头 ----
  const rockGeo = new THREE.IcosahedronGeometry(0.5, 0);
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshLambertMaterial({ color: 0x8b8f7a, flatShading: true }), 34);
  rocks.castShadow = true; rocks.frustumCulled = false;
  for (let i = 0; i < 34; i++) {
    const x = (rnd() - 0.5) * 126, z = (rnd() - 0.5) * 126;
    const s = 0.4 + rnd() * 0.9;
    dummy.position.set(x, heightAt(x, z) - 0.12, z);
    dummy.rotation.set(rnd() * 0.6, rnd() * Math.PI, rnd() * 0.6);
    dummy.scale.set(s, s * 0.55, s * 0.85);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  scene.add(rocks);

  // ---- 树屋（终点，门朝起点方向） ----
  const house = new THREE.Group();
  const hy = heightAt(HOUSE.x, HOUSE.z);
  house.position.set(HOUSE.x, hy, HOUSE.z);
  house.rotation.y = -0.2;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.5, 11, 10), new THREE.MeshLambertMaterial({ color: 0x6e4a2f }));
  trunk.position.y = 5.5; trunk.castShadow = true; house.add(trunk);
  const canopyMat = new THREE.MeshLambertMaterial({ color: 0x4f7c3a, flatShading: true });
  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), canopyMat);
  c1.position.set(0, 10.6, 0); c1.scale.set(4.4, 3.0, 4.4); c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), canopyMat);
  c2.position.set(2.2, 9.4, -1.4); c2.scale.set(2.8, 2.2, 2.8); c2.castShadow = true;
  const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), canopyMat);
  c3.position.set(-2.0, 9.8, 1.6); c3.scale.set(2.4, 2.0, 2.4);
  house.add(c1, c2, c3);
  const walls = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 2.2, 9), new THREE.MeshLambertMaterial({ color: 0x8a5a33 }));
  walls.position.y = 1.1; walls.castShadow = true; house.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.7, 9), new THREE.MeshLambertMaterial({ color: 0xb5493a }));
  roof.position.y = 3.0; roof.castShadow = true; house.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.14), new THREE.MeshLambertMaterial({ color: 0x5f4026 }));
  door.position.set(0, 0.75, 2.42); house.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshLambertMaterial({ color: 0xd9a441 }));
  knob.position.set(0.3, 0.78, 2.52); house.add(knob);
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd98a).multiplyScalar(2.2) });
  const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), winMat);
  w1.position.set(-1.35, 1.35, 1.95); w1.rotation.y = -0.6; house.add(w1);
  const w2 = w1.clone(); w2.position.set(1.35, 1.35, 1.95); w2.rotation.y = 0.6; house.add(w2);
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x9a9c86 });
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.55 - i * 0.06, 0.6 - i * 0.06, 0.12, 7), stoneMat);
    st.position.set((rnd() - 0.5) * 0.3, 0.06, 3.1 + i * 0.9);
    st.receiveShadow = true; house.add(st);
  }
  scene.add(house);

  const doorPos = new THREE.Vector3(0, 0, 3.8);
  doorPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), house.rotation.y);
  doorPos.add(house.position);

  // 集齐后的引导光柱
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.62, 15, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd98a).multiplyScalar(2.5), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  beacon.position.set(doorPos.x, hy + 7.5, doorPos.z);
  beacon.visible = false;
  scene.add(beacon);

  // ---- 漂浮花粉 ----
  const pCan = document.createElement('canvas');
  pCan.width = 64; pCan.height = 64;
  const pCtx = pCan.getContext('2d');
  const grad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,244,214,0.95)');
  grad.addColorStop(1, 'rgba(255,244,214,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, 64, 64);
  const pTex = new THREE.CanvasTexture(pCan);
  const N = 240;
  const pGeo = new THREE.BufferGeometry();
  const pArr = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pArr[i * 3] = (rnd() - 0.5) * 64;
    pArr[i * 3 + 1] = 0.6 + rnd() * 11;
    pArr[i * 3 + 2] = (rnd() - 0.5) * 64;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
  const pollen = new THREE.Points(pGeo, new THREE.PointsMaterial({
    map: pTex, size: 0.17, transparent: true, opacity: 0.5,
    depthWrite: false, sizeAttenuation: true, color: 0xfff0cd,
  }));
  pollen.frustumCulled = false;
  scene.add(pollen);

  // ---- 丁达尔光柱（加色双层锥 + 上亮下淡顶点色，顺太阳方向，缓慢呼吸） ----
  const shaftAxis = new THREE.Vector3(28, 26, -38).normalize();
  const shaftQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftAxis);
  const shafts = [];
  function fadeGeo(g) {
    const pos = g.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = 0.25 + 0.75 * ((pos.getY(i) + 8.5) / 17);
      cols[i * 3] = k; cols[i * 3 + 1] = k; cols[i * 3 + 2] = k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }
  const shaftOuterGeo = fadeGeo(new THREE.CylinderGeometry(0.6, 3.2, 17, 12, 1, true));
  const shaftInnerGeo = fadeGeo(new THREE.CylinderGeometry(0.26, 1.9, 17, 12, 1, true));
  guard = 0;
  while (shafts.length < 10 && guard < 400) {
    guard++;
    const a = rnd() * Math.PI * 2;
    const r = 10 + Math.sqrt(rnd()) * 48;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - HOUSE.x, z - HOUSE.z) < 7) continue;
    const y = heightAt(x, z);
    const outer = new THREE.Mesh(shaftOuterGeo, new THREE.MeshBasicMaterial({
      color: 0xffd9a0, vertexColors: true, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    const inner = new THREE.Mesh(shaftInnerGeo, new THREE.MeshBasicMaterial({
      color: 0xffe8c0, vertexColors: true, transparent: true, opacity: 0.19, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    const grp = new THREE.Group();
    grp.add(outer, inner);
    const jit = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.14, 0, (rnd() - 0.5) * 0.14));
    grp.quaternion.copy(jit).multiply(shaftQ);
    grp.position.set(x + shaftAxis.x * 7.5, y + shaftAxis.y * 7.5 - 1.2, z + shaftAxis.z * 7.5);
    scene.add(grp);
    shafts.push({ outer, inner, o: 0.13, i: 0.19, ph: rnd() * 6.28 });
  }

  // ---- 几朵云（不吃雾，缓慢旋转） ----
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfff8ec, fog: false });
  const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 9; i++) {
    const cl = new THREE.Mesh(cloudGeo, cloudMat);
    const a = rnd() * Math.PI * 2;
    const r = 55 + rnd() * 70;
    cl.position.set(Math.cos(a) * r, 24 + rnd() * 14, Math.sin(a) * r);
    cl.scale.set(8 + rnd() * 8, 1.8 + rnd() * 1.6, 5 + rnd() * 4);
    cl.rotation.y = rnd() * Math.PI;
    clouds.add(cl);
  }
  scene.add(clouds);

  return {
    heightAt,
    acornSpots,
    doorPos,
    beacon,
    update(dt, t, vanPos) {
      pollen.position.set(vanPos.x, Math.sin(t * 0.25) * 0.4, vanPos.z);
      pollen.rotation.y += dt * 0.012;
      clouds.rotation.y += dt * 0.002;
      for (const s of shafts) {
        const k = 0.75 + 0.25 * Math.sin(t * 0.6 + s.ph);
        s.outer.material.opacity = s.o * k;
        s.inner.material.opacity = s.i * k;
      }
      if (beacon.visible) beacon.material.opacity = 0.22 + 0.12 * Math.sin(t * 3.2);
    },
  };
}
