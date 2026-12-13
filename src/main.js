import './ui/style.css';
import { SceneManager } from './engine/SceneManager.js';
import { STATES } from './engine/ParticleEngine.js';
import { ChristmasScene } from './themes/ChristmasScene.js';
import { BirthdayScene } from './themes/BirthdayScene.js';
import { UIManager } from './ui/UIManager.js';
import { GestureManager } from './gestures/GestureManager.js';
import { GestureStateManager } from './gestures/GestureStateManager.js';
import { PhotoManager } from './photos/PhotoManager.js';
import { PhotoOrbitSystem } from './photos/PhotoOrbitSystem.js';
import { HeartEffect } from './engine/HeartEffect.js';
import { MusicManager } from './audio/MusicManager.js';
import { createShareLink, loadGift, loadGiftAudio } from './share.js';

const themes=[ChristmasScene,BirthdayScene];
const previews=new Map();
const wishKey='gesture-wonderland:wish';
const paletteKey='gesture-wonderland:palette';
let ui, manager, photoOrbit, heart, music;
let baseState='IDLE';
let queuedPhoto=null;
let deferredPhoto=false;
let sharedGift=null;
const isPhotoState=state=>state==='EXPLODE'||state==='HEART';
const photos=new PhotoManager();
let uploads=Promise.resolve();

function readWish(){
  try{
    const raw=JSON.parse(localStorage.getItem(wishKey));
    if(raw&&typeof raw==='object') return {name:raw.name||'',message:raw.message||''};
  }catch{}
  return {name:'',message:''};
}
function readPalette(){
  try{
    const raw=JSON.parse(localStorage.getItem(paletteKey));
    if(raw&&typeof raw==='object'&&raw.birthday) return raw;
  }catch{}
  return {birthday:'pink'};
}
let wish=readWish();
const paletteChoice=readPalette();

music=new MusicManager(state=>ui?.setMusic?.(state));

ui=new UIManager(document.querySelector('#app'),themes,{
  enter,home,state:controlState,camera:toggleCamera,nextPhoto,album,selectPhoto,removePhoto,upload,
  heart:showHeart,palette:selectPalette,musicToggle,musicUpload,musicDefault,saveWish,share,nativeShare,
});
ui.setWish(wish.name,wish.message);
ui.setMusic(music.state());

const gestureState=new GestureStateManager({
  pose(pose) {
    if(pose==='heart') showHeart();
    // 握拳和张开手掌在爱心状态下也生效：握拳收起照片回到聚合，张开手掌直接爆散。
    else controlState(pose==='fist'?'ASSEMBLE':'EXPLODE');
  },
  motion(rotation,zoom) {
    if(!manager?.theme) return;
    if(rotation) manager.move(rotation);
    if(zoom!==undefined) manager.scale(zoom);
  },
  label:label=>ui.setGesture(label),
  // 爱心展示期间关闭比心识别，让捏合手势可以直接出照片。
  canHeart:()=>!heart?.active,
  canPhoto:()=>Boolean(manager?.theme)&&isPhotoState(ui.experience.dataset.state),
  photo:()=>{
    if(canTriggerPhoto()) nextPhoto();
    else if(isPhotoState(ui.experience.dataset.state)) deferredPhoto=true;
  },
});
const gestures=new GestureManager(ui.video,gestureState,(status,message)=>ui.setCamera(status,message));

function toggleCamera() {
  if(gestures.status==='on'||gestures.status==='loading') gestures.stop();
  else if(manager?.theme) gestures.start();
}

function startPreviews() {
  for(const theme of themes){
    const canvas=document.querySelector(`[data-preview="${theme.id}"]`);
    const preview=new SceneManager(canvas,{preview:true});
    preview.setTheme(theme,true);
    previews.set(theme.id,preview);
  }
}

function enter(id) {
  const theme=themes.find(item=>item.id===id);
  if(!theme || !manager) return;
  deferredPhoto=false;
  for(const preview of previews.values()) preview.running=false;
  ui.show(theme);
  manager.setTheme(theme);
  if(theme.id==='birthday'){
    const key=paletteChoice.birthday||'pink';
    manager.setPalette(key);
    ui.setPalette(key);
  }
  music.setTheme(theme.id);
  music.play();
  ui.setShareState({});
  manager.engine.onSettled=state=>{
    ui.experience.dataset.settled=Object.keys(STATES)[state];
    ui.setPhotoAvailable(canTriggerPhoto());
    if(deferredPhoto&&canTriggerPhoto()){
      deferredPhoto=false;
      nextPhoto();
    }
  };
  baseState='IDLE';
  heart.prepare();
  photos.reset();
  queuedPhoto=null;
  photoOrbit.clear();
  // 圣诞树出场：粒子划弧后从上到下构建，构建期间就把状态标成聚合。
  if(theme.id==='christmas' && !new URLSearchParams(location.search).get('gift')){
    manager.playEntrance(()=>{
      baseState='ASSEMBLE';
      ui.setState('ASSEMBLE');
    }).then(done=>{
      if(!done) return;
      baseState='ASSEMBLE';
      ui.setState('ASSEMBLE');
    });
  }
}

