const allowed=new Set(['image/jpeg','image/png','image/webp']);
const maxPhotos=24;
const maxSize=25*1024*1024;
const base=import.meta.env.BASE_URL+'photos/';
const defaults=[
  {id:'winter-night',theme:'christmas',name:'冬日星光',url:base+'snow.jpg'},
  {id:'winter-gifts',theme:'christmas',name:'节日礼物',url:base+'gifts.jpg'},
  {id:'birthday-cake',theme:'birthday',name:'生日蛋糕',url:base+'cake.jpg'},
  {id:'birthday-table',theme:'birthday',name:'庆祝时刻',url:base+'party.jpg'},
];
const hiddenKey='gesture-wonderland-album-hidden';

function readHidden(){
  try{
    const raw=JSON.parse(localStorage.getItem(hiddenKey));
    return Array.isArray(raw)?raw.filter(id=>typeof id==='string'):[];
  }catch{
    return [];
  }
}

function openAlbum(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('gesture-wonderland-album',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('Album database is blocked'));
  });
}

function transaction(db,mode,operation){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('photos',mode);
    const request=operation(tx.objectStore('photos'));
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=tx.onerror=()=>reject(tx.error??request.error);
  });
}

async function decodeImage(file){
  if(typeof createImageBitmap==='function'){
    try{
      const bitmap=await createImageBitmap(file);
      return {image:bitmap,width:bitmap.width,height:bitmap.height,close:()=>bitmap.close()};
    }catch{
      // Some browser decoders only support the HTMLImageElement path.
    }
  }
  const url=URL.createObjectURL(file);
  const image=new Image();
  image.src=url;
  try{
    await image.decode();
    return {image,width:image.naturalWidth,height:image.naturalHeight,close:()=>URL.revokeObjectURL(url)};
  }catch(error){
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function resize(file){
  const source=await decodeImage(file);
  try{
    if(!source.width||!source.height) throw new Error('Empty image');
    const factor=Math.min(1,1152/Math.max(source.width,source.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(source.width*factor));
    canvas.height=Math.max(1,Math.round(source.height*factor));
    canvas.getContext('2d').drawImage(source.image,0,0,canvas.width,canvas.height);
    return await new Promise((resolve,reject)=>canvas.toBlob(
      blob=>blob?resolve(blob):reject(new Error('Could not encode photo')),
      'image/webp',.88,
    ));
  }finally{source.close();}
}

export class PhotoManager {
  constructor(){
    this.uploads=[];
    this.remote=[];
    // 删除过的自带照片记在本地，刷新后仍然保持删除状态。
    this.hidden=new Set(readHidden());
    // 好友分享链接只展示分享里的照片，不再混入本机的自带照片。
    this.giftTheme=null;
    this.current=null;
    this.disposed=false;
    this.ready=this.restore();
  }

  async restore(){
    try{
      const db=await openAlbum();
      if(this.disposed){db.close();return;}
      this.db=db;
      const photos=await transaction(this.db,'readonly',store=>store.getAll());
      if(!this.disposed) this.uploads=photos.sort((a,b)=>a.created-b.created).map(photo=>this.withUrl(photo));
    }catch{
      this.db?.close();
      this.db=null;
    }
  }

  withUrl(photo){
    return {...photo,url:URL.createObjectURL(photo.blob),uploaded:true};
  }

  list(theme){
    if(this.giftTheme&&this.giftTheme===theme) return [...this.remote];
    return [
      ...defaults.filter(photo=>photo.theme===theme&&!this.hidden.has(photo.id)),
      ...this.uploads,
      ...this.remote,
    ];
  }

  saveHidden(){
    try{localStorage.setItem(hiddenKey,JSON.stringify([...this.hidden]));}catch{}
  }

  // 好友分享的照片只放在内存里，不写入本地相册。
  setRemote(photos,theme){
    this.remote=(photos||[]).map((photo,index)=>({
      id:'gift-'+index,name:photo.name||'照片',url:photo.data,remote:true,
    }));
    this.giftTheme=theme??null;
  }

  select(id,theme){
    const chosen=this.list(theme).find(photo=>photo.id===id)??null;
    this.current=chosen?.id??null;
    return chosen;
  }

  next(theme){
    const list=this.list(theme), previous=list.findIndex(photo=>photo.id===this.current);
    const photo=list[(previous+1)%list.length]??null;
    this.current=photo?.id??null;
    return photo;
  }

  async add(files){
    await this.ready;
    let saved=0, rejected=0;
    for(const file of files){
      if(this.disposed) break;
      if(!allowed.has(file.type)||file.size>maxSize||this.uploads.length>=maxPhotos){rejected++;continue;}
      try{
        const blob=await resize(file);
        if(this.disposed) break;
        const photo={id:crypto.randomUUID?.()??`${Date.now()}-${Math.random()}`,name:file.name,blob,created:Date.now()};
        if(this.db) await transaction(this.db,'readwrite',store=>store.put(photo));
        if(this.disposed) break;
        this.uploads.push(this.withUrl(photo));
        saved++;
      }catch{rejected++;}
    }
    return {saved,rejected,persistent:!!this.db};
  }

  async remove(id){
    await this.ready;
    if(defaults.some(item=>item.id===id)){
      this.hidden.add(id);
      this.saveHidden();
      if(this.current===id) this.current=null;
      return true;
    }
    const photo=this.uploads.find(item=>item.id===id);
    if(!photo) return false;
    if(this.db) await transaction(this.db,'readwrite',store=>store.delete(id));
    URL.revokeObjectURL(photo.url);
    this.uploads=this.uploads.filter(item=>item.id!==id);
    if(this.current===id) this.current=null;
    return true;
  }

  reset(){this.current=null;}

  dispose(){
    this.disposed=true;
    for(const photo of this.uploads) URL.revokeObjectURL(photo.url);
    this.uploads=[];
    this.remote=[];
    this.db?.close();
  }
}