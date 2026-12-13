import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeHand } from '../src/gestures/landmarks.js';
import { GestureStateManager } from '../src/gestures/GestureStateManager.js';

const fixture=JSON.parse(readFileSync(new URL('./hand-landmarks.json',import.meta.url),'utf8'));
const hand=name=>analyzeHand(fixture[name].result,fixture[name].aspect);

function run() {
  const events=[];
  const states=new GestureStateManager({
    pose:pose=>events.push(pose),
    photo:()=>events.push('photo'),
    motion:(rotation,zoom)=>events.push({rotation,zoom}),
    label:()=>{},
  });
  return {states,events,discrete:()=>events.filter(event=>typeof event==='string')};
}

test('MediaPipe samples classify a crossed finger heart apart from two fingertip pinches',()=>{
  assert(hand('heart').heart);
  assert(hand('heartTilt').heart);
  for(const name of ['pinchFlat','pinchWrench']){
    const pinch=hand(name);
    assert(pinch.pinch<.255,name);
    assert(!pinch.heart,name);
    assert(pinch.indexPinchContact,name);
    assert(!pinch.indexPinchReleased,name);
  }
  for(const name of ['palm','fist','heart','heartTilt']){
    assert(!hand(name).indexPinchContact,name);
  }
  assert(hand('palm').indexPinchReleased);
  assert(hand('fist').indexPinchReleased);
  assert(hand('fist').fist);
  assert(hand('palm').open);
  const mirrored=structuredClone(fixture.heart);
  for(const point of mirrored.result.landmarks[0]) point.x=1-point.x;
  assert(analyzeHand(mirrored.result,mirrored.aspect).heart);
});

test('a closed fist is never treated as a thumb-index pinch',()=>{
  const pinch=hand('pinchCurled');
  assert(pinch.fist);
  assert(!pinch.heart);
  assert(!pinch.indexPinchContact);
  assert(pinch.indexPinchReleased);
});

test('a straight-index fingertip touch from user photos counts as contact, a visible gap does not',()=>{
  const tips=hand('pinchTips');
  assert(!tips.fist);
  assert(!tips.heart);
  assert(tips.indexPinchContact);
  assert(!tips.indexPinchReleased);
  assert(!hand('pinchGap').indexPinchContact);
});

test('heart detection is disabled while the heart scene is active so pinch can trigger photos',()=>{
  const {states,discrete}=run();
  states.events.canHeart=()=>false;
  for(const at of [0,120,300,480]) states.update(hand('heart'),at);
  assert(!discrete().includes('heart'));
  const contact={...hand('pinchFlat'),fist:false,indexPinch:.20,indexPinchContact:true,indexPinchReleased:false};
  const open={...contact,indexPinchContact:false,indexPinchReleased:true};
  states.update(contact,600);
  states.update(contact,700);
  states.update(open,800);
  states.update(open,900);
  assert(discrete().includes('photo'));
});

test('an open palm during a heart is emitted so the scene can explode',()=>{
  const {states,discrete}=run();
  for(const at of [0,120,300,480]) states.update(hand('heart'),at);
  assert.deepEqual(discrete(),['heart']);
  for(const at of [700,900,1100,1300,1500,1700]) states.update(hand('palm'),at);
  assert.deepEqual(discrete(),['heart','open']);
});

test('a fist after a heart emits a fist pose so the scene can collapse',()=>{
  const {states,discrete}=run();
  for(const at of [0,120,300,480]) states.update(hand('heart'),at);
  assert.deepEqual(discrete(),['heart']);
  for(const at of [700,900,1100,1300,1500,1700]) states.update(hand('fist'),at);
  assert.deepEqual(discrete(),['heart','fist']);
});

test('a tilted heart can trigger after a dropped sample at low camera frame rates',()=>{
  const {states,discrete}=run();
  states.update(hand('heartTilt'),0);
  states.update({...hand('heartTilt'),heart:false},370);
  states.update(hand('heartTilt'),740);
  states.update(hand('heartTilt'),1110);
  assert.deepEqual(discrete(),['heart']);
});

test('pinch begun in a disabled scene does not play a photo after a state change',()=>{
  const {states,discrete}=run();
  let enabled=false;
  states.events.canPhoto=()=>enabled;
  const closed={...hand('pinchFlat'),fist:false,indexPinch:.20,indexPinchContact:true,indexPinchReleased:false};
  const open={...closed,indexPinch:1.2,indexPinchContact:false,indexPinchReleased:true};
  states.update(closed,0);
  states.update(closed,160);
  enabled=true;
  states.update(open,250);
  states.update(open,360);
  assert.deepEqual(discrete(),[]);
  states.update(closed,500);
  states.update(closed,625);
  states.update(open,755);
  states.update(open,850);
  assert.deepEqual(discrete(),['photo']);
});

