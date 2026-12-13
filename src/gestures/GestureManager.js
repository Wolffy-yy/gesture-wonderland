import moduleURL from '../../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs?url';
import simdLoader from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import simdBinary from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';
import basicLoader from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url';
import basicBinary from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url';
import { analyzeHand } from './landmarks.js';

const absolute=path=>new URL(path,location.href).href;
const asset=path=>absolute(import.meta.env.BASE_URL+path);
const constraints={video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}},audio:false};
const friendly={
  NotAllowedError:'摄像头权限未开启，可使用鼠标操作。',
  NotFoundError:'未找到摄像头，可使用鼠标操作。',
  NotReadableError:'摄像头可能正在被其他应用占用。',
  SecurityError:'摄像头需要 HTTPS 或 localhost。',
};

export class GestureManager {
  constructor(video, state, onStatus){
    this.video=video;
    this.state=state;
    this.onStatus=onStatus;
    this.generation=0;
    this.active=false;
    this.status='off';
    this.embedded=/MicroMessenger|QQ\/|Weibo|AlipayClient/i.test(navigator.userAgent);
    this.onVisibility=()=>{
      if(document.hidden){
        this.cancelFrame();
        this.state.reset();
      } else if(this.active) this.schedule(this.generation);
    };
    document.addEventListener('visibilitychange',this.onVisibility);
  }

  async start(){
    if(this.status==='on'||this.status==='loading') return;
    const session=++this.generation;
    this.notify('loading','正在启动摄像头…');
    try{
      if(!navigator.mediaDevices?.getUserMedia) throw new DOMException('Camera unavailable','SecurityError');
      const stream=await navigator.mediaDevices.getUserMedia(constraints);
      if(session!==this.generation) {stream.getTracks().forEach(track=>track.stop());return;}
      this.stream=stream;
      this.video.srcObject=stream;
      for(const track of stream.getTracks()) track.addEventListener('ended',()=>{
        if(session===this.generation) this.fail('摄像头连接已断开。');
      });
      await this.video.play();
      if(session!==this.generation) return;
      this.notify('loading','正在载入手势模型…');
      // 弱网下模型可能一直加载不完，超时后给出可重试的提示。
      clearTimeout(this.startTimer);
      this.startTimer=setTimeout(()=>{
        if(session===this.generation&&!this.active){
          this.fail(this.embedded
            ?'微信等内置浏览器可能限制摄像头，请用系统浏览器打开。'
            :'手势模型加载超时，请检查网络后点击“开启摄像头”重试。');
        }
      },30000);
      const {FilesetResolver,HandLandmarker}=await import('@mediapipe/tasks-vision');
      const simd=await FilesetResolver.isSimdSupported();
      if(session!==this.generation) return;
      const wasm={wasmLoaderPath:absolute(simd?simdLoader:basicLoader),wasmBinaryPath:absolute(simd?simdBinary:basicBinary)};
      // 暗光下画面会先由 Worker 提亮，这里再放宽一点置信度，避免手在画面里却检测不到。
      const options={baseOptions:{modelAssetPath:asset('models/hand_landmarker.task'),delegate:'CPU'},
        runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.50,minHandPresenceConfidence:.50,minTrackingConfidence:.46};
      if(typeof OffscreenCanvas==='function'&&typeof createImageBitmap==='function'){
        try { await this.startWorker(session,wasm,options); }
        catch {
          if(session!==this.generation) return;
          this.worker?.terminate();
          this.worker=null;
        }
      }
      if(session!==this.generation) return;
      if(!this.worker){
        const model=await HandLandmarker.createFromOptions(wasm,options);
        if(session!==this.generation){model.close();return;}
        this.model=model;
      }
      this.active=true;
      this.lastSubmit=-Infinity;
      this.lastVideoTime=-1;
      clearTimeout(this.startTimer);
      this.startTimer=null;
      this.notify('on','摄像头已开启');
      this.schedule(session);
    }catch(error){
      if(session===this.generation) this.fail(friendly[error.name]??'无法载入手势识别，可使用鼠标操作。');
    }
  }

