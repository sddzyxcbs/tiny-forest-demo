// 小发条邮车：红白双色调、车顶行李架、前花环、背上的发条钥匙（朝 +Z 为车头）
import * as THREE from './three.module.js';

export function buildVan() {
  const g = new THREE.Group();
  const cream = new THREE.MeshLambertMaterial({ color: 0xf0e6d0 });
  const red = new THREE.MeshLambertMaterial({ color: 0xc94f3d });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2e2a26 });
  const glass = new THREE.MeshLambertMaterial({ color: 0x46606e });
  const chrome = new THREE.MeshLambertMaterial({ color: 0xcfc6b0 });
  const gold = new THREE.MeshLambertMaterial({ color: 0xd9a441 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 2.4), cream);
  body.position.y = 0.87; body.castShadow = true; g.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.26, 2.44), red);
  stripe.position.y = 0.6; g.add(stripe);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 2.2), red);
  roof.position.y = 1.41; roof.castShadow = true; g.add(roof);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.5, 0.07), glass);
  shield.position.set(0, 1.1, 1.17); shield.rotation.x = -0.18; g.add(shield);
  const sideW1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 1.0), glass);
  sideW1.position.set(-0.76, 1.1, 0.1); g.add(sideW1);
  const sideW2 = sideW1.clone(); sideW2.position.x = 0.76; g.add(sideW2);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.13, 0.12), chrome);
  bumper.position.set(0, 0.44, 1.24); g.add(bumper);

  // 车头灯（常亮暖光）
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0c0).multiplyScalar(2.0) });
  const lampGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const l1 = new THREE.Mesh(lampGeo, lampMat); l1.position.set(-0.5, 0.72, 1.21); g.add(l1);
  const l2 = l1.clone(); l2.position.x = 0.5; g.add(l2);

  // 车顶架 + 行李箱
  const postGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.24, 5);
  for (const sx of [-0.6, 0.6]) {
    for (const sz of [-0.9, 0.9]) {
      const post = new THREE.Mesh(postGeo, chrome);
      post.position.set(sx, 1.6, sz); g.add(post);
    }
  }
  const railGeo = new THREE.BoxGeometry(0.06, 0.05, 2.0);
  const r1 = new THREE.Mesh(railGeo, chrome); r1.position.set(-0.62, 1.73, 0); g.add(r1);
  const r2 = r1.clone(); r2.position.x = 0.62; g.add(r2);
  const caseBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.3, 0.95), new THREE.MeshLambertMaterial({ color: 0x8a5a33 }));
  caseBox.position.set(0, 1.9, -0.15); caseBox.castShadow = true; g.add(caseBox);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.12), dark);
  strap.position.set(0, 1.92, -0.15); g.add(strap);

  // 前花环
  const garColors = [0xe88aa0, 0xf2d06b, 0xf5f0e2, 0xe88aa0, 0xf2d06b, 0xf5f0e2];
  const flGeo = new THREE.SphereGeometry(0.055, 6, 5);
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(flGeo, new THREE.MeshLambertMaterial({ color: garColors[i] }));
    f.position.set(-0.55 + i * 0.22, 0.5 + Math.sin(i * 1.2) * 0.03, 1.26);
    g.add(f);
  }

  // 轮子（轴朝 X，滚动 = rotation.x）
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.24, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const sx of [-0.78, 0.78]) {
    for (const sz of [-0.78, 0.78]) {
      const w = new THREE.Group();
      const tire = new THREE.Mesh(wheelGeo, dark); tire.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, cream);
      w.add(tire, hub);
      w.position.set(sx, 0.34, sz);
      g.add(w);
      wheels.push(w);
    }
  }

  // 发条钥匙（车尾，金色，行车时旋转）
  const key = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), gold);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -0.15;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 18), gold);
  ring.position.z = -0.32;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.07), gold);
  bar.position.z = -0.32;
  key.add(shaft, ring, bar);
  key.position.set(0, 0.95, -1.2);
  g.add(key);

  return { group: g, wheels, key };
}
