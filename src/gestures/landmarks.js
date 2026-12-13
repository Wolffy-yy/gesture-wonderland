import { isFingerHeart } from './fingerHeart.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const projectedDistance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const minus=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const norm=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>{const n=norm(a)||1;return {x:a.x/n,y:a.y/n,z:a.z/n};};
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
function angle(a,b,c){
  return Math.acos(Math.max(-1,Math.min(1,dot(unit(minus(a,b)),unit(minus(c,b))))));
}

export function analyzeHand(result, aspect=4/3){
  const raw=result?.landmarks?.[0];
  if(raw?.length!==21) return null;
  // MediaPipe image Z uses the X scale. Converting X and Z to height
  // units makes the classification invariant to the camera aspect ratio.
  const screen=raw.map(({x,y,z})=>({x:x*aspect,y,z:z*aspect}));
  const p=result.worldLandmarks?.[0]?.length===21 ? result.worldLandmarks[0] : screen;
  const palm=(distance(p[0],p[9])+distance(p[5],p[17]))*.5 || .001;
  const span=(distance(screen[0],screen[9])+distance(screen[5],screen[17]))*.5;
  const projectedSpan=(projectedDistance(screen[0],screen[9])+projectedDistance(screen[5],screen[17]))*.5;
  const fingers=[5,9,13,17].map(mcp=>{
    const pip=angle(p[mcp],p[mcp+1],p[mcp+2]);
    const dip=angle(p[mcp+1],p[mcp+2],p[mcp+3]);
    const reach=distance(p[mcp],p[mcp+3])/palm;
    return {pip,dip,reach,
      extended:pip>2.48&&dip>2.35&&reach>.49,
      curled:(pip<2.09&&reach<.76)||reach<.38};
  });
  const thumbReach=distance(p[4],p[5])/palm;
  const thumbBend=angle(p[2],p[3],p[4]);
  const thumbOpen=thumbBend>2.48&&thumbReach>.60;
  const worldPinch=distance(p[4],p[8])/palm;
  const screenPinch=projectedDistance(screen[4],screen[8])/Math.max(.01,projectedSpan);
  const facing=Math.abs(cross(unit(minus(screen[5],screen[17])),unit(minus(screen[9],screen[0]))).z);
  const pinch=Math.max(worldPinch*.70+screenPinch*.30,screenPinch*.78);
  const isFist=fingers.every(finger=>finger.curled)&&thumbReach<.78;
  const heart=isFingerHeart(screen,fingers,{facing,pinch,screenPinch,worldPinch,thumbBend,thumbReach,palmSpan:projectedSpan});
  // 拇指与食指捏合：世界坐标与画面里的指尖距离同时收紧才算进入。
  // 世界坐标不受手掌朝向影响，画面距离避免深度估计误差造成假贴合。
  const indexPinch=Math.max(worldPinch,screenPinch);
  // 指尖不完全接触（照片里能看到一点缝隙）也要能触发；
  // 用食指/拇指弯曲排除伸直的比心与张开手掌。
  const bending=indexBends(fingers[0])||thumbBend<2.48;
  // 指尖对指尖的捏合：3D 深度在小画面和暗光下误差大，以画面距离为准。
  // 不再要求食指完全伸直（轻轻弯曲也算），用握拳与比心的拇指位置排除误判。
  const thumbAbove=(p[4].y-p[5].y)/palm;
  const tipsTogether=!isFist&&thumbAbove>-.40&&screenPinch<.34&&worldPinch<.80;
  // 握拳不再参与捏合判定：之前把“拳头+拇指向下贴住食指”误判成捏合，会莫名出照片。
  const indexPinchContact=!heart&&(
    tipsTogether||(!isFist&&bending&&worldPinch<.58&&screenPinch<.42)
  );
  // 明显分开、或从捏合变成真正的握拳才算松开，中间区间保持原状态。
  const indexPinchReleased=isFist||worldPinch>.85||screenPinch>.75;
  return {
    pinch,
    indexPinch,
    indexPinchContact,
    indexPinchReleased,
    fist:isFist,
    // 允许一根手指没完全伸直，暗光下不至于因为一点抖动就识别不到张掌。
    open:fingers.filter(finger=>finger.extended).length>=3&&thumbOpen&&screenPinch>.33,
    heart,
    x:1-(raw[0].x+raw[5].x+raw[9].x+raw[17].x)*.25,
    span,facing,
    side:result.handedness?.[0]?.[0]?.categoryName,
  };
}

function indexBends(index){return index.pip<2.31||index.dip<2.24;}

