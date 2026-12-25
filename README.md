# 🌰 小橡果快递 Tiny Acorn Express

一个低多边形风格的微缩森林送货小游戏。纯前端、无构建、打开即玩，手机优先。

**玩它**：https://sddzyxcbs.github.io/tiny-forest-demo/

## 玩法
- 触摸/鼠标拖动（或方向键 / A D）转向小货车
- 收集 8 颗橡果，在倒计时结束前送到树屋
- ⏸ 暂停：顶部中间按钮，或空格 / Esc / P 键；切后台、锁屏自动暂停

## 技术
- three.js r160，ESM 本地化（无 CDN 依赖）+ EffectComposer/UnrealBloom 泛光后期（addons 一并本地化）
- 黄金时刻光影：低角度暖阳侧逆光、丁达尔光柱、ACES 预补偿天空、冷调影子
- 地形、植被、车辆全部程序化生成，无外部美术资源
- 种子随机（mulberry32），世界可复现
- `?autotest` URL 参数：自动驾驶机器人代打完整一局（E2E 测试钩子）

## 本地运行
```bash
python3 -m http.server 8765
# 打开 http://localhost:8765
```
