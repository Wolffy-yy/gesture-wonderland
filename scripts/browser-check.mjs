import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
const browser=await chromium.launch({ executablePath:process.env.BROWSER_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:process.env.TEST_GPU==='1'?['--enable-gpu','--use-angle=d3d11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const mobile=process.env.TEST_MOBILE==='1';
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:810}});
  const suffix=mobile?'-mobile':'';
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{
      value:async()=>{throw new DOMException('Camera denied for fallback test','NotAllowedError');},
    });
  });
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text());});
  await page.goto(process.env.TEST_ORIGIN??'http://127.0.0.1:5173');
  await mkdir('.qa',{recursive:true});
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'.qa/home'+suffix+'.png',fullPage:mobile});
  await page.locator('.help-button').click();
  await page.getByText('原创作者：大卫·戴 dy：wdwdwd502',{exact:true}).waitFor();
  await page.locator('#guide [data-close]').click();
  for(const id of ['christmas','birthday']){
    await page.locator('[data-theme='+id+']').click();
    const scene=page.locator('#experience');
    assert.equal(await scene.getAttribute('data-state'),'IDLE');
    assert(await page.locator('#next-photo').isDisabled());
    if(id==='christmas'){
      await page.locator('.camera-button').click();
      await page.locator('.camera-dock[data-camera=error]').waitFor();
      assert.match(await page.locator('.camera-status').textContent(),/摄像头权限未开启/);
    }
    await page.locator('[data-state=ASSEMBLE]:is(button)').click();
    await page.waitForFunction(()=>document.querySelector('#experience').dataset.settled==='ASSEMBLE');
    assert(await page.locator('#next-photo').isDisabled());
    assert.equal(await scene.getAttribute('data-photo'),'');
    await page.screenshot({path:'.qa/'+id+suffix+'.png'});
    const mid=mobile?195:720;
    assert.equal(await page.evaluate(x=>document.elementFromPoint(x,420)?.id,mid),'world-canvas');
    await page.mouse.move(mid,420);
    await page.mouse.down();
    await page.mouse.move(mid+90,420,{steps:4});
    await page.mouse.up();
    await page.mouse.wheel(0,-180);
    if(id==='christmas'){
      await page.locator('#show-heart').click();
      await page.waitForFunction(()=>document.querySelector('#experience').dataset.settled==='HEART');
      await page.screenshot({path:'.qa/heart'+suffix+'.png'});
      await page.locator('#next-photo').click();
      await page.waitForFunction(()=>Boolean(document.querySelector('#experience').dataset.photo));
      await page.waitForFunction(()=>document.querySelector('#experience').dataset.settled==='ASSEMBLE');
      assert.equal(await scene.getAttribute('data-photo'),'');
    }
    await page.locator('button[data-state=EXPLODE]').click();
    assert.equal(await scene.getAttribute('data-state'),'EXPLODE');
    assert.equal(await scene.getAttribute('data-photo'),'');
    await page.waitForFunction(()=>document.querySelector('#experience').dataset.settled==='EXPLODE');
    await page.locator('#next-photo').click();
    await page.waitForFunction(()=>Boolean(document.querySelector('#experience').dataset.photo));
    await page.waitForTimeout(900);
    await page.screenshot({path:'.qa/'+id+'-photo'+suffix+'.png'});
    const first=await scene.getAttribute('data-photo');
    await page.locator('#next-photo').click();
    await page.waitForFunction(id=>document.querySelector('#experience').dataset.photo!==id,first);
    await page.waitForFunction(()=>document.querySelector('#experience').dataset.photo==='',undefined,{timeout:10000});
    await page.locator('#back-home').click();
    assert.equal(await scene.isVisible(),false);
  }
  await page.locator('[data-theme=christmas]').click();
  await page.locator('#photo-input').setInputFiles([
    {name:'upload-jpg.jpg',mimeType:'image/jpeg',buffer:await readFile('public/photos/gifts.jpg')},
    {name:'upload-png.png',mimeType:'image/png',buffer:await readFile('.qa/home'+suffix+'.png')},
    {name:'upload-webp.webp',mimeType:'image/webp',buffer:Buffer.from(await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.getContext('2d').fillRect(0,0,50,50);
      return canvas.toDataURL('image/webp').split(',')[1];
    }),'base64')},
  ]);
  await page.getByRole('status').filter({hasText:'已添加 3 张照片'}).waitFor();
  await page.locator('#open-album').click();
  await page.getByRole('button',{name:'upload-jpg.jpg',exact:true}).click();
  assert.equal(await page.locator('#experience').getAttribute('data-photo'),'');
  await page.locator('button[data-state=EXPLODE]').click();
  await page.locator('#next-photo').click();
  await page.waitForFunction(()=>/^.{30,}$/.test(document.querySelector('#experience').dataset.photo));
  await page.reload();
  await page.locator('[data-theme=birthday]').click();
  await page.locator('#open-album').click();
  await page.getByRole('button',{name:'删除 upload-jpg.jpg',exact:true}).click();
  await page.getByRole('button',{name:'删除 upload-png.png',exact:true}).click();
  await page.getByRole('button',{name:'删除 upload-webp.webp',exact:true}).click();
  await page.getByRole('button',{name:'upload-png.png',exact:true}).waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('Both themes, heart and restoration, controls, photo switching, upload, persistence and deletion passed.',{mobile});
} finally { await browser.close(); }
