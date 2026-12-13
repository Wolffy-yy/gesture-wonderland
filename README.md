# Gesture Wonderland

一个可以用单手操控的 3D 节日奇境。选择圣诞树或生日蛋糕，在星空中聚合、爆散、展示照片或凝聚粒子爱心。支持祝福语、背景音乐与分享链接。

在线体验：https://christmas-birthday-wonderland.pages.dev

GitHub：https://github.com/wdaaaa/christmas-birthday-wonderland

## 启动

需要 Node.js 20.19+ 或 22.12+。在项目目录运行：

```sh
pnpm install
pnpm dev
```

打开 [开发预览](http://127.0.0.1:5173)。运行 `pnpm build` 生成 `dist/`，再用 `pnpm preview` 查看生产版本。静态部署时通过 HTTPS 访问，便于浏览器授予摄像头权限。本机可直接使用 localhost 或 127.0.0.1。

## 玩法

进入主题后，点击右下角「开启摄像头」并授权。画面通过浏览器本地处理，返回首页时摄像头会关闭。

| 手势 | 效果 |
| --- | --- |
| 握拳 | 聚合当前主题 |
| 五指张开 | 爆散粒子 |
| 拇指与食指捏合，再松开 | 粒子爆散或爱心成形后，短暂展示一张拍立得 |
| 拇指与食指交叉，露出两个指尖，收拢其余三指 | 短暂形成一颗 3D 爱心，之后恢复上一形态 |
| 掌心左右移动 | 带惯性的旋转 |
| 掌心靠近或远离镜头 | 缩放，相机开启后以首次稳定掌距为基准 |

用拇指和食指的指尖轻轻捏住（约 0.4 秒），或捏一下再分开。握拳、张开手掌和比心都不会误触照片。做比心时让掌面朝向镜头，保持半秒。光线、遮挡和手掌角度会影响识别。右下角按钮可以聚合、爆散、展示照片和触发爱心。点击「收起画面」可以隐藏摄像头预览，手势识别继续运行。拖动场景旋转，滚轮缩放。

相册支持多选 JPG、PNG、WebP，单张最多 25 MB，最多保存 24 张用户照片。浏览器将上传图片缩放后保存在 IndexedDB，两个主题均可使用。点击缩略图可以指定下一张要播放的照片，点击删除图标可以从本地相册移除；自带的照片同样可以删除，删除状态保存在本机，刷新后仍然生效。拍立得短暂停留约 4 秒，返回聚合时收起。若浏览器禁用本地存储，界面会提示照片只在当前会话可用。

## 背景音乐

- 圣诞主题内置《Silent Night》八音盒纯音乐（约 407KB），生日主题内置原创编配的《生日快乐》温馨八音盒（约 455KB）。均随站点提供，不再依赖外链。
- 音乐在首次点击进入主题后才加载，避免拖慢首屏。
- 顶部音乐按钮可播放 / 暂停；「祝福」面板内可上传本地音乐（MP3 / M4A / WAV，单个不超过 5MB）。超过 5MB 仍可本机播放，但分享链接会自动跳过音乐。

重新生成生日音乐（需要 ffmpeg）：

```sh
node scripts/render-birthday.mjs
ffmpeg -y -i public/audio/birthday-wish.wav -codec:a libmp3lame -b:a 96k -ar 44100 -ac 1 public/audio/birthday-wish.mp3
rm public/audio/birthday-wish.wav
```

## 祝福与分享

- 「祝福」面板可填写名字与祝福语，保存在本地浏览器并显示在画面上；留空则什么都不显示。
- 顶部「隐藏界面」按钮会收起所有文字与按键，只保留祝福语。点击画面任意处或按 Esc 恢复。
- 「生成分享链接」把祝福语、相册里上传的照片和当前音乐打包成链接，30 天内有效。照片支持 JPG / PNG / WebP，单张 ≤25MB；音乐会压缩或跳过到 5MB 以内。链接容量有限时会在提示里说明跳过了几张照片。
- 好友打开链接会直接进入对应主题并聚合造型，看到祝福、照片和音乐；分享照片只在内存中展示，不会写入对方浏览器。
- 分享数据存入 Cloudflare R2（桶 `aurora-noel-gifts`，前缀 `wish:`），30 天后由生命周期规则自动删除。

## 模块与验证

- `src/engine` 管理 WebGL 场景、共享 GPU 粒子引擎、Bloom、环境反射与爱心。
- `src/themes` 提供独立的圣诞树、蛋糕目标坐标与装饰；蛋糕支持粉 / 蓝 / 紫三套主体配色（爆散粒子同步换色），烛焰由着色器实时绘制，树顶星由粒子组成并随树旋转。
- `src/gestures` 管理摄像头、MediaPipe 推理、关键点分类和手势状态。优先在 Worker 里推理，必要时使用限频的主线程模式；模型加载 30 秒超时会提示重试。
- `src/photos` 管理本地相册、纹理生命周期和 3D 拍立得动画（做旧纸边与柔和投影）。
- `src/audio` 管理主题音乐与本地音乐上传，`src/share.js` 负责分享链接的压缩、重试与容错，`src/ui` 管理页面与可访问的控制按钮。

`pnpm test` 运行手势分类与状态测试。保持开发服务器运行后，`pnpm test:browser` 可检查双主题、摄像头权限失败后的备用操作、爱心恢复和相册。脚本在 Windows 默认使用 Chrome，可通过 `BROWSER_PATH` 指定其他 Chromium 浏览器，`TEST_ORIGIN` 指定预览地址，`TEST_MOBILE=1` 使用 390×844 视口。截图保存到 `.qa/`。

`pnpm test:camera` 检查本机摄像头的开启、预览与释放。也可设置 `CAMERA_FIXTURE` 指向一段 Y4M 视频，`EXPECT_STATE` 验证手势触发，或用 `EXPECT_PHOTOS` 验证捏合序列。阶段记录与实测范围见 [DEVLOG.md](DEVLOG.md)。

## 部署到 Cloudflare Pages

首次部署前先确认 R2 已启用，并在 `wrangler.toml` 中绑定桶：

```sh
npm run build
npx wrangler pages deploy dist --project-name christmas-birthday-wonderland --branch main
```

分享接口在 `functions/api/gift.js`。需要为 `wish:` 前缀配置 30 天自动清理：

```sh
npx wrangler r2 bucket lifecycle add aurora-noel-gifts expire-wish-30d "wish:" --expire-days 30
```

字体、照片、模型与测试数据出处见 [ASSET-SOURCES.md](ASSET-SOURCES.md)。

## 许可证

[MIT](LICENSE) © 2026 大卫·戴 (David Dai)
