/**
 * Original landmark-geometry and camera gesture controller.
 * All inference stays on this device. The camera is acquired only in start().
 */
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const pointOK=(p)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,.55*((a.z||0)-(b.z||0)));
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:((a.z||0)+(b.z||0))/2});
const palmScale=(p)=>Math.max(.025,.62*(dist(p[0],p[9])+dist(p[5],p[17])));
const fingerStarts=[5,9,13,17];
function fingerExtended(p,n,s) {
  const path=dist(p[n],p[n+1])+dist(p[n+1],p[n+2])+dist(p[n+2],p[n+3]);
  return dist(p[n],p[n+3])/Math.max(.0001,path)>.81 &&
    dist(p[n+3],p[0])>dist(p[n+1],p[0])*.99 && dist(p[n+3],p[n])>.29*s;
}
function thumbPointsUp(p,scale,sensitivity) {
  const base=p[2],joint=p[3],tip=p[4];
  const rise=base.y-tip.y, side=Math.abs(tip.x-base.x);
  const direct=dist(base,tip),path=dist(base,joint)+dist(joint,tip);
  // Up means toward the top of the screen, independent of left/right handedness.
  // Only the thumb segment is tested; the wrist is not necessarily upright.
  return rise>scale*(.27-.10*sensitivity) &&
    rise>side*(.70-.30*sensitivity) &&
    direct/Math.max(.0001,path)>.74 &&
    tip.y<joint.y+.025*scale &&
    dist(tip,p[8])>.30*scale &&
    dist(tip,midpoint(p[0],p[9]))>.50*scale;
}
function analyzeHand(p,sensitivity) {
  const scale=palmScale(p), fingers=fingerStarts.map(i=>fingerExtended(p,i,scale));
  const count=fingers.filter(Boolean).length;
  const center=midpoint(p[0],p[9]), pinchCenter=midpoint(p[4],p[8]);
  const pinchLimit=.17+.22*sensitivity;
  const pinch=dist(p[4],p[8])/scale < pinchLimit &&
    (count>0 || dist(pinchCenter,center)/scale>.54);
  if(count===0&&thumbPointsUp(p,scale,sensitivity))return {kind:'heart',x:center.x};
  if(pinch) return {kind:'pinch',x:pinchCenter.x,y:pinchCenter.y};
  if(count===0) return {kind:'fist',x:center.x};
  if(count===4) return {kind:'open',x:center.x};
  if(fingers[0]&&fingers[1]&&!fingers[2]&&!fingers[3]) return {kind:'peace',x:p[8].x};
  if(fingers[0]&&count===1) return {kind:'point',x:p[8].x};
  return {kind:'none',x:center.x};
}
export const GESTURE_LABELS=Object.freeze({
  none:'未识别手势',fist:'握拳 · 圣诞树',open:'张开手掌 · 星海',
  heart:'竖大拇指 · 爱心',peace:'比耶 · 平安果',pinch:'拇指食指捏合 · 照片',point:'食指移动 · 旋转'
});
export function classifyGesture(landmarks,sensitivity=.5,aspect=1) {
  const s=clamp(Number.isFinite(sensitivity)?sensitivity:.5,0,1);
  const ratio=clamp(Number.isFinite(aspect)?aspect:1,.4,3);
  const hands=(Array.isArray(landmarks)?landmarks:[]).filter(p=>Array.isArray(p)&&p.length===21&&p.every(pointOK))
    .map(p=>p.map(q=>({...q,x:q.x*ratio,z:(q.z||0)*ratio})));
  const candidates=hands.map(h=>analyzeHand(h,s));
  // Pinch has precedence regardless of handedness; do not let a second open palm steal the event.
  const selected=candidates.find(g=>g.kind==='pinch')||candidates.find(g=>g.kind==='heart')||candidates.find(g=>g.kind==='peace')||candidates.find(g=>g.kind!=='none')||{kind:'none'};
  if(Number.isFinite(selected.x))selected.x/=ratio;
  return selected;
}
const MODE_ACTIONS={fist:'tree',open:'galaxy',heart:'heart',peace:'ring'};
export function createGestureInterpreter(initialSensitivity=.5) {
  let sensitivity=clamp(initialSensitivity,0,1), candidate='none',since=0,latched='none',lastX=null,absenceSince=null;
  function reset(){candidate='none';since=0;latched='none';lastX=null;absenceSince=null;}
  return {
    reset,
    setSensitivity(value){if(Number.isFinite(value))sensitivity=clamp(value,0,1);},
    update(landmarks, now=performance.now(),aspect=1) {
      const gesture=classifyGesture(landmarks,sensitivity,aspect);
      const {kind}=gesture, actions=[];
      if(kind!==candidate){candidate=kind;since=now;lastX=null;}
      // The brief gaps typical of tracking do not immediately rearm the previous action.
      if(kind==='none') {
        absenceSince??=now;
        if(now-absenceSince>170) latched='none';
        return {label:GESTURE_LABELS.none,kind,actions};
      }
      absenceSince=null;
      const held=now-since;
      const dwell=(kind==='pinch'?145:kind==='heart'||kind==='peace'?200:kind==='point'?115:180)+(1-sensitivity)*65;
      if(held>=dwell) {
        if(kind==='point'){
          if(lastX!==null) {
            const delta=clamp((lastX-gesture.x)*2.5,-.28,.28);
            if(Math.abs(delta)>.009) actions.push({type:'rotate',delta});
          }
          lastX=gesture.x;
          latched='point';
        }else if(latched!==kind){
          latched=kind;
          if(kind==='pinch')actions.push({type:'photo',x:clamp(gesture.x,0,1),y:clamp(gesture.y,0,1)});
          else if(MODE_ACTIONS[kind]) actions.push({type:'mode',mode:MODE_ACTIONS[kind]});
        }
      }
      return {label:GESTURE_LABELS[kind],kind,actions};
    }
  };
}

