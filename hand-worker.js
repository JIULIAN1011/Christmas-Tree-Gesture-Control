/* Classic worker so locally vendored MediaPipe can load either WASM module format.
 * Receives transferable image bitmaps, never sends to a remote server.
 */
let detector=null,previousTime=-1;
self.onmessage=async({data})=>{
  if(data.type==='init'){
    try{
      const {FilesetResolver,HandLandmarker}=await import(data.sdkUrl);
      const files=await FilesetResolver.forVisionTasks(data.wasmUrl);
      const options={runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.5,minHandPresenceConfidence:.5,minTrackingConfidence:.45};
      try{
        detector=await HandLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:data.modelUrl,delegate:'GPU'}});
      }catch{
        detector=await HandLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:data.modelUrl,delegate:'CPU'}});
      }
      self.postMessage({type:'ready'});
    }catch(error){self.postMessage({type:'error',message:String(error)});}
  }else if(data.type==='frame'){
    const bitmap=data.bitmap;
    try{
      if(!detector)throw new Error('detector unavailable');
      const timestamp=Math.max(data.timestamp,previousTime+1);
      previousTime=timestamp;
      const result=detector.detectForVideo(bitmap,timestamp);
      self.postMessage({type:'result',landmarks:result.landmarks||[]});
    }catch(error){self.postMessage({type:'error',message:String(error)});}
    finally{bitmap?.close();}
  }
};