test('a held thumb-index pinch advances once after release and a heart suppresses an in-flight pinch',()=>{
  const {states,discrete}=run();
  const contact={...hand('pinchFlat'),fist:false,indexPinch:.20,indexPinchContact:true,indexPinchReleased:false};
  const releasing={...contact,indexPinch:.40,indexPinchContact:false,indexPinchReleased:false};
  const idle={...contact,indexPinch:1.2,indexPinchContact:false,indexPinchReleased:true};
  for(const at of [0,100,200,300]) states.update(contact,at);
  assert.deepEqual(discrete(),[]);
  states.update(releasing,360);
  states.update(idle,430);
  states.update(idle,520);
  states.update(idle,620);
  assert.deepEqual(discrete(),['photo']);
  states.update(contact,1300);
  for(const at of [1380,1490,1570,1640]) states.update(hand('heart'),at);
  states.update(idle,1790);
  states.update(idle,1900);
  assert.deepEqual(discrete(),['photo','heart']);
});

test('a brief visible thumb-index pinch with noisy depth advances once on release',()=>{
  const {states,discrete}=run();
  const contact={...hand('pinchFlat'),fist:false,indexPinch:.24,indexPinchContact:true,indexPinchReleased:false};
  const released={...contact,indexPinch:1.2,indexPinchContact:false,indexPinchReleased:true,fist:true};
  states.update(contact,0);
  states.update(contact,49);
  states.update(released,91);
  states.update(released,190);
  states.update(released,260);
  assert.deepEqual(discrete(),['photo']);
});

test('a real thumb-index pinch survives camera jitter and fires once per pinch',()=>{
  const jittered=(name,seed)=>{
    const sample=structuredClone(fixture[name]);
    let state=seed;
    const rand=()=>{state=(state*1103515245+12345)%2147483648;return state/2147483648-.5;};
    for(const set of [sample.result.landmarks[0],sample.result.worldLandmarks[0]]){
      for(const point of set){
        point.x+=rand()*.004;
        point.y+=rand()*.004;
        point.z+=rand()*.004;
      }
    }
    return analyzeHand(sample.result,sample.aspect);
  };
  // 多种帧率与随机抖动下，每次捏合都应且只应出一张照片。
  for(const interval of [50,70,90]){
    for(let seed=1;seed<=12;seed++){
      const {states,discrete}=run();
      let now=0;
      for(let i=0;i<Math.ceil(560/interval);i++){
        states.update(jittered('pinchFlat',seed*31+i),now);
        now+=interval;
      }
      for(let i=0;i<6;i++){
        states.update({...jittered('palm',seed*47+i),open:false},now);
        now+=interval;
      }
      assert.deepEqual(discrete(),['photo'],`interval ${interval} seed ${seed}`);
    }
  }
  // 同样的抖动下，握拳、张掌与比心都不应误触照片。
  for(const name of ['fist','palm','heart','heartTilt']){
    const {states,discrete}=run();
    let now=0;
    for(let i=0;i<14;i++){
      states.update({...jittered(name,i+5),open:false},now);
      now+=70;
    }
    assert(!discrete().includes('photo'),name);
  }
});

test('holding a thumb-index pinch shows a photo once without waiting for release',()=>{
  const {states,discrete}=run();
  const contact={...hand('pinchFlat'),fist:false,indexPinch:.20,indexPinchContact:true,indexPinchReleased:false};
  for(const at of [0,120,300,420]) states.update(contact,at);
  assert.deepEqual(discrete(),['photo']);
  for(const at of [600,800,1000]) states.update(contact,at);
  assert.deepEqual(discrete(),['photo']);
  const open={...contact,indexPinchContact:false,indexPinchReleased:true};
  states.update(open,1150);
  states.update(open,1250);
  assert.deepEqual(discrete(),['photo']);
  for(const at of [1650,1800,2000,2250]) states.update(contact,at);
  assert.deepEqual(discrete(),['photo','photo']);
});

test('an open palm never triggers a photo',()=>{
  const {states,discrete}=run();
  const relaxed={...hand('palm'),open:false};
  for(const at of [0,120,260,400]) states.update(relaxed,at);
  states.update({...relaxed,indexPinch:2.2},520);
  states.update({...relaxed,indexPinch:2.2},640);
  assert.deepEqual(discrete(),[]);
});

test('dropped camera frames do not change the tracked scene or complete a pinch',()=>{
  const {states,discrete}=run();
  states.update(hand('fist'),0);
  states.update(hand('fist'),145);
  states.update({...hand('palm'),open:false},640);
  states.update(null,730);
  states.update(null,965);
  states.update(hand('palm'),1080);
  states.update(hand('palm'),1240);
  assert.deepEqual(discrete(),['fist','open']);
});

test('mirrored hand movement is smoothed and near or far palms change scale within bounds',()=>{
  const {states,events}=run();
  const palm={...hand('palm'),open:false,span:.15,x:.5};
  for(let i=0;i<12;i++) states.update(palm,i*70);
  assert(events.some(event=>event.zoom===1));
  for(let i=12;i<37;i++) states.update({...palm,x:.61,span:.29},i*70);
  assert(events.some(event=>event.rotation>0));
  assert.equal(events.at(-1).zoom,1.4);
  for(let i=37;i<62;i++) states.update({...palm,x:.42,span:.077},i*70);
  assert(events.some(event=>event.rotation<0));
  assert.equal(events.at(-1).zoom,.68);
});
