// 物理玩具：弹跳蘑菇、加速带、逃跑金色橡果。
// update() 返回碰撞事件 {bounced, boosted, golden}，由 play.js 反应（保持单向依赖）。
import * as THREE from './three.module.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createToys({ scene, world }) {
  const rnd = mulberry32(1234);
  const START = { x: 0, z: 20 };
  const HOUSE = { x: 12, z: -38 };
  const far = (x, z, p, d) => Math.hypot(x - p.x, z - p.z) > d;
  let guard = 0;

  // ---- 弹跳蘑菇 ----
  const shrooms = [];
  const stemGeo = new THREE.CylinderGeometry(0.34, 0.46, 1.15, 8);
  const stemMat = new THREE.MeshLambertMaterial({ color: 0xf0e2c8 });
  const capGeo = new THREE.SphereGeometry(1.5, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  const capMat = new THREE.MeshLambertMaterial({ color: 0xd9534a, flatShading: true });
  const spotGeo = new THREE.SphereGeometry(0.17, 6, 5);
  const spotMat = new THREE.MeshLambertMaterial({ color: 0xf7f2e4 });
  while (shrooms.length < 6 && guard < 500) {
    guard++;
    const a = rnd() * Math.PI * 2, r = 6 + Math.sqrt(rnd()) * 44;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!far(x, z, START, 5) || !far(x, z, HOUSE, 8)) continue;
    if (shrooms.some(m => Math.hypot(x - m.x, z - m.z) < 6)) continue;
    const grp = new THREE.Group();
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = 0.55; stem.castShadow = true;
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.scale.y = 0.72; cap.position.y = 1.05; cap.castShadow = true;
    grp.add(stem, cap);
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(spotGeo, spotMat);
      const ang = rnd() * Math.PI * 2, rr = 0.5 + rnd() * 0.7;
      s.position.set(Math.cos(ang) * rr, Math.sqrt(Math.max(0.01, 2.25 - rr * rr)), Math.sin(ang) * rr);
      s.scale.y = 0.55;
      cap.add(s); // 挂在伞盖下，一起被压扁
    }
    grp.position.set(x, world.heightAt(x, z), z);
    scene.add(grp);
    shrooms.push({ x, z, grp, cap, hitT: 0 });
  }

  // ---- 加速带 ----
  const pads = [];
  const padBaseGeo = new THREE.BoxGeometry(3.6, 0.1, 1.8);
  const padBaseMat = new THREE.MeshLambertMaterial({ color: 0x33402c });
  const stripeGeo = new THREE.BoxGeometry(2.8, 0.04, 0.24);
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffa63d });
  guard = 0;
  while (pads.length < 7 && guard < 500) {
    guard++;
    const a = rnd() * Math.PI * 2, r = 8 + Math.sqrt(rnd()) * 44;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!far(x, z, START, 4) || !far(x, z, HOUSE, 6)) continue;
    if (shrooms.some(m => Math.hypot(x - m.x, z - m.z) < 4)) continue;
    if (pads.some(p => Math.hypot(x - p.x, z - p.z) < 5)) continue;
    const grp = new THREE.Group();
    const base = new THREE.Mesh(padBaseGeo, padBaseMat);
    base.position.y = 0.05;
    grp.add(base);
    for (let i = -1; i <= 1; i++) {
      const s = new THREE.Mesh(stripeGeo, stripeMat);
      s.position.set(0, 0.12, i * 0.55);
      grp.add(s);
    }
    grp.position.set(x, world.heightAt(x, z), z);
    grp.rotation.y = rnd() * Math.PI;
    scene.add(grp);
    pads.push({ x, z, grp, cool: 0, flash: 0 });
  }

  // ---- 逃跑金色橡果（加分彩蛋，不计入 8 颗总数） ----
  let gx = 30, gz = 0;
  guard = 0;
  do {
    guard++;
    const a = rnd() * Math.PI * 2, r = 24 + rnd() * 20;
    gx = Math.cos(a) * r; gz = Math.sin(a) * r;
  } while (guard < 200 && (!far(gx, gz, HOUSE, 10) || !far(gx, gz, START, 8) ||
    shrooms.some(m => Math.hypot(gx - m.x, gz - m.z) < 5) ||
    pads.some(p => Math.hypot(gx - p.x, gz - p.z) < 4)));
  const goldHome = { x: gx, z: gz };
  const goldGrp = new THREE.Group();
  const goldBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 14, 12),
    // ×1.8 提亮到 bloom 阈值以上——金光闪闪
    new THREE.MeshLambertMaterial({ color: new THREE.Color(0xffd24a).multiplyScalar(1.8) })
  );
  goldBody.scale.set(1, 1.25, 1); goldBody.castShadow = true;
  const goldCap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8),
    new THREE.MeshLambertMaterial({ color: 0xc9962e }));
  goldCap.scale.set(1, 0.45, 1); goldCap.position.y = 0.26;
  goldGrp.add(goldBody, goldCap);
  goldGrp.position.set(gx, world.heightAt(gx, gz) + 0.6, gz);
  scene.add(goldGrp);
  let goldCaught = false;

  function update(dt, t, pos, airborne) {
    let bounced = false, boosted = false, golden = null;

    for (const m of shrooms) {
      if (m.hitT > 0) m.hitT -= dt;
      m.cap.scale.y += (0.72 - m.cap.scale.y) * Math.min(1, dt * 7); // 压扁回弹
      if (!airborne && m.hitT <= 0 &&
          Math.hypot(pos.x - m.x, pos.z - m.z) < 2.3 &&
          pos.y < world.heightAt(m.x, m.z) + 2.2) {
        m.hitT = 1.2; m.cap.scale.y = 0.42; bounced = true;
      }
    }

    for (const p of pads) {
      if (p.cool > 0) p.cool -= dt;
      if (p.flash > 0) { p.flash -= dt; p.grp.scale.y = 1 + p.flash * 0.8; }
      else p.grp.scale.y = 1;
      if (!airborne && p.cool <= 0 && Math.hypot(pos.x - p.x, pos.z - p.z) < 2.0) {
        p.cool = 1.6; p.flash = 0.35; boosted = true;
      }
    }

    if (!goldCaught) {
      const gp = goldGrp.position;
      const dx = gp.x - pos.x, dz = gp.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.7) {
        goldCaught = true;
        goldGrp.visible = false;
        golden = { x: gp.x, z: gp.z };
      } else if (d < 8) {
        // 逃跑：远离玩家 + 切向游走（速度 4.3 < 车速 5.0，可以包抄）
        const nx = dx / (d || 1), nz = dz / (d || 1);
        const tw = Math.sin(t * 1.7) * 0.8;
        let vx = nx - nz * tw, vz = nz + nx * tw;
        const vl = Math.hypot(vx, vz) || 1;
        gp.x += (vx / vl) * 4.3 * dt;
        gp.z += (vz / vl) * 4.3 * dt;
      } else {
        const hx = goldHome.x - gp.x, hz = goldHome.z - gp.z;
        const hd = Math.hypot(hx, hz);
        if (hd > 0.5) { gp.x += (hx / hd) * 2.4 * dt; gp.z += (hz / hd) * 2.4 * dt; }
      }
      const ox = gp.x - goldHome.x, oz = gp.z - goldHome.z;
      const od = Math.hypot(ox, oz);
      if (od > 22) { gp.x = goldHome.x + ox / od * 22; gp.z = goldHome.z + oz / od * 22; }
      gp.y = world.heightAt(gp.x, gp.z) + 0.6 + Math.sin(t * 2.2) * 0.1;
      goldGrp.rotation.x += dt * 2.5;
      goldGrp.rotation.z += dt * 1.5;
    }

    return { bounced, boosted, golden };
  }

  return {
    update,
    get mushrooms() { return shrooms.map(m => ({ x: m.x, z: m.z })); },
    get padList() { return pads.map(p => ({ x: p.x, z: p.z })); },
    get goldenHome() { return goldHome; },
    get goldenLive() { return { x: goldGrp.position.x, z: goldGrp.position.z }; },
    get goldCaught() { return goldCaught; },
  };
}