  startWorker(session,wasm,options){
    return new Promise((resolve,reject)=>{
      const worker=new Worker(asset('vision-worker.js'));
      this.worker=worker;
      const timeout=setTimeout(()=>reject(new Error('Worker timed out')),18000);
      this.abortWorkerInit=()=>{
        clearTimeout(timeout);
        reject(new Error('Camera session stopped'));
      };
      const done=callback=>value=>{
        clearTimeout(timeout);
        this.abortWorkerInit=null;
        callback(value);
      };
      const ready=done(resolve), failed=done(reject);
      worker.onerror=event=>{
        event.preventDefault();
        if(session!==this.generation) return;
        if(this.active) this.fail('手势识别中断，可使用鼠标操作。');
        else failed(new Error(event.message));
      };
      worker.onmessage=({data})=>{
        if(session!==this.generation) return;
        if(data.type==='ready') ready();
        if(data.type==='result'){
          this.busy=false;
          if(this.active&&!document.hidden){
            const hand=analyzeHand(data.result,data.aspect);
            if(location.search.includes('handdebug')) window.__hand=hand;
            this.state.update(hand,data.time);
          }
        }
        if(data.type==='error'){
          if(this.active) this.fail('手势识别中断，可使用鼠标操作。');
          else failed(new Error(data.message));
        }
      };
      worker.postMessage({type:'init',module:absolute(moduleURL),wasm,options});
    });
  }

  schedule(session){
    if(!this.active||session!==this.generation||document.hidden||this.frameId!==undefined) return;
    const callback=now=>{
      this.frameId=undefined;
      if(!this.active||session!==this.generation) return;
      this.schedule(session);
      const videoTime=this.video.currentTime;
      if(this.busy||now-this.lastSubmit<(this.worker?62:105)||videoTime===this.lastVideoTime||this.video.readyState<2) return;
      this.lastSubmit=now;
      this.lastVideoTime=videoTime;
      this.submit(now,session);
    };
    if(this.video.requestVideoFrameCallback){
      this.frameKind='video';
      this.frameId=this.video.requestVideoFrameCallback(callback);
    } else {
      this.frameKind='raf';
      this.frameId=requestAnimationFrame(callback);
    }
  }

  async submit(time,session){
    const aspect=this.video.videoWidth/this.video.videoHeight || 4/3;
    try {
      if(this.worker){
        this.busy=true;
        const frame=await createImageBitmap(this.video,{resizeWidth:480,resizeHeight:Math.round(480/aspect)});
        if(!this.active||session!==this.generation||document.hidden){
          frame.close();
          if(session===this.generation) this.busy=false;
          return;
        }
        try { this.worker.postMessage({type:'frame',frame,time,aspect},[frame]); }
        catch(error) { frame.close();throw error; }
      } else if(this.model) {
        const result=this.model.detectForVideo(this.video,time);
        const hand=analyzeHand(result,aspect);
        if(location.search.includes('handdebug')) window.__hand=hand;
        this.state.update(hand,time);
      }
    }catch{
      if(session===this.generation) this.fail('无法处理摄像头图像，可使用鼠标操作。');
    }
  }

  cancelFrame(){
    if(this.frameId===undefined) return;
    if(this.frameKind==='video') this.video.cancelVideoFrameCallback(this.frameId);
    else cancelAnimationFrame(this.frameId);
    this.frameId=undefined;
  }

  notify(status,message){this.status=status;this.onStatus(status,message);}

  stop(notify=true){
    ++this.generation;
    clearTimeout(this.startTimer);
    this.startTimer=null;
    this.active=this.busy=false;
    this.cancelFrame();
    this.abortWorkerInit?.();
    this.abortWorkerInit=null;
    this.worker?.terminate();
    this.worker=null;
    this.model?.close();
    this.model=null;
    this.stream?.getTracks().forEach(track=>track.stop());
    this.stream=null;
    this.video.srcObject=null;
    this.state.reset();
    if(notify) this.notify('off','摄像头未开启');
  }

  fail(message){this.stop(false);this.notify('error',message);}
  dispose(){this.stop();document.removeEventListener('visibilitychange',this.onVisibility);}
}
