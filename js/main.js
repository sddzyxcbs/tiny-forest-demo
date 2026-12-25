// 小橡果快递 — 入口：渲染器 / 场景 / 光照 / 主循环
import * as THREE from './three.module.js';
import { buildWorld } from './world.js';
import { buildVan } from './van.js';
import { createGame } from './play.js';

window.__errs = [];
window.addEventListener('error', (e) => window.__errs.push(String(e.message)));

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf0e2bb, 38, 115);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 6, 30);

// 下午的暖光
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6d5c39, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3ae, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
const sc = sun.shadow.camera;
sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34;
sc.near = 5; sc.far = 150;
sc.updateProjectionMatrix();
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(sun.target);

const world = buildWorld(scene);
const van = buildVan();
van.group.position.set(0, world.heightAt(0, 20), 20);
scene.add(van.group);

const game = createGame({ camera, scene, world, van, dom: renderer.domElement });
window.game = game;

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  game.update(dt, t);
  world.update(dt, t, van.group.position);
  const p = van.group.position;
  sun.position.set(p.x + 34, p.y + 46, p.z + 22);
  sun.target.position.copy(p);
  sun.target.updateMatrixWorld();
  renderer.render(scene, camera);
}
tick();