function home() {
  const previous=manager?.theme?.id;
  deferredPhoto=false;
  if(previous) gestures.stop();
  heart?.clear();
  photoOrbit?.clear();
  photos.reset();
  queuedPhoto=null;
  ui.show(null);
  if(previous) manager.setTheme(null);
  for(const preview of previews.values()) {
    preview.running=true;
    preview.resize();
  }
  if(previous) ui.root.querySelector(`[data-theme="${previous}"]`).focus({preventScroll:true});
}

function displayPhoto(photo){
  photoOrbit.show(photo);
  if(photo) manager.engine.set(STATES.PHOTO);
  if(!photo) ui.experience.dataset.photo='';
}

function nextPhoto(){
  if(!canTriggerPhoto()) return;
  const id=manager.theme.id;
  const photo=queuedPhoto ? photos.select(queuedPhoto,id) : photos.next(id);
  queuedPhoto=null;
  if(photo) displayPhoto(photo);
}

function canTriggerPhoto(){
  const {state,settled}=ui.experience.dataset;
  return Boolean(manager?.theme)&&isPhotoState(state)&&state===settled;
}

function selectPhoto(id){
  queuedPhoto=id;
  ui.toast('已选定照片，爆散或爱心时拇指与食指捏合并松开播放。');
}

function refreshAlbum(){
  if(manager?.theme) ui.renderAlbum(photos.list(manager.theme.id),queuedPhoto??photos.current);
}

async function album(){
  await photos.ready;
  if(!manager?.theme || ui.album.open) return;
  refreshAlbum();
  ui.album.showModal();
}

function upload(files){
  uploads=uploads.then(async ()=>{
    const {saved,rejected,persistent}=await photos.add(files);
    refreshAlbum();
    if(saved) ui.toast(`已添加 ${saved} 张照片${persistent?'':'（仅本次会话）'}${rejected?`，${rejected} 张无法导入`:''}`);
    else ui.toast('无法导入。支持 JPG、PNG、WebP，每张不超过 25 MB，相册最多 24 张上传照片。');
  });
  return uploads;
}

async function removePhoto(id){
  try{
    const selected=photos.current===id;
    if(await photos.remove(id)){
      if(queuedPhoto===id) queuedPhoto=null;
      if(selected&&photos.current===null&&manager?.theme) displayPhoto(null);
    }
    refreshAlbum();
  }catch{ui.toast('照片删除失败，请重试。');}
}

function showHeart(){
  heart?.trigger(baseState);
}

function controlState(state){
  heart?.clear();
  baseState=state;
  setState(state);
}

function setState(state,resume=false) {
  if(!manager?.engine) return;
  if(!isPhotoState(state)){
    deferredPhoto=false;
    photoOrbit.clear();
  }
  if(manager.engine.state!==STATES[state]) ui.experience.dataset.settled='';
  manager.engine.set(STATES[state],resume);
  ui.setState(state);
  ui.setPhotoAvailable(canTriggerPhoto());
}

function selectPalette(key){
  if(!manager?.theme || manager.theme.id!=='birthday') return;
  paletteChoice.birthday=key;
  try{localStorage.setItem(paletteKey,JSON.stringify(paletteChoice));}catch{}
  manager.setPalette(key);
  ui.setPalette(key);
}

function musicToggle(){ music.toggle(); }

function musicUpload(file){
  const result=music.upload(file);
  if(!result.ok){ ui.toast(result.message); return; }
  ui.toast(result.message||'已切换为本地音乐');
}

function musicDefault(){
  music.reset();
  ui.toast('已恢复主题默认音乐');
}

function saveWish(name,message){
  wish={name:(name||'').trim().replace(/\s+/g,' '),message:(message||'').trim().replace(/\s+/g,' ')};
  try{localStorage.setItem(wishKey,JSON.stringify(wish));}catch{}
  ui.setWish(wish.name,wish.message);
  ui.toast(wish.name||wish.message?'祝福语已保存':'已清空祝福语');
}