const asset=(path)=>new URL(path,import.meta.url).href;
const sdkUrl=asset('./vendor/mediapipe/vision_bundle.mjs');
const wasmUrl=asset('./vendor/mediapipe/wasm');
const modelUrl=asset('./models/hand_landmarker.task');
function explainError(error) {
  switch(error?.name){
    case 'NotAllowedError': case 'PermissionDeniedError': return '摄像头未获授权，请在浏览器设置中允许使用。';
    case 'NotFoundError':case 'DevicesNotFoundError':return '未找到可用摄像头。';
    case 'NotReadableError':case 'TrackStartError':return '摄像头可能被其他应用占用。';
    case 'OverconstrainedError':return '摄像头不支持当前采集设置。';
    case 'SecurityError':return '浏览器禁止访问摄像头，请使用 HTTPS 或本地页面。';
    default:return '手势识别无法启动，请重新开启摄像头或改用触屏操作。';
  }
}
const isVirtual=(name)=>/cross.?device|virtual|continuity|phone|mobile|跨设备|手机|虚拟|xiaomi|小米/i.test(name||'');
const isIntegrated=(name)=>/integrated|built.?in|internal|front|内置|集成|前置/i.test(name||'');
async function chooseCamera(mediaDevices) {
  const request=(deviceId)=>mediaDevices.getUserMedia({
    audio:false,video:{width:{ideal:480},height:{ideal:360},frameRate:{ideal:24,max:30},...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:'user'}})}
  });
  let stream=await request();
  try{
    const track=stream.getVideoTracks()[0];
    if(!isVirtual(track?.label)) return stream;
    const devices=await mediaDevices.enumerateDevices();
    const preferred=devices.find(d=>d.kind==='videoinput'&&!isVirtual(d.label)&&isIntegrated(d.label))||
      devices.find(d=>d.kind==='videoinput'&&d.label&&!isVirtual(d.label));
    if(preferred?.deviceId&&preferred.deviceId!==track.getSettings?.().deviceId){
      const next=await request(preferred.deviceId);
      stream.getTracks().forEach(t=>t.stop());
      stream=next;
    }
  }catch{/* Keep the already permitted camera if device enumeration or replacement fails. */}
  return stream;
}
async function newLandmarker(){
  const {FilesetResolver,HandLandmarker}=await import(sdkUrl);
  const files=await FilesetResolver.forVisionTasks(wasmUrl);
  const settings={runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.5,minHandPresenceConfidence:.5,minTrackingConfidence:.45};
  // CPU-only fallback on the main thread avoids competing GPU draws with the scene.
  return HandLandmarker.createFromOptions(files,{...settings,baseOptions:{modelAssetPath:modelUrl,delegate:'CPU'}});
}
export function createGestureController({video,onStatus=()=>{},onAction=()=>{},onFrame=()=>{},mediaDevices=globalThis.navigator?.mediaDevices}={}) {
  if(!video)throw new TypeError('camera video is required');
  const interpreter=createGestureInterpreter();
  let token=0,active=false,stream=null,worker=null,landmarker=null,frameHandle=null,watchdog=null,
    busy=false,lastInference=-Infinity,lastFrameTime=0,lastVideoTime=-1,stalled=false,workerTimer=null,pending=null,workerReject=null,recovering=false;
  const status=(message)=>onStatus(message);
  const cancelFrame=()=>{
    if(frameHandle!==null){
      if(typeof video.cancelVideoFrameCallback==='function')video.cancelVideoFrameCallback(frameHandle);
      else globalThis.cancelAnimationFrame?.(frameHandle);
      frameHandle=null;
    }
  };
  function clearWorker(){
    clearTimeout(workerTimer);workerTimer=null;
    workerReject?.(new Error('worker stopped'));workerReject=null;
    worker?.terminate();worker=null;
  }
  function release(){
    cancelFrame();clearInterval(watchdog);watchdog=null;
    clearWorker();
    try{landmarker?.close();}catch{}
    landmarker=null;
    if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
    if(video.srcObject)video.srcObject=null;
    busy=false;recovering=false;lastInference=-Infinity;lastVideoTime=-1;interpreter.reset();
  }
  function stop(){
    token++;active=false;pending=null;release();status('手势已关闭');
  }
  function processLandmarks(landmarks,now){
    const response=interpreter.update(landmarks,now,video.videoWidth/Math.max(1,video.videoHeight));
    onFrame({label:response.label,kind:response.kind,landmarks});
    for(const action of response.actions) onAction(action);
  }
  function initWorker(session){
    return new Promise((resolve,reject)=>{
      if(typeof Worker!=='function'||typeof createImageBitmap!=='function'){reject(new Error('worker image input unsupported'));return;}
      let settled=false;
      const w=new Worker(asset('./hand-worker.js'));
      worker=w;
      const failed=(error)=>{
        if(settled){if(session===token&&active)void recoverMain(session,error);return;}
        settled=true;clearTimeout(workerTimer);workerReject=null;reject(error);
      };
      workerReject=failed;
      workerTimer=setTimeout(()=>failed(new Error('worker init timeout')),18000);
      w.onmessage=({data})=>{
        if(session!==token||worker!==w)return;
        if(data.type==='ready'){
          settled=true;clearTimeout(workerTimer);workerReject=null;resolve();
        }
        else if(data.type==='result'){
          busy=false;
          clearTimeout(workerTimer);workerTimer=null;
          processLandmarks(data.landmarks,performance.now());
        }else if(data.type==='error'){failed(new Error(data.message));}
      };
      w.onerror=(event)=>{if(session===token&&worker===w)failed(new Error(event.message||'worker error'));};
      w.postMessage({type:'init',sdkUrl,wasmUrl,modelUrl});
    });
  }
  async function recoverMain(session,error){
    if(session!==token||!active||recovering)return;
    recovering=true;clearWorker();busy=true;status('手势识别正在切换兼容模式…');
    try{
      const fallback=await newLandmarker();
      if(session!==token||!active){fallback.close();return;}
      landmarker=fallback;busy=false;recovering=false;lastInference=-Infinity;
      status('手势已启动 · 兼容模式');
    }catch(failure){
      if(session!==token)return;
      active=false;release();status(explainError(failure));onFrame({label:'识别启动失败',kind:'none'});
    }
  }
  function schedule(session){
    if(session!==token||!active)return;
    const frame=(now,meta)=>{
      frameHandle=null;
      if(session!==token||!active)return;
      schedule(session);
      if(video.readyState<2||!video.videoWidth)return;
      const vtime=meta?.mediaTime??video.currentTime;
      if(vtime===lastVideoTime)return;
      lastVideoTime=vtime;lastFrameTime=performance.now();
      if(stalled){stalled=false;status('手势已启动');}
      if(busy||now-lastInference<(worker?66:125)||(!worker&&!landmarker))return;
      lastInference=now;
      busy=true;
      if(worker){
        const w=worker;
        createImageBitmap(video).then(bitmap=>{
          if(session!==token||!active||worker!==w){bitmap.close();return;}
          workerTimer=setTimeout(()=>{if(session===token&&worker===w)void recoverMain(session,new Error('worker frame timeout'));},5000);
          w.postMessage({type:'frame',bitmap,timestamp:now},[bitmap]);
        }).catch(error=>{if(session===token&&worker===w)void recoverMain(session,error);});
      }else{
        try{const result=landmarker.detectForVideo(video,now); processLandmarks(result.landmarks,now);}
        catch(error){
          status('识别暂时中断，尝试下一帧');
        }finally{busy=false;}
      }
    };
    if(typeof video.requestVideoFrameCallback==='function')frameHandle=video.requestVideoFrameCallback(frame);
    else if(typeof globalThis.requestAnimationFrame==='function')frameHandle=requestAnimationFrame(frame);
  }
  async function run(session){
    status('正在申请摄像头权限…');
    try{
      if(!mediaDevices?.getUserMedia)throw Object.assign(new Error('camera unavailable'),{name:'SecurityError'});
      const acquired=await chooseCamera(mediaDevices);
      if(session!==token){acquired.getTracks().forEach(t=>t.stop());return false;}
      stream=acquired;
      video.muted=true;video.playsInline=true;video.srcObject=stream;
      await video.play();
      if(session!==token)return false;
      status('正在加载本地手势模型…');
      try{await initWorker(session);}
      catch{
        if(session!==token)return false;
        clearWorker();
        status('正在加载兼容手势引擎…');
        const fallback=await newLandmarker();
        if(session!==token){fallback.close();return false;}
        landmarker=fallback;
      }
      if(session!==token)return false;
      active=true;lastFrameTime=performance.now();stalled=false;lastVideoTime=-1;
      status(landmarker?'手势已启动 · 兼容模式':'手势已启动');
      onFrame({label:'请将双手或单手放在取景范围内',kind:'none'});
      watchTracks(session);
      schedule(session);
      return true;
    }catch(error){
      if(session===token){active=false;release();status(explainError(error));onFrame({label:'识别启动失败',kind:'none'});}
      return false;
    }
  }
  function watchTracks(session){
    for(const track of stream?.getVideoTracks?.()||[]) track.addEventListener?.('ended',()=>{
      if(session===token&&active){stop();status('摄像头已断开，请重新开启。');}
    },{once:true});
    watchdog=setInterval(()=>{
      if(session===token&&active&&performance.now()-lastFrameTime>3000&&!stalled){
        stalled=true;status('摄像头没有新画面，请重新开启或尝试 Chrome。');
        interpreter.reset();onFrame({label:'视频帧停滞',kind:'none'});
      }
    },1000);
  }
  function start(){
    if(active)return Promise.resolve(true);
    if(pending)return pending;
    const session=++token;
    const request=run(session);
    pending=request;
    request.finally(()=>{if(pending===request)pending=null;});
    return request;
  }
  return {start,stop,setSensitivity(value){interpreter.setSensitivity(value);},get active(){return active;}};
}
