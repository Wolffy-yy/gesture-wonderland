import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

const { BROWSER_PATH, CAMERA_FIXTURE, EXPECT_STATE, EXPECT_PHOTOS, TEST_ORIGIN }=process.env;
const device=CAMERA_FIXTURE ? ['--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+resolve(CAMERA_FIXTURE)] : [];
const browser=await chromium.launch({
  executablePath:BROWSER_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:[...(process.env.TEST_GPU==='1'?['--enable-gpu','--use-angle=d3d11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']),...device],
});
try {
  const origin=TEST_ORIGIN??'http://127.0.0.1:5173';
  const context=await browser.newContext({viewport:{width:960,height:600}});
  await context.grantPermissions(['camera'],{origin});
  const page=await context.newPage();
  const errors=[];
  const workers=[];
  page.on('worker',worker=>workers.push(worker.url()));
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{
    if(msg.type()==='error'&&!msg.text().startsWith('INFO: Created TensorFlow Lite XNNPACK delegate')) errors.push(msg.text());
  });
  await page.addInitScript(()=>{
    window.sceneEvents=[];
    new MutationObserver(records=>{
      for(const record of records){
        if(record.target.id!=='experience') continue;
        window.sceneEvents.push([record.attributeName,record.target.getAttribute(record.attributeName)]);
      }
    }).observe(document,{attributes:true,subtree:true,attributeFilter:['data-state','data-photo']});
  });
  await page.goto(origin);
  await page.locator('[data-theme=christmas]').click();
  const camera=page.locator('.camera-dock');
  if(EXPECT_PHOTOS){
    await page.locator('button[data-state=EXPLODE]').click();
    await page.waitForFunction(()=>document.querySelector('#experience').dataset.settled==='EXPLODE');
  }
  await camera.locator('.camera-button').click();
  const deadline=Date.now()+25000;
  while(!['on','error'].includes(await camera.getAttribute('data-camera'))&&Date.now()<deadline) await page.waitForTimeout(250);
  assert.equal(await camera.getAttribute('data-camera'),'on',await camera.locator('.camera-status').textContent());
  assert(await page.locator('video').evaluate(v=>v.videoWidth>0&&v.srcObject.getVideoTracks()[0].readyState==='live'));
  await camera.getByRole('button',{name:'收起画面'}).click();
  await page.locator('#camera-preview.collapsed').waitFor();
  assert(await page.locator('video').evaluate(v=>v.srcObject.getVideoTracks()[0].readyState==='live'));
  if(CAMERA_FIXTURE){
    await page.waitForFunction(()=>['手部已追踪','握拳','张开手掌','单手比心','捏合 · 松开切换照片'].includes(
      document.querySelector('.gesture-display').textContent),undefined,{timeout:15000});
  }
  if(EXPECT_STATE) await page.waitForFunction(expected=>document.querySelector('#experience').dataset.state===expected,EXPECT_STATE,{timeout:8000});
  if(EXPECT_PHOTOS){
    const actual=await page.waitForFunction(expected=>{
      const shown=window.sceneEvents.filter(([key,value])=>key==='data-photo'&&value).map(([,value])=>value);
      return shown.length>=expected.length&&shown;
    },EXPECT_PHOTOS.split(','),{timeout:14000});
    assert.deepEqual(await actual.jsonValue(),EXPECT_PHOTOS.split(','));
    assert.equal(await page.evaluate(()=>window.sceneEvents.some(([key,value])=>key==='data-state'&&value==='HEART')),false);
  }
  await camera.getByRole('button',{name:'展开画面'}).click();
  assert.equal(await page.locator('#camera-preview').getAttribute('aria-hidden'),'false');
  await page.locator('video').evaluate(video=>window.testTrack=video.srcObject.getVideoTracks()[0]);
  await page.locator('#back-home').click();
  assert.equal(await page.evaluate(()=>window.testTrack.readyState),'ended');
  assert.deepEqual(errors,[]);
  console.log('Camera preview, frame processing and camera cleanup passed.', workers);
} finally { await browser.close(); }
