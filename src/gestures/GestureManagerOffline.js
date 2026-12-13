// 离线单文件版使用的手势占位实现：file:// 下浏览器禁止摄像头，也不打包 20MB 模型。
const offlineMessage = '离线版无法使用摄像头，把项目部署成网址后即可开启手势识别。';

export class GestureManager {
  constructor(video, state, onStatus) {
    this.video = video;
    this.state = state;
    this.onStatus = onStatus;
    this.status = 'off';
    this.active = false;
  }
  start() { this.onStatus('error', offlineMessage); }
  stop() { this.onStatus('off', '摄像头未开启'); }
  dispose() {}
}
