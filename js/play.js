// 玩法：驾驶、收集橡果、送达树屋、计分区、连击、物理玩具、HUD、触摸/键盘控制、暂停
import * as THREE from './three.module.js';
import { createToys } from './toys.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const TIME_START = 60;     // 初始时间（秒）
const ACORN_BONUS = 8;     // 每颗橡果 +8 秒
const GOLDEN_BONUS = 10;   // 金色橡果 +10 秒
const CHAIN_WINDOW = 6;    // 连击窗口（秒）
const BOOST_DUR = 1.1;     // 加速持续时间（秒）
const BOOST_ADD = 0.9;     // 加速额外速度倍率
const GRAV = 22;
const BOUNCE_VY = 9.6;

export function createGame({ camera, scene, world, van, dom, audio }) {
  let heading = Math.PI; // 车头朝树屋方向
  let steer = 0, steerTarget = 0, keySteer = 0;
  let dragging = false, startX = 0;
  let timeLeft = TIME_START;
  let collected = 0;
  let phase = 'play';
  let started = false; // 首次输入才发动（避免自动开进边界墙）
  let paused = false;
  let score = 0;
  let chain = 0, chainT = 0;
  let elapsed = 0;
  let vy = 0, airborne = false, boostT = 0, landSquash = 0;
  let goldCaught = false;
  const TOTAL = world.acornSpots.length;
  const autotest = location.search.includes('autotest'); // 测试用：URL 带 ?autotest 时自动驾驶
  const toys = createToys({ scene, world });

  let best = null;
  try { best = JSON.parse(localStorage.getItem('acornExpressBest') || 'null'); } catch (_) { /* ignore */ }

  const timerEl = document.getElementById('timer');
  const acornEl = document.getElementById('acorns');
  const hintEl = document.getElementById('hint');
  const ovEl = document.getElementById('overlay');
  const ovTitle = document.getElementById('ovTitle');
  const ovText = document.getElementById('ovText');
  const ovBtn = document.getElementById('ovBtn');
  const ovBtn2 = document.getElementById('ovBtn2');
  const pauseBtn = document.getElementById('pauseBtn');
  const muteBtn = document.getElementById('muteBtn');
  ovBtn.addEventListener('click', () => { if (paused) setPaused(false); else location.reload(); });
  ovBtn2.addEventListener('click', () => location.reload());
  pauseBtn.addEventListener('click', () => { setPaused(true); pauseBtn.blur(); });
  muteBtn.textContent = audio.muted ? '🔇' : '🔊';
  muteBtn.addEventListener('click', () => {
    const m = audio.toggleMute();
    muteBtn.textContent = m ? '🔇' : '🔊';
    muteBtn.blur();
  });
  acornEl.textContent = '🌰 0 / ' + TOTAL;
  timerEl.textContent = '⏱ ' + TIME_START.toFixed(1);

  // ---- 浮动文字 & HUD 弹跳 ----
  function floatText(txt, color) {
    const el = document.createElement('div');
    el.className = 'float';
    if (color) el.style.color = color;
    el.style.left = 'calc(50% + ' + Math.round(Math.random() * 90 - 45) + 'px)';
    el.textContent = txt;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }
  function popChip(el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }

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

  // ---- 收集粒子爆开（共享碎屑池） ----
  const shards = [];
  const shardGeo = new THREE.IcosahedronGeometry(0.09);
  const shardMat = new THREE.MeshBasicMaterial({ color: 0xffcf6e });
  for (let i = 0; i < 54; i++) {
    const m = new THREE.Mesh(shardGeo, shardMat);
    m.visible = false;
    scene.add(m);
    shards.push({ m, vx: 0, vy: 0, vz: 0, life: 0, max: 1 });
  }
  function burst(x, y, z, n) {
    let spawned = 0;
    for (const s of shards) {
      if (s.life > 0) continue;
      if (spawned++ >= n) break;
      s.m.visible = true;
      s.m.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2, sp = 1.8 + Math.random() * 3.2;
      s.vx = Math.cos(a) * sp; s.vz = Math.sin(a) * sp;
      s.vy = 2.5 + Math.random() * 3.5;
      s.max = s.life = 0.55 + Math.random() * 0.25;
      s.m.scale.setScalar(1);
    }
  }

  // ---- 输入：拖动转向（触摸/鼠标通用）+ 键盘兜底 ----
  dom.addEventListener('pointerdown', (e) => {
    audio.unlock();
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
    audio.unlock();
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
      ovText.textContent = '喝口水，看看风景～计时已停' + (best ? ' · 最佳 ' + best.t.toFixed(1) + 's' : '');
      ovBtn.textContent = '▶ 继续';
      ovBtn2.style.display = '';
      ovEl.style.display = 'flex';
      hintEl.style.display = 'none';
      audio.suspend();
    } else {
      ovEl.style.display = 'none';
      ovBtn2.style.display = 'none';
      ovBtn.textContent = '再来一次';
      hintEl.style.display = '';
      audio.resume();
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'play' && !paused && started) setPaused(true);
  });
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'BUTTON') return; // 焦点在按钮上时避免双触发
    if (e.key === ' ' || e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      audio.unlock();
      setPaused(!paused);
    }
  });

  function update(dt, t) {
    if (phase !== 'play' || paused) return;
    if (started) elapsed += dt;

    if (autotest) {
      started = true;
      let tx = world.doorPos.x, tz = world.doorPos.z;
      if (collected < TOTAL) {
        let bd = 1e9, nearest = null;
        for (const a of acorns) {
          if (a.userData.collected) continue;
          const dd = Math.hypot(a.position.x - pos.x, a.position.z - pos.z);
          if (dd < bd) { bd = dd; nearest = a; }
        }
        if (nearest) { tx = nearest.position.x; tz = nearest.position.z; }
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
      // 加速计时
      if (boostT > 0) boostT -= dt;
      // 驾驶（空中操控减弱）
      heading -= steer * 1.55 * (airborne ? 0.55 : 1) * dt;
      const boostMul = boostT > 0 ? 1 + BOOST_ADD * (boostT / BOOST_DUR) : 1;
      const speed = 5.0 * (1 - 0.22 * Math.abs(steer)) * boostMul;
      const fx = Math.sin(heading), fz = Math.cos(heading);
      pos.x += fx * speed * dt;
      pos.z += fz * speed * dt;
      const d = Math.hypot(pos.x, pos.z);
      if (d > 66) { pos.x *= 66 / d; pos.z *= 66 / d; }
      // 垂直物理：蘑菇弹射 / 落地
      const gy = world.heightAt(pos.x, pos.z);
      if (airborne) {
        vy -= GRAV * dt;
        pos.y += vy * dt;
        if (pos.y <= gy) {
          pos.y = gy; airborne = false; vy = 0;
          landSquash = 0.16;
          audio.thud();
        }
      } else {
        pos.y = gy;
      }
      // 玩具碰撞事件
      const ev = toys.update(dt, t, pos, airborne);
      if (ev.bounced) { airborne = true; vy = BOUNCE_VY; audio.boing(); }
      if (ev.boosted) { boostT = BOOST_DUR; audio.boost(); }
      if (ev.golden && !goldCaught) {
        goldCaught = true;
        score += 500;
        timeLeft += GOLDEN_BONUS;
        audio.golden();
        burst(ev.golden.x, world.heightAt(ev.golden.x, ev.golden.z) + 1.2, ev.golden.z, 16);
        floatText('✨ 金色橡果 +500 +' + GOLDEN_BONUS + 's', '#ffd24a');
        popChip(timerEl);
      }
      van.group.rotation.y = heading;
      van.group.rotation.z += (steer * 0.1 - van.group.rotation.z) * Math.min(1, dt * 6);
      for (const w of van.wheels) w.rotation.x += speed * dt * 2.9;
      van.key.rotation.z += dt * (1.2 + speed * 0.5);
      // 落地压扁回弹
      if (landSquash > 0) {
        landSquash -= dt;
        van.group.scale.y = 1 - 0.22 * Math.max(0, landSquash / 0.16);
      } else if (van.group.scale.y !== 1) {
        van.group.scale.y = 1;
      }
      // 引擎声随速度 + 加速时 FOV 冲击
      audio.engine(clamp(speed / 9.5, 0, 1));
      const fovT = boostT > 0 ? 63 : 55;
      if (Math.abs(camera.fov - fovT) > 0.05) {
        camera.fov += (fovT - camera.fov) * Math.min(1, dt * 5);
        camera.updateProjectionMatrix();
      }
    } else {
      van.key.rotation.z += dt * 0.6; // 待命时发条钥匙也慢慢转
    }

    camDesired(camTmp);
    camera.position.lerp(camTmp, 1 - Math.exp(-dt * 4.2));
    camera.lookAt(pos.x + Math.sin(heading) * 3.5, pos.y + 1.5, pos.z + Math.cos(heading) * 3.5);

    // 连击窗口衰减
    if (chainT > 0) { chainT -= dt; if (chainT <= 0) chain = 0; }

    // 橡果：浮动、收集（连击/计分/加时/音效/粒子）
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
        chain++; chainT = CHAIN_WINDOW;
        const mult = Math.min(chain, 5);
        const pts = 100 * mult;
        score += pts;
        timeLeft += ACORN_BONUS;
        audio.collect(chain);
        burst(a.position.x, a.position.y, a.position.z, 12);
        acornEl.textContent = '🌰 ' + collected + ' / ' + TOTAL;
        popChip(acornEl); popChip(timerEl);
        floatText('+' + ACORN_BONUS + 's +' + pts + (mult > 1 ? ' ×' + mult : ''));
        if (collected === TOTAL) {
          world.beacon.visible = true;
          hintEl.textContent = '都齐了！把橡果送到树屋 🏡';
        }
      }
    }

    // 碎屑粒子
    for (const s of shards) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) { s.m.visible = false; continue; }
      s.vy -= 9 * dt;
      s.m.position.x += s.vx * dt;
      s.m.position.y += s.vy * dt;
      s.m.position.z += s.vz * dt;
      s.m.scale.setScalar(Math.max(0.05, s.life / s.max));
      s.m.rotation.x += dt * 7;
      s.m.rotation.z += dt * 5;
    }

    if (started) {
      // 送达判定
      if (collected === TOTAL) {
        const dd = Math.hypot(pos.x - world.doorPos.x, pos.z - world.doorPos.z);
        if (dd < 3.4) {
          phase = 'win';
          score += 500 + Math.round(timeLeft) * 10;
          const stars = elapsed <= 65 ? 3 : elapsed <= 80 ? 2 : 1;
          let newBest = false;
          if (!best || elapsed < best.t - 1e-9) {
            best = { t: elapsed, s: score, st: stars };
            try { localStorage.setItem('acornExpressBest', JSON.stringify(best)); } catch (_) { /* ignore */ }
            newBest = true;
          }
          audio.engineStop();
          audio.fanfare();
          if (newBest) audio.record();
          showOv('送达！🌰×' + TOTAL,
            '用时 ' + elapsed.toFixed(1) + 's ' + '⭐'.repeat(stars) + ' · 得分 ' + score +
            (newBest ? ' · 🏆 新纪录!' : (best ? ' · 最佳 ' + best.t.toFixed(1) + 's' : '')));
          return;
        }
      }

      // 倒计时
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        phase = 'lose';
        audio.engineStop();
        audio.sad();
        showOv('时间到～', '得分 ' + score + ' · 橡果 ' + collected + '/' + TOTAL +
          (best ? ' · 最佳 ' + best.t.toFixed(1) + 's' : '') + '，再试一次？');
      }
      timerEl.textContent = '⏱ ' + timeLeft.toFixed(1);
      timerEl.classList.toggle('urgent', timeLeft < 15);
    }
  }

  // 测试钩子：瞬移（验证玩具触发用）
  function warp(x, z) {
    pos.x = x; pos.z = z;
    pos.y = world.heightAt(x, z);
    airborne = false; vy = 0; boostT = 0;
  }

  return {
    update,
    warp,
    get state() {
      return { phase, collected, TOTAL, timeLeft, heading, x: pos.x, z: pos.z, paused,
               score, chain, elapsed, airborne, boostT, goldCaught };
    },
    get toysInfo() {
      return { mushrooms: toys.mushrooms, pads: toys.padList, golden: toys.goldenHome,
               goldenLive: toys.goldenLive, goldCaught: toys.goldCaught };
    },
  };
}