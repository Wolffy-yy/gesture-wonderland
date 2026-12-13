import { icon } from './icons.js';

const palettes = {
  pink: { label: '粉色', swatch: ['#ffb3a7', '#e0566e'] },
  blue: { label: '蓝色', swatch: ['#a9d8ff', '#3f74c9'] },
  purple: { label: '紫色', swatch: ['#d9b8ff', '#7a4bc4'] },
};

export class UIManager {
  constructor(root, themes, actions) {
    this.root=root;
    this.actions=actions;
    root.innerHTML=`
    <div class="world">
      <div class="backdrop"></div><canvas id="world-canvas" aria-hidden="true"></canvas>
      <div class="grain"></div>
      <header class="masthead">
        <button class="brand" type="button" aria-label="Gesture Wonderland 首页">${icon('star',24)}<span>Gesture<span class="brand-divider"> / </span>Wonderland</span></button>
        <div class="mast-actions">
          <button class="icon-only music-button" type="button" aria-label="播放音乐" aria-pressed="false" title="背景音乐">${icon('music',18)}</button>
          <button class="text-button wish-button" type="button" title="祝福语与分享">${icon('pen',16)}<span>祝福</span></button>
          <button class="text-button help-button" type="button">${icon('help',17)}<span>玩法指南</span></button>
          <button class="icon-only hide-button" type="button" aria-label="隐藏所有界面" title="隐藏界面">${icon('eyeOff',18)}</button>
        </div>
      </header>
      <main id="landing" aria-labelledby="landing-title">
        <div class="intro">
          <div class="wish-mark"><span></span>${icon('star',23)}<span></span></div>
          <h1 id="landing-title">Make a <em>Wish.</em></h1>
          <p>用双手开启你的节日惊喜</p>
          <p class="gift-badge" hidden></p>
        </div>
        <div class="theme-grid">
          ${themes.map(theme=>`
          <button class="theme-card ${theme.id}" type="button" data-theme="${theme.id}" style="--accent:${theme.palette}">
            <div class="art-panel" aria-hidden="true"><canvas class="preview" data-preview="${theme.id}"></canvas></div>
            <div class="card-copy">
              <div><span class="theme-cn">${theme.name}</span><h2>${theme.title}</h2><p>${theme.description}</p></div>
              <span class="card-arrow">${icon('arrow',20)}</span>
            </div>
          </button>`).join('')}
        </div>
        <div class="landing-foot"><span></span>选择一个奇境<span></span></div>
      </main>
      <main id="experience" hidden aria-labelledby="scene-title">
        <button class="scene-return text-button" id="back-home" type="button">${icon('back',17)} 返回首页</button>
        <div class="scene-copy">
          <p class="scene-name"></p><h1 id="scene-title"></h1><span class="scene-caption"></span>
          <div class="palette-dock" aria-label="蛋糕主体颜色" hidden>
            <span class="palette-label">主体</span>
            ${Object.entries(palettes).map(([key,item])=>`<button type="button" data-palette="${key}" aria-pressed="false" title="${item.label}主体" style="--swatch-a:${item.swatch[0]};--swatch-b:${item.swatch[1]}"><i></i><span>${item.label}</span></button>`).join('')}
          </div>
          <p class="scene-wish" hidden></p>
        </div>
        <aside class="photo-tools" aria-label="照片">
          <button class="text-button" id="open-album" type="button">${icon('photo',17)} 相册</button>
          <button class="text-button" id="upload-photo" type="button">${icon('upload',17)} 上传照片</button>
        </aside>
        <aside class="camera-dock" aria-label="摄像头">
          <div class="camera-preview" id="camera-preview" hidden><video muted playsinline autoplay></video><span>LIVE</span></div>
          <div class="control-dock" role="group" aria-label="场景控制">
            <button data-state="ASSEMBLE" type="button">${icon('assemble')}<span>聚合</span></button>
            <button data-state="EXPLODE" type="button">${icon('burst')}<span>爆散</span></button>
            <button id="next-photo" type="button" title="仅在爆散或爱心时展示">${icon('photo')}<span>照片</span></button>
            <button id="show-heart" type="button">${icon('heart')}<span>比心</span></button>
          </div>
          <div class="camera-actions">
            <button class="text-button preview-button" type="button" aria-controls="camera-preview" aria-expanded="true" hidden>收起画面</button>
            <button class="text-button camera-button" type="button">${icon('camera',17)}<span>开启摄像头</span><i></i></button>
          </div>
          <p class="camera-status" role="status" hidden></p>
        </aside>
        <div class="gesture-display" role="status" aria-live="polite">拖动旋转 · 滚轮缩放</div>
      </main>
      <dialog class="glass-modal" id="guide">
        <div class="modal-head"><h2>玩法指南</h2><button type="button" class="icon-button" data-close aria-label="关闭">${icon('close')}</button></div>
        <p class="guide-copy">在主题内开启摄像头，将一只手放入画面。</p>
        <dl class="guide-list">
          <dt>握拳</dt><dd>聚合形态</dd>
          <dt>张开手掌</dt><dd>爆散粒子</dd>
          <dt>掌心横移</dt><dd>旋转场景</dd>
          <dt>手掌靠近或远离镜头</dt><dd>缩放主体</dd>
          <dt>拇指与食指捏合再松开</dt><dd>爆散或爱心时展示照片</dd>
          <dt>拇指与食指交叉比心</dt><dd>粒子凝聚成爱心</dd>
        </dl>
        <p>捏合：用拇指和食指的指尖轻轻捏住（约 0.4 秒），或捏一下再松开。握拳、张开手掌和比心都不会误触照片。</p>
        <p>单手比心时，交叠拇指和食指，让两指尖露出，其他三指收拢。将手放在镜头前，保持约半秒。</p>
        <p>用右下角按钮也可操作。拖动旋转，滚轮缩放。</p>
        <p class="creator-credit">原创作者：大卫·戴 dy：wdwdwd502</p>
      </dialog>
      <dialog class="glass-modal" id="album" aria-labelledby="album-title">
        <div class="modal-head"><h2 id="album-title">你的相册</h2><button type="button" class="icon-button" data-close aria-label="关闭">${icon('close')}</button></div>
        <p>选择下一张要展示的照片。上传的照片保存在此浏览器；自带的照片也可以删除，删除后不再出现在本机相册。</p>
        <p class="hint">支持 JPG / PNG / WebP，单张不超过 25MB，最多 24 张。</p>
        <div class="album-list"></div>
        <button id="album-upload" class="text-button" type="button">${icon('upload',17)} 上传照片</button>
      </dialog>
      <dialog class="glass-modal studio-modal" id="studio" aria-labelledby="studio-title">
        <div class="modal-head"><h2 id="studio-title">祝福与分享</h2><button type="button" class="icon-button" data-close aria-label="关闭">${icon('close')}</button></div>
        <section class="studio-block">
          <h3>祝福语</h3>
          <input id="wish-name" class="field" maxlength="20" placeholder="名字（可留空）" autocomplete="off">
          <textarea id="wish-message" class="field" maxlength="60" rows="3" placeholder="写下一句祝福，会显示在画面上"></textarea>
          <p class="hint">保存后祝福语会显示在画面中；留空则什么都不显示。</p>
          <button class="text-button" id="save-wish" type="button">${icon('check',15)} 保存祝福</button>
        </section>
        <section class="studio-block">
          <h3>背景音乐</h3>
          <p class="music-line"><span class="music-title">—</span><span class="music-state"></span></p>
          <div class="studio-row">
            <button class="text-button" id="music-toggle" type="button">${icon('music',15)} 播放 / 暂停</button>
            <button class="text-button" id="music-upload-btn" type="button">${icon('upload',15)} 上传音乐</button>
            <button class="text-button" id="music-default" type="button">恢复默认</button>
          </div>
          <input id="music-input" type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/*" hidden aria-label="上传背景音乐">
          <p class="hint">支持 MP3 / M4A / WAV，单个文件不超过 5MB。超过 5MB 仍可本地播放，但不会随分享链接发送。</p>
        </section>
        <section class="studio-block">
          <h3>分享给朋友</h3>
          <p class="hint">把祝福语、相册里上传的照片和当前音乐打包成链接，30 天内有效。照片 JPG / PNG / WebP，单张 ≤25MB；音乐会压缩到 5MB 以内。</p>
          <button class="action-button" id="create-share" type="button">${icon('share',16)} 生成分享链接</button>
          <p class="share-progress" role="status"></p>
          <div class="share-result" hidden>
            <input readonly aria-label="分享链接">
            <button class="text-button" id="copy-share" type="button">${icon('copy',15)} 复制</button>
            <button class="text-button" id="native-share" type="button">${icon('share',15)} 分享</button>
          </div>
          <p class="share-note"></p>
        </section>
      </dialog>
      <input id="photo-input" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label="选择照片文件">
      <div class="toast" role="status" hidden></div>
    </div>`;
    this.landing=root.querySelector('#landing');
    this.experience=root.querySelector('#experience');
    this.world=root.querySelector('.world');
    this.canvas=root.querySelector('#world-canvas');
    this.guide=root.querySelector('#guide');
    this.album=root.querySelector('#album');
    this.studio=root.querySelector('#studio');
    this.fileInput=root.querySelector('#photo-input');
    this.video=root.querySelector('video');
    this.preview=root.querySelector('#camera-preview');
    this.previewButton=root.querySelector('.preview-button');
    this.previewButton.onclick=()=>this.setPreviewCollapsed(!this.preview.classList.contains('collapsed'));
    root.querySelector('.brand').onclick=actions.home;
    root.querySelector('#back-home').onclick=actions.home;
    root.querySelector('.help-button').onclick=()=>this.guide.showModal();
    for(const dialog of root.querySelectorAll('dialog')) {
      dialog.querySelector('[data-close]').onclick=()=>dialog.close();
      dialog.addEventListener('click',event=>{ if(event.target===dialog) dialog.close(); });
    }
    root.querySelector('.camera-button').onclick=actions.camera;
    root.querySelector('#next-photo').onclick=actions.nextPhoto;
    root.querySelector('#show-heart').onclick=actions.heart;
    root.querySelector('#open-album').onclick=actions.album;
    for(const button of root.querySelectorAll('#album-upload,#upload-photo')) button.onclick=()=>this.fileInput.click();
    this.fileInput.onchange=()=>{
      const files=[...this.fileInput.files];
      this.fileInput.value='';
      if(files.length) actions.upload(files);
    };
    for (const card of root.querySelectorAll('[data-theme]')) {
      card.onclick=()=>actions.enter(card.dataset.theme);
      card.onpointermove=event=>{
        if(event.pointerType==='touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const bounds=card.getBoundingClientRect();
        card.style.setProperty('--tilt-x',`${((event.clientY-bounds.top)/bounds.height-.5)*-5}deg`);
        card.style.setProperty('--tilt-y',`${((event.clientX-bounds.left)/bounds.width-.5)*7}deg`);
      };
      card.onpointerleave=()=>{
        card.style.removeProperty('--tilt-x');
        card.style.removeProperty('--tilt-y');
      };
    }
    root.querySelectorAll('[data-state]').forEach(button=>button.onclick=()=>actions.state(button.dataset.state));

    // 主题配色
    root.querySelectorAll('[data-palette]').forEach(button=>button.onclick=()=>actions.palette(button.dataset.palette));

    // 音乐
    this.musicButton=root.querySelector('.music-button');
    this.musicButton.onclick=()=>actions.musicToggle();
    root.querySelector('#music-toggle').onclick=()=>actions.musicToggle();
    root.querySelector('#music-default').onclick=()=>actions.musicDefault();
    const musicInput=root.querySelector('#music-input');
    root.querySelector('#music-upload-btn').onclick=()=>musicInput.click();
    musicInput.onchange=()=>{
      const file=musicInput.files[0];
      musicInput.value='';
      if(file) actions.musicUpload(file);
    };

    // 祝福与分享
    root.querySelector('.wish-button').onclick=()=>this.openStudio();
    root.querySelector('#save-wish').onclick=()=>actions.saveWish(this.wishInputs().name,this.wishInputs().message);
    root.querySelector('#create-share').onclick=()=>actions.share();
    this.shareInput=root.querySelector('.share-result input');
    root.querySelector('#copy-share').onclick=()=>this.copyShare();
    root.querySelector('#native-share').onclick=()=>actions.nativeShare(this.shareInput.value);

    // 隐藏界面
    this.restoreHandler=event=>{
      if(!this.hidden) return;
      if(event.type==='keydown'&&event.key!=='Escape') return;
      if(event.type==='pointerdown'&&event.target.closest('.scene-wish')) return;
      event.preventDefault();
      event.stopPropagation();
      this.setHidden(false);
      this.toast('界面已恢复');
    };
    root.querySelector('.hide-button').onclick=()=>this.setHidden(true);
    document.addEventListener('pointerdown',this.restoreHandler,true);
    document.addEventListener('keydown',this.restoreHandler,true);
  }

  show(theme) {
    this.landing.hidden=Boolean(theme);
    this.experience.hidden=!theme;
    this.world.dataset.view=theme?.id ?? 'home';
    this.world.querySelector('.palette-dock').hidden=theme?.id!=='birthday';
    if(theme){
      this.experience.dataset.photo='';
      this.experience.dataset.settled='IDLE';
      this.world.style.setProperty('--accent',theme.palette);
      this.experience.querySelector('.scene-name').textContent=theme.name;
      this.experience.querySelector('#scene-title').textContent=theme.title;
      this.setState('IDLE');
      this.setPhotoAvailable(false);
      this.root.querySelector('#back-home').focus({preventScroll:true});
    }
  }

  setState(state) {
    const labels={IDLE:'星尘漂浮',ASSEMBLE:'形态聚合',EXPLODE:'星尘爆散',HEART:'心意绽放'};
    this.experience.querySelector('.scene-caption').textContent=labels[state]??'';
    this.experience.dataset.state=state;
    this.root.querySelectorAll('[data-state]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.state===state)));
  }

  setPhotoAvailable(available) {
    this.experience.querySelector('#next-photo').disabled=!available;
  }

  setGesture(label) {
    const display=this.experience.querySelector('.gesture-display');
    if(display.textContent!==label) display.textContent=label;
  }

  setCamera(status,message) {
    const dock=this.root.querySelector('.camera-dock');
    dock.dataset.camera=status;
    this.preview.hidden=status!=='on';
    this.previewButton.hidden=status!=='on';
    if(status!=='on') this.setPreviewCollapsed(false);
    dock.querySelector('.camera-button span').textContent=status==='on'?'关闭摄像头':status==='loading'?'取消启动':'开启摄像头';
    const info=dock.querySelector('.camera-status');
    info.hidden=status!=='loading'&&status!=='error';
    info.textContent=message;
    this.setGesture(status==='on'?'把一只手放入画面':'拖动旋转 · 滚轮缩放');
  }

  setPreviewCollapsed(collapsed) {
    this.preview.classList.toggle('collapsed',collapsed);
    this.preview.setAttribute('aria-hidden',String(collapsed));
    this.previewButton.setAttribute('aria-expanded',String(!collapsed));
    this.previewButton.textContent=collapsed?'展开画面':'收起画面';
  }

  renderAlbum(photos,current) {
    const list=this.album.querySelector('.album-list');
    list.replaceChildren();
    for(const photo of photos) {
      const item=document.createElement('div');
      item.className='album-item';
      const select=document.createElement('button');
      select.type='button';
      select.className='album-select';
      select.dataset.photoId=photo.id;
      select.setAttribute('aria-pressed',String(current===photo.id));
      const image=new Image();
      image.src=photo.url;
      image.loading='lazy';
      image.alt='';
      const name=document.createElement('span');
      name.textContent=photo.name;
      select.append(image,name);
      select.onclick=()=>{
        this.actions.selectPhoto(photo.id);
        this.album.close();
      };
      item.append(select);
      if(!photo.remote) {
        const remove=document.createElement('button');
        remove.className='icon-button album-remove';
        remove.type='button';
        remove.setAttribute('aria-label','删除 '+photo.name);
        remove.innerHTML=icon('trash',15);
        remove.onclick=async ()=>{
          remove.disabled=true;
          await this.actions.removePhoto(photo.id);
          remove.disabled=false;
        };
        item.append(remove);
      }
      list.append(item);
    }
  }

  setMusic(state) {
    const button=this.musicButton;
    if(!button) return;
    button.innerHTML=icon(state.playing?'music':'musicOff',18);
    button.setAttribute('aria-pressed',String(state.playing));
    button.setAttribute('aria-label',state.playing?'暂停音乐':'播放音乐');
    button.title=state.playing?'暂停音乐':'播放音乐';
    const title=this.studio.querySelector('.music-title');
    const status=this.studio.querySelector('.music-state');
    if(title) title.textContent=state.title;
    if(status) status.textContent=state.playing?'正在播放':state.failed?'加载失败':'已暂停';
  }

  setWish(name,message) {
    this.wish={name:name||'',message:message||''};
    const node=this.experience.querySelector('.scene-wish');
    const text=[this.wish.name,this.wish.message].filter(Boolean).join('，');
    node.textContent=text;
    node.hidden=!text;
  }

  setPalette(active) {
    this.root.querySelectorAll('[data-palette]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.palette===active)));
  }

  setGiftBadge(text) {
    const badge=this.landing.querySelector('.gift-badge');
    badge.hidden=!text;
    badge.textContent=text||'';
  }

  setHidden(hidden) {
    this.hidden=hidden;
    this.world.dataset.ui=hidden?'hidden':'';
    if(hidden) this.toast('界面已隐藏，点击画面任意处恢复');
  }

  openStudio() {
    const {name,message}=this.wish??{name:'',message:''};
    this.studio.querySelector('#wish-name').value=name;
    this.studio.querySelector('#wish-message').value=message;
    if(!this.studio.open) this.studio.showModal();
  }

  wishInputs() {
    return {
      name:this.studio.querySelector('#wish-name').value.trim().replace(/\s+/g,' '),
      message:this.studio.querySelector('#wish-message').value.trim().replace(/\s+/g,' '),
    };
  }

  setShareState({busy=false,progress='',link='',note=''}={}) {
    const button=this.studio.querySelector('#create-share');
    button.disabled=busy;
    button.innerHTML=icon('share',16)+(busy?' 正在生成…':' 生成分享链接');
    this.studio.querySelector('.share-progress').textContent=progress;
    const result=this.studio.querySelector('.share-result');
    result.hidden=!link;
    if(link) this.shareInput.value=link;
    this.studio.querySelector('.share-note').textContent=note;
  }

  async copyShare() {
    const button=this.studio.querySelector('#copy-share');
    try {
      await navigator.clipboard.writeText(this.shareInput.value);
      button.innerHTML=icon('check',15)+' 已复制';
      setTimeout(()=>{button.innerHTML=icon('copy',15)+' 复制';},1800);
    } catch {
      this.shareInput.select();
      this.toast('复制失败，请手动选中链接复制');
    }
  }

  toast(message) {
    const toast=this.root.querySelector('.toast');
    clearTimeout(this.toastTimer);
    toast.textContent=message;
    toast.hidden=false;
    this.toastTimer=setTimeout(()=>toast.hidden=true,3900);
  }
}
