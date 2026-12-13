# 资源出处

- Instrument Serif 由 Google Fonts 提供，许可文件在 [public/fonts/OFL.txt](public/fonts/OFL.txt)。
- Hand Landmarker 使用 Google MediaPipe 发布的 [float16 模型](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)。
- 相册预设来自 Unsplash。 [冬日星光](https://images.unsplash.com/photo-1483664852095-d6cc6870702d) · [节日礼物](https://images.unsplash.com/photo-1549465220-1a8b9238cd48) · [生日蛋糕](https://images.unsplash.com/photo-1578985545062-69928b1d9587) · [庆祝时刻](https://images.unsplash.com/photo-1511795409834-ef04bbd61622)。 [Unsplash 许可](https://unsplash.com/license)
- `tests/hand-landmarks.json` 仅包含从公开样本提取的 MediaPipe 关键点。来源为 [握拳](https://storage.googleapis.com/mediapipe-assets/fist.jpg)、[张掌](https://storage.googleapis.com/mediapipe-assets/right_hands.jpg)、[单手比心](https://commons.wikimedia.org/wiki/File:Finger_heart_2024.jpg)、[普通捏合一](https://commons.wikimedia.org/wiki/File:Pinch_and_Flat_bit.jpg) 和 [普通捏合二](https://commons.wikimedia.org/wiki/File:Pinch_and_Open-end_wrench.jpg)。摄像头释放动作测试还使用了 [拇指向上](https://storage.googleapis.com/mediapipe-assets/thumb_up.jpg)。
- 追加回归使用 [倾斜比心](https://commons.wikimedia.org/wiki/File:Twice_mina_with_finger_heart_in_2015_(cropped).jpg) 的关键点和 [伸出食指](https://storage.googleapis.com/mediapipe-assets/pointing_up.jpg) 的释放动作。
- 背景音乐为项目内合成：圣诞曲目使用八音盒音色编配《Silent Night》（公有领域旋律），生日曲目由 `scripts/render-birthday.mjs` 用正弦泛音合成《Happy Birthday》旋律（公有领域）并加轻混响，两者都压缩为 96kbps 单声道 MP3，不依赖第三方音频外链。
