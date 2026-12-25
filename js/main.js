// 小橡果快递 — 入口：渲染器 / 场景 / 光照 / 主循环
import * as THREE from './three.module.js';
import { buildWorld } from './world.js';
import { buildVan } from './van.js';
import { createGame } from './play.js';
import { createAudio } from './audio.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

window.__errs = [];
window.addEventListener('error', (e) => window.__errs.push(String(e.message)));

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(new THREE.Color().setRGB(1.15, 0.52, 0.16, THREE.LinearSRGBColorSpace), 38, 125);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 6, 30);

// 后期：轻微泛光（窗灯/车头灯/光柱会发光）；失败则退回直接渲染
let composer = null;
try {
  composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth * 0.5, window.innerHeight * 0.5),
    0.65, 0.5, 0.95
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
} catch (e) {
  composer = null;
  window.__errs.push('composer: ' + e.message);
}

// 黄金时刻：低角度暖阳 + 长影子
const hemi = new THREE.HemisphereLight(0x9db8e8, 0x7a5f8f, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffbe6e, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40;
sc.near = 5; sc.far = 160;
sc.updateProjectionMatrix();
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
scene.add(sun.target);

const world = buildWorld(scene);
const van = buildVan();
van.group.position.set(0, world.heightAt(0, 20), 20);
scene.add(van.group);

const audio = createAudio();
const game = createGame({ camera, scene, world, van, dom: renderer.domElement, audio });
window.game = game;
window.__audio = audio; // 测试钩子

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  game.update(dt, t);
  world.update(dt, t, van.group.position);
  const p = van.group.position;
  sun.position.set(p.x + 28, p.y + 26, p.z - 38);
  sun.target.position.copy(p);
  sun.target.updateMatrixWorld();
  if (composer) composer.render();
  else renderer.render(scene, camera);
}
tick();
