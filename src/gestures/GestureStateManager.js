import { clamp } from '../engine/random.js';

const thresholds={down:.275,up:.355,stable:120,release:70,hold:380,pinchCooldown:390,poseCooldown:480};

export class GestureStateManager {
  constructor(events) {
    this.events=events;
    this.reset();
  }

  reset() {
    this.lastSeen=-Infinity;
    this.lastPose=-Infinity;
    this.lastPhoto=-Infinity;
    this.stable='neutral';
    this.emittedPose='neutral';
    this.candidate='neutral';
    this.candidateAt=0;
    this.pinchStarted=null;
    this.pinchQualified=false;
    this.pinchFired=false;
    this.pinching=false;
    this.releaseStarted=null;
    this.heartConsumed=false;
    this.heartSamples=[];
    this.lastHeart=-Infinity;
    this.sampleSpacing=65;
    this.tracking=null;
    this.calibration=[];
    this.calibrationSide=null;
  }

  update(hand, now) {
    const sinceLast=now-this.lastSeen;
    if(!hand){
      // 暗光下偶尔丢一两帧很常见，放宽保留时间，避免手势状态反复被清空。
      if(sinceLast>Math.max(380,Math.min(520,this.sampleSpacing*1.9))) this.resetPinch();
      if(sinceLast>Math.max(380,this.sampleSpacing*1.7)){
        this.stable=this.candidate='neutral';
        this.emittedPose='neutral';
        this.heartConsumed=false;
        this.heartSamples=[];
        this.tracking=null;
        this.events.label('把一只手放入画面');
      }
      return;
    }
    if(sinceLast>460&&this.pinchStarted!==null) this.resetPinch();
    if(sinceLast<900) this.sampleSpacing+=.42*(sinceLast-this.sampleSpacing);
    this.lastSeen=now;
    const heartWindow=Math.max(420, Math.min(1200,this.sampleSpacing*3.2));
    // 爱心已经展示时不再识别比心，否则用户想捏合出照片会被“正在识别比心”挡住。
    const allowHeart=this.events.canHeart?.()!==false;
    if(!allowHeart) this.heartSamples=[];
    this.heartSamples=this.heartSamples.filter(time=>now-time<=heartWindow);
    const heartNow=allowHeart&&hand.heart;
    if(heartNow) this.heartSamples.push(now);
    const lastHeartSample=this.heartSamples.at(-1)??-Infinity;
    // 比心是动态姿势，手稍微动一下检测就会闪断；保留更长的“仍在比心”窗口，
    // 避免手指一抖就掉回“手部已追踪”。
    const nearHeart=now-lastHeartSample<=Math.min(1400,Math.max(620,this.sampleSpacing*4.2));
    const heldOrReleasing=this.pinchStarted!==null;
    const pose=nearHeart?'heart':heldOrReleasing?'neutral':hand.fist?'fist':hand.open?'open':'neutral';
    if(pose!==this.candidate){
      this.candidate=pose;
      this.candidateAt=now;
    }
    // 不再要求当前帧也识别到比心：爆散时手在动，检测会闪断，
    // 只要短时间内累计到足够样本就进入爱心。
    const ready=pose==='heart'
      ? this.heartSamples.length>=(this.sampleSpacing>190?2:3)&&now-this.heartSamples[0]>=80
      : now-this.candidateAt>=thresholds.stable;
    if(pose!==this.stable&&ready){
      this.stable=pose;
      this.emittedPose='neutral';
    }
    const cooled=pose==='heart'?now-this.lastHeart>=980:now-this.lastPose>=thresholds.poseCooldown;
    if(pose!=='neutral'&&pose===this.stable&&pose!==this.emittedPose&&cooled){
      this.emittedPose=pose;
      this.lastPose=now;
      if(pose==='heart') this.lastHeart=now;
      this.events.pose(pose);
    }
    const pinching=this.pinchingNow(hand);
    if(nearHeart) {
      this.heartConsumed=true;
      this.resetPinch();
    } else if(this.events.canPhoto?.()===false) {
      this.resetPinch();
      this.heartConsumed=false;
    } else if(!pinching){
      // 拇指与食指明显分开后保持一小段时间才出照片，避免换姿势时误触。
      this.releaseStarted??=now;
      if(now-this.releaseStarted>=thresholds.release){
        if(!this.heartConsumed&&!this.pinchFired&&this.pinchStarted!==null&&
          (this.pinchQualified||this.releaseStarted-this.pinchStarted>=115)&&now-this.lastPhoto>=thresholds.pinchCooldown){
          this.lastPhoto=now;
          this.events.photo();
        }
        this.resetPinch();
        this.heartConsumed=false;
      }
    } else {
      this.releaseStarted=null;
      // 这里不再排除 fist：收拢手指的捏合会被识别成握拳，接触判定里已区分。
      if(!this.heartConsumed){
        if(this.pinchStarted!==null&&now-this.pinchStarted>=36) this.pinchQualified=true;
        this.pinchStarted??=now;
        // 捏住不放同样出照片，避免一直等“松开”而感觉没触发。
        if(!this.pinchFired&&now-this.pinchStarted>=thresholds.hold&&now-this.lastPhoto>=thresholds.pinchCooldown){
          this.pinchFired=true;
          this.lastPhoto=now;
          this.events.photo();
        }
      }
    }

    const pinched=this.pinchStarted!==null;
    if(pose==='neutral'&&!pinched || pose==='open') this.track(hand, now);
    else this.tracking=null;
    const text=this.stable==='heart'?'单手比心':nearHeart?'检测比心…':pinched?'拇指食指捏合 · 松开切换照片':
      this.stable==='fist'?'握拳':this.stable==='open'?'张开手掌':'手部已追踪';
    this.events.label(text);
  }

  // 捏合判定带迟滞：进入后要明显分开才算松开，指尖在阈值附近抖动不会反复触发。
  pinchingNow(hand){
    if(hand.indexPinchContact){ this.pinching=true; return true; }
    if(hand.indexPinchReleased){ this.pinching=false; return false; }
    return this.pinching;
  }

  resetPinch(){
    this.pinchStarted=this.releaseStarted=null;
    this.pinchQualified=this.pinchFired=false;
    this.pinching=false;
  }

  track(hand, now) {
    if(hand.span<.035 || hand.facing<.31){
      this.tracking=null;
      return;
    }
    if(this.calibrationSide!==hand.side){
      this.calibrationSide=hand.side;
      this.calibration=[];
    }
    if(!this.tracking||this.tracking.side!==hand.side||now-this.tracking.now>210){
      this.tracking={x:hand.x,span:hand.span,now,side:hand.side};
      this.events.motion(0,undefined);
      return;
    }
    const previous=this.tracking;
    const factor=1-Math.exp(-Math.min(130,now-previous.now)/78);
    const x=previous.x+(hand.x-previous.x)*factor;
    const span=previous.span+(hand.span-previous.span)*factor;
    this.tracking={x,span,now,side:hand.side};
    if(this.calibration.length<8) this.calibration.push(span);
    const sorted=[...this.calibration].sort((a,b)=>a-b);
    const baseline=sorted[Math.floor(sorted.length*.5)];
    const delta=x-previous.x;
    const zoom=sorted.length>=8 ? clamp(Math.pow(span/baseline,1.14),.68,1.4) : undefined;
    this.events.motion(Math.abs(delta)>.0028&&Math.abs(delta)<.15?delta*6.8:0,zoom);
  }
}
