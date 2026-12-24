# 🎄 圣诞树-手势控制 | Christmas Tree Gesture Control

**冬日来信 · V1.0 / Winter Letter · V1.0**

[在线体验 / Live Demo](https://jiuyi-winter-letter-2026.aerialfolio14.chatgpt.site) · [复刻 Skill / Recreation Skill](skills/winter-letter-recreation/SKILL.md)

## 中文

一款电影感的三维互动圣诞贺卡，使用 Three.js 与 MediaPipe，在浏览器中完成星光动画、手势交互和个性化来信。

### 功能
- 手动拆信，星冠沿星轨点亮圣诞树；极光、飘雪、烟花与《平安夜》背景音乐。
- 任意单手：握拳 → 圣诞树；张掌 → 银河；竖拇指 → 爱心；比耶 → 平安果；捏合查看照片，食指旋转。
- 支持导入本地照片、编辑祝福并生成分享链接。摄像头仅在主动授权后使用，画面只显示手部骨架，不上传原始视频；照片不随链接发送。
- 支持鼠标和触屏，无需摄像头也可体验。

### 运行与复刻
安装 Node.js 20+，克隆后执行：
```bash
git clone https://github.com/JIULIAN1011/Christmas-Tree-Gesture-Control.git
cd Christmas-Tree-Gesture-Control
npm start
```
打开 `http://127.0.0.1:4173`，推荐 Chrome。运行 `npm test` 进行自动化测试。

**使用复刻 Skill：** 将 [`skills/winter-letter-recreation`](skills/winter-letter-recreation) 整个目录复制到 Codex 的 `~/.codex/skills/`（Windows 为 `%USERPROFILE%\.codex\skills\`），然后在 Codex 中输入 `$winter-letter-recreation`，描述你的需求。Skill 包含实现指南与验收清单，帮助从零复刻和自定义。

## English

A cinematic 3D interactive Christmas greeting built with Three.js and MediaPipe, featuring starlight animation, hand gestures, and personalized letters in the browser.

### Features
- Manually open an envelope to reveal a star-built tree, auroras, snow, fireworks, and *Silent Night* background music.
- Either hand: fist → tree; open palm → galaxy; thumbs-up → heart; peace sign → apple; pinch to view photos; point to rotate.
- Import local photos, write a message, and generate a shareable link. Camera access is opt-in; only hand landmarks are displayed. Raw video is not uploaded, and photos are not included in shared links.
- Mouse and touch controls are available without a camera.

### Run & recreate
Install Node.js 20+, then use the clone and start commands above. Open `http://127.0.0.1:4173` in Chrome. Run `npm test` to check the project.

**Recreation Skill:** Copy the entire [`skills/winter-letter-recreation`](skills/winter-letter-recreation) directory into your Codex skills folder (`~/.codex/skills/`), then invoke `$winter-letter-recreation` and describe your desired changes. The skill includes implementation guidance and an acceptance checklist.

## 署名与授权 / Credits & Licensing

由抖音九燚原创分享，禁止倒卖。 / Originally created and shared by 九燚 (Douyin). No resale.

公开供学习与交流；本项目未授予额外开源许可证，第三方资源遵循各自许可。 / Public for learning and reference; no additional open-source license is granted for original project code. Third-party resources retain their respective licenses.

[第三方许可 / Third-party licenses](licenses/README.md) · [公版音乐来源 / Public-domain score source (1910)](licenses/SILENT-NIGHT-1910.txt)
