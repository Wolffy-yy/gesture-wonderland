let landmarker;
let canvas, context, probe, probeContext;

// 暗光下先按画面平均亮度提亮再推理，模型更容易看清手指轮廓。
function prepare(frame) {
  const width = frame.width, height = frame.height;
  if (!canvas || canvas.width !== width || canvas.height !== height) {
    canvas = new OffscreenCanvas(width, height);
    context = canvas.getContext('2d', { willReadFrequently: true });
    probe = new OffscreenCanvas(32, 32);
    probeContext = probe.getContext('2d', { willReadFrequently: true });
  }
  probeContext.drawImage(frame, 0, 0, 32, 32);
  const pixels = probeContext.getImageData(0, 0, 32, 32).data;
  let sum = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    sum += .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
  }
  const average = sum / (pixels.length / 4);
  const gain = average < 50 ? 1.7 : average < 80 ? 1.45 : average < 110 ? 1.2 : 1;
  context.filter = gain > 1 ? `brightness(${gain}) contrast(1.06) saturate(.95)` : 'none';
  context.drawImage(frame, 0, 0, width, height);
  context.filter = 'none';
  return canvas;
}

self.onmessage=async ({data})=>{
  if(data.type==='init'){
    try{
      const {HandLandmarker}=await import(data.module);
      landmarker=await HandLandmarker.createFromOptions(data.wasm,data.options);
      self.postMessage({type:'ready'});
    }catch(error){
      self.postMessage({type:'error',message:String(error)});
    }
  }
  if(data.type==='frame'){
    try{
      const result=landmarker.detectForVideo(prepare(data.frame),data.time);
      self.postMessage({type:'result',result,time:data.time,aspect:data.aspect});
    }catch(error){
      self.postMessage({type:'error',message:String(error)});
    }finally{
      data.frame.close();
    }
  }
};
