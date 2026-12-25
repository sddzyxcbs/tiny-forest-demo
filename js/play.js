// 玩法：驾驶、收集橡果、送达树屋、倒计时、HUD、触摸/键盘控制
import * as THREE from './three.module.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createGame({ camera, scene, world, van, dom }) {
  let heading = Math.PI; // 车头朝树屋方向
  let steer = 0, steerTarget = 0, keySteer = 0;
  let dragging = false, startX = 0;
  let timeLeft = 120;
  let collected = 0;
  let phase = 'play';
  let started = false; // 首次输入才发动（避免自动开进边界墙）
  let paused = false;
  const TOTAL = world.acornSpots.length;
  const TIME_LIMIT = 120;
  const autotest = location.search.includes('autotest'); // 测试用：URL 带 ?autotest 时自动驾驶

  const timerEl = document.getElementById('timer');
  const acornEl = document.getElementById('acorns');
  const hintEl = document.getElementById('hint');
  const ovEl = document.getElementById('overlay');
  const ovTitle = document.getElementById('ovTitle');
  const ovText = document.getElementById('ovText');
  const ovBtn = document.getElementById('ovBtn');
  const ovBtn2 = document.getElementById('ovBtn2');
  const pauseBtn = document.getElementById('pauseBtn');
  ovBtn.addEventListener('click', () => { if (paused) setPaused(false); else location.reload(); });
  ovBtn2.addEventListener('click', () => location.reload());
  pauseBtn.addEventListener('click', () => { setPaused(true); pauseBtn.blur(); });
  acornEl.textContent = '🌰 0 / ' + TOTAL;
  timerEl.textContent = '⏱ ' + TIME_LIMIT.toFixed(1);

  // ---- 橡果 ----
  const acorns = [];
  const bodyGeo = new THREE.SphereGeometry(0.2, 12, 10);
  const capGeo = new THREE.SphereGeometry(0.235, 12, 8);
  const stemGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.12, 6);
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xb07a3e });
  const capMat = new THREE.MeshLambertMaterial({ color: 0x6f4726 });
  world.acornSpots.forEach((s, i) => {
    const grp = new THREE.Group();
    const b = new THREE.Mesh(bodyGeo, bodyMat);
    b.scale.set(1, 1.3, 1); b.castShadow = true;
    const c = new THREE.Mesh(capGeo, capMat);
    c.scale.set(1, 0.5, 1); c.position.y = 0.2;
    const st = new THREE.Mesh(stemGeo, capMat);
    st.position.y = 0.32;
    grp.add(b, c, st);
    grp.position.set(s.x, s.y + 0.55, s.z);
    grp.userData = { base: s.y + 0.55, ph: i * 0.9, collected: false, ct: 0 };
    scene.add(grp);
    acorns.push(grp);
  });

  // ---- 输入：拖动转向（触摸/鼠标通用）+ 键盘兜底 ----
  dom.addEventListener('pointerdown', (e) => {
    dragging = true; startX = e.clientX;
    try { dom.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    if (!started) {
      started = true;
      hintEl.textContent = '出发！收集橡果 → 送到树屋 🌰';
    }
  });
  dom.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    steerTarget = clamp((e.clientX - startX) / (window.innerWidth * 0.26), -1, 1);
  });
  const endDrag = () => { dragging = false; steerTarget = 0; };
  dom.addEventListener('pointerup', endDrag);
  dom.addEventListener('pointercancel', endDrag);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a') keySteer = -1;
    if (e.key === 'ArrowRight' || e.key === 'd') keySteer = 1;
    if (!started && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'a' || e.key === 'd')) {
      started = true;
      hintEl.textContent = '出发！收集橡果 → 送到树屋 🌰';
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'ArrowRight' || e.key === 'd') keySteer = 0;
  });

  // ---- 相机跟随 ----
  const pos = van.group.position;
  const camTmp = new THREE.Vector3();
  function camDesired(out) {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    out.set(pos.x - fx * 7.6, pos.y + 3.3, pos.z - fz * 7.6);
    return out;
  }
  camDesired(camTmp);
  camera.position.copy(camTmp);

  function showOv(title, text) {
    ovTitle.textContent = title;
    ovText.textContent = text;
    ovEl.style.display = 'flex';
    hintEl.style.display = 'none';
  }

  // ---- 暂停：按钮 / 键盘 / 切后台自动暂停 ----
  function setPaused(p) {
    if (phase !== 'play') return;
    paused = p;
    if (p) {
      ovTitle.textContent = '⏸ 暂停';
      ovText.textContent = '喝口水，看看风景～计时已停';
      ovBtn.textContent = '▶ 继续';
      ovBtn2.style.display = '';
      ovEl.style.display = 'flex';
      hintEl.style.display = 'none';
    } else {
      ovEl.style.display = 'none';
      ovBtn2.style.display = 'none';
      ovBtn.textContent = '再来一次';
      hintEl.style.display = '';
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'play' && !paused && started) setPaused(true);
  });
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'BUTTON') return; // 焦点在按钮上时避免双触发
    if (e.key === ' ' || e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      setPaused(!paused);
    }
  });

  function update(dt, t) {
    if (phase !== 'play' || paused) return;

    if (autotest) {
      started = true;
      let tx = world.doorPos.x, tz = world.doorPos.z;
      if (collected < TOTAL) {
        let bd = 1e9, best = null;
        for (const a of acorns) {
          if (a.userData.collected) continue;
          const dd = Math.hypot(a.position.x - pos.x, a.position.z - pos.z);
          if (dd < bd) { bd = dd; best = a; }
        }
        if (best) { tx = best.position.x; tz = best.position.z; }
      }
      const want = Math.atan2(tx - pos.x, tz - pos.z);
      let err = want - heading;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      steerTarget = clamp(-err * 2.2, -1, 1);
    }

    // 转向
    const target = autotest ? steerTarget : (dragging ? steerTarget : keySteer);
    steer += (target - steer) * Math.min(1, dt * 9);

    if (started) {
      // 驾驶
      heading -= steer * 1.55 * dt;
      const speed = 5.0 * (1 - 0.22 * Math.abs(steer));
      const fx = Math.sin(heading), fz = Math.cos(heading);
      pos.x += fx * speed * dt;
      pos.z += fz * speed * dt;
      const d = Math.hypot(pos.x, pos.z);
      if (d > 66) { pos.x *= 66 / d; pos.z *= 66 / d; }
      pos.y = world.heightAt(pos.x, pos.z);
      van.group.rotation.y = heading;
      van.group.rotation.z += (steer * 0.1 - van.group.rotation.z) * Math.min(1, dt * 6);
      for (const w of van.wheels) w.rotation.x += speed * dt * 2.9;
      van.key.rotation.z += dt * (1.2 + speed * 0.5);
    } else {
      van.key.rotation.z += dt * 0.6; // 待命时发条钥匙也慢慢转
    }

    camDesired(camTmp);
    camera.position.lerp(camTmp, 1 - Math.exp(-dt * 4.2));
    camera.lookAt(pos.x + Math.sin(heading) * 3.5, pos.y + 1.5, pos.z + Math.cos(heading) * 3.5);

    // 橡果：浮动、收集
    for (const a of acorns) {
      const u = a.userData;
      if (u.collected) {
        u.ct += dt;
        const k = Math.max(0, 1 - u.ct * 3.4);
        a.scale.setScalar(k);
        a.position.y += dt * 1.6;
        a.rotation.y += dt * 6;
        continue;
      }
      a.position.y = u.base + Math.sin(t * 2 + u.ph) * 0.12;
      a.rotation.y += dt * 1.4;
      if (Math.hypot(a.position.x - pos.x, a.position.z - pos.z) < 1.9) {
        u.collected = true;
        collected++;
        acornEl.textContent = '🌰 ' + collected + ' / ' + TOTAL;
        if (collected === TOTAL) {
          world.beacon.visible = true;
          hintEl.textContent = '都齐了！把橡果送到树屋 🏡';
        }
      }
    }

    if (started) {
      // 送达判定
      if (collected === TOTAL) {
        const dd = Math.hypot(pos.x - world.doorPos.x, pos.z - world.doorPos.z);
        if (dd < 3.4) {
          phase = 'win';
          showOv('送达！🌰×' + TOTAL, '用时 ' + (TIME_LIMIT - timeLeft).toFixed(1) + ' 秒，小动物们都很开心～');
          return;
        }
      }

      // 倒计时
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        phase = 'lose';
        showOv('时间到～', '橡果们还在森林里等你，再试一次？');
      }
      timerEl.textContent = '⏱ ' + timeLeft.toFixed(1);
      timerEl.classList.toggle('urgent', timeLeft < 15);
    }
  }

  return {
    update,
    get state() { return { phase, collected, TOTAL, timeLeft, heading, x: pos.x, z: pos.z, paused }; },
  };
}