async function share(){
  if(!manager?.theme){ ui.toast('请先进入一个主题再分享。'); return; }
  if(location.protocol==='file:'){
    ui.setShareState({note:'离线版不能生成分享链接。把项目部署成网址后即可分享。'});
    return;
  }
  const uploaded=photos.list(manager.theme.id).filter(photo=>photo.blob);
  ui.setShareState({busy:true,progress:'正在准备…'});
  try{
    const result=await createShareLink({
      theme:manager.theme.id,palette:manager.theme.id==='birthday'?paletteChoice.birthday:'pink',
      name:wish.name,message:wish.message,photos:uploaded,
      audioFile:music.file,
      onProgress:(index,total)=>ui.setShareState({busy:true,progress:`正在压缩照片 ${index}/${total}`}),
      onAudioProgress:message=>ui.setShareState({busy:true,progress:message}),
    });
    const notes=[];
    if(result.audioSkipped) notes.push('音乐超过 5MB，已自动跳过，链接只包含祝福和照片。');
    else if(result.audioFailed) notes.push('音乐上传失败，已生成不含音乐的链接，祝福和照片正常。');
    if(result.photosSkipped) notes.push(`链接容量有限，另外 ${result.photosSkipped} 张照片未包含。`);
    notes.push(`已包含 ${result.photosIncluded} 张照片${result.hasAudio?'和 1 首音乐':''}。`);
    ui.setShareState({link:result.url,note:notes.join(' ')});
  }catch(error){
    const messages={
      unavailable:'分享服务未启用，请确认已部署到 Cloudflare Pages。',
      network:'网络连接失败，请稍后重试。',
      'photo-too-large':'有照片体积过大，请换一张再试。',
      'too-large':'照片总大小超出限制，请减少照片数量。',
      failed:'生成失败，请稍后重试。',
    };
    ui.setShareState({note:messages[error.message]||'生成失败，请稍后重试。'});
  }
}

async function nativeShare(link){
  if(!link) return;
  if(!navigator.share){ ui.toast('当前浏览器不支持系统分享，请复制链接。'); return; }
  try{
    await navigator.share({
      title:'Gesture Wonderland',text:[wish.name,wish.message].filter(Boolean).join('，')||'送你一份节日惊喜',url:link,
    });
  }catch{}
}

async function loadSharedGift(){
  const id=new URLSearchParams(location.search).get('gift');
  if(!id) return;
  ui.setGiftBadge('正在加载好友的祝福…');
  try{
    const gift=await loadGift(id);
    sharedGift=gift;
    if(gift.name||gift.message){
      wish={name:gift.name||'',message:gift.message||''};
      ui.setWish(wish.name,wish.message);
    }
    // 即使是空分享也要进入“好友分享”模式，不能露出收件人本机的自带照片。
    photos.setRemote(Array.isArray(gift.photos)?gift.photos:[],gift.theme);
    if(gift.palette) paletteChoice.birthday=gift.palette;
    if(themes.some(item=>item.id===gift.theme)) enter(gift.theme);
    // 好友打开时直接聚合出主题，不用再手动点一次。
    if(themes.some(item=>item.id===gift.theme)) controlState('ASSEMBLE');
    ui.setGiftBadge(`来自 ${gift.name||'朋友'} 的节日祝福`);
    if(gift.hasAudio){
      music.pause();
      loadGiftAudio(id).then(blob=>{
        music.setRemote(URL.createObjectURL(blob),gift.audioName||'好友分享的音乐');
      }).catch(()=>{});
    }
  }catch(error){
    ui.setGiftBadge(error.message==='expired'?'这份分享已过期':'分享链接已失效或不存在');
  }
}

try {
  manager=new SceneManager(ui.canvas);
  heart=new HeartEffect(manager,setState);
  photoOrbit=new PhotoOrbitSystem(manager);
  photoOrbit.onShown=photo=>ui.experience.dataset.photo=photo.id;
  photoOrbit.onHidden=()=>ui.experience.dataset.photo='';
  photoOrbit.onError=()=>ui.toast('照片加载失败，请切换到下一张。');
  manager.onFrame=time=>{
    photoOrbit.tick(time);
    heart.tick(time);
  };
  manager.onAfterRender=()=>photoOrbit.render();
  ui.show(null);
  startPreviews();
  loadSharedGift();
} catch {
  ui.toast('此设备无法启动 WebGL 2，请在开启硬件加速的浏览器中打开。');
}

// 浏览器会拦截自动播放，首次点击时补上音乐。
document.addEventListener('pointerdown',()=>music.unlock(),{capture:true,passive:true});

let activePointer, lastX;
ui.canvas.addEventListener('pointerdown',event=>{
  if(!manager?.theme || event.button!==0) return;
  activePointer=event.pointerId;
  lastX=event.clientX;
  ui.canvas.setPointerCapture(activePointer);
});
ui.canvas.addEventListener('pointermove',event=>{
  if(event.pointerId!==activePointer || !manager?.theme) return;
  manager.move((event.clientX-lastX)*.010);
  lastX=event.clientX;
});
for(const type of ['pointerup','pointercancel','lostpointercapture']){
  ui.canvas.addEventListener(type,event=>{
    if(event.pointerId===activePointer) activePointer=undefined;
  });
}
ui.canvas.addEventListener('wheel',event=>{
  if(!manager?.theme) return;
  event.preventDefault();
  manager.scale(manager.zoom*Math.exp(-event.deltaY*.001));
},{passive:false});
window.addEventListener('pagehide',event=>{
  if(event.persisted) return;
  gestures.dispose();
  photos.dispose();
  photoOrbit?.dispose();
  heart?.dispose();
  manager?.dispose();
  music?.dispose();
  for(const preview of previews.values()) preview.dispose();
});
