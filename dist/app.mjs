import {createUI} from './ui.mjs';
import {createScene} from './scene.mjs?v=compat1';
import {createGestureController} from './gesture.mjs';
import {startOpening} from './opening.mjs';
import {setupMusic} from './music.mjs';
import {setupPersonalLetter} from './letter-share.mjs';

const ui = createUI();
let photos=[], photoIndex=-1, mode='tree', cameraActive=false, cameraRequest=0, currentTheme='gold', currentQuality='auto', currentIntensity=.9;
const modes = new Set(['tree','galaxy','heart','ring']);
const themes = new Set(['gold','ice','rose']);
const qualities = new Set(['auto','low','high']);
function show(id) {
  if (!photos.length) return;
  const index = photos.findIndex(p=>p.id===id);
  photoIndex = index >= 0 ? index : (photoIndex+1)%photos.length;
  ui.showPhoto(photos[photoIndex]);
}
const sceneRoot = document.getElementById('scene');
let scene=createScene(sceneRoot,{onPhotoPick:show,renderer:'auto'});
scene.setIntensity?.(currentIntensity);
ui.setRenderer?.(scene.backend);
ui.setPhotoAnchorResolver?.(id=>scene.getPhotoScreenRect?.(id));
function changeRenderer(choice){
  if(!['auto','webgl','canvas'].includes(choice))return;
  try{
    const previous=scene;
    const replacement=createScene(sceneRoot,{onPhotoPick:show,renderer:choice});
    replacement.setMode(mode);
    replacement.setTheme(currentTheme);
    replacement.setQuality(currentQuality);
    replacement.setIntensity?.(currentIntensity);
    replacement.setPhotos(photos.slice());
    scene=replacement;previous.dispose();
    ui.setRenderer?.(scene.backend);
  }catch(error){console.warn('保持当前渲染引擎：',error?.message||error);ui.setRenderer?.(scene.backend);}
}
let modeRequest=0;
const changeMode = async next => {
  if(!modes.has(next)) return;
  const request=++modeRequest;
  if(ui.isPhotoOpen?.())await ui.closePhoto?.();
  if(request!==modeRequest||mode===next)return;
  mode=next; scene.setMode(next); ui.setMode(next);
};
const gesture = createGestureController({
  video:document.getElementById('camera-preview'),
  onStatus: status => ui.setCameraStatus(status),
  onFrame: frame => {if(frame?.label) ui.setGesture(frame.label);ui.setHandSkeleton?.(cameraActive?frame:null);},
  onAction: action => {
    if (!cameraActive || !action) return;
    if(action.type==='mode') changeMode(action.mode);
    else if(action.type==='rotate' && Number.isFinite(action.delta)) scene.rotate(action.delta);
    else if(action.type==='photo'){
      let target=action.id;
      if(!ui.isPhotoOpen?.() && !target && Number.isFinite(action.x) && Number.isFinite(action.y)){
        const rect=sceneRoot.getBoundingClientRect();
        const x=rect.left+(1-Math.max(0,Math.min(1,action.x)))*rect.width;
        const y=rect.top+Math.max(0,Math.min(1,action.y))*rect.height;
        target=scene.pickNearestPhoto?.(x,y,Math.max(85,Math.min(rect.width,rect.height)*.13));
      }
      show(target);
    }
  }
});
function on(name,fn){document.addEventListener('gift:'+name,e=>fn(e.detail));}
on('mode',changeMode);
on('theme',theme=>{if(themes.has(theme)){currentTheme=theme;scene.setTheme(theme);ui.setTheme(theme);}});
on('quality',quality=>{if(qualities.has(quality)){currentQuality=quality;scene.setQuality(quality);}});
on('renderer',changeRenderer);
on('intensity',value=>{if(Number.isFinite(value)){currentIntensity=Math.min(1.6,Math.max(.7,value));scene.setIntensity?.(currentIntensity);}});
on('rotate',delta=>{if(Number.isFinite(delta))scene.rotate(delta);});
on('sensitivity',s=>{if(Number.isFinite(s))gesture.setSensitivity(Math.max(0,Math.min(1,s)));});
on('photo',show);
on('photo-next',()=>show());
on('photo-prev',()=>{if(photos.length){photoIndex=(photoIndex<0?0:(photoIndex-1+photos.length)%photos.length);ui.showPhoto(photos[photoIndex]);}});
const sampleFiles=[
  {file:'winter-cabin.jpg', name:'示例 · 雪夜木屋'},
  {file:'holiday-lights.jpg', name:'示例 · 圣诞灯光'},
  {file:'winter-cocoa.jpg', name:'示例 · 冬日热可可'},
  {file:'holiday-gifts.jpg', name:'示例 · 圣诞礼物'},
  {file:'winter-aurora.jpg', name:'示例 · 极光森林'},
];
let sampleGeneration=0;
function refreshPhotos(){ui.setPhotos(photos.slice());scene.setPhotos(photos.slice());photoIndex=-1;}
async function loadSamples(){
  if(photos.some(p=>p.sample))return;
  const generation=++sampleGeneration;
  const loaded=await Promise.allSettled(sampleFiles.map(async (p,i)=>{
    const response=await fetch(new URL('./samples/'+p.file,import.meta.url));
    if(!response.ok) throw new Error('sample image missing');
    const blob=await response.blob();
    if(!blob.type.startsWith('image/')) throw new Error('invalid sample image');
    return {id:'sample-'+i,url:URL.createObjectURL(blob),name:p.name,sample:true};
  }));
  const valid=loaded.filter(x=>x.status==='fulfilled').map(x=>x.value);
  if(generation!==sampleGeneration){valid.forEach(p=>URL.revokeObjectURL(p.url));return;}
  const available=Math.max(0,24-photos.length);
  photos.push(...valid.slice(0,available));
  valid.slice(available).forEach(p=>URL.revokeObjectURL(p.url));
  refreshPhotos();
}
on('clear-samples',()=>{
  ++sampleGeneration;
  const samples=photos.filter(p=>p.sample);
  photos=photos.filter(p=>!p.sample);
  refreshPhotos();
  samples.forEach(p=>URL.revokeObjectURL(p.url));
});
on('load-samples',loadSamples);
on('photos',files=>{
  for(const file of Array.from(files || [])){
    if(photos.length>=24)break;
    if(!/^image\/(jpeg|png|webp|gif|avif|bmp|heic|heif)$/i.test(file.type) || file.size>20*1024*1024)continue;
    photos.push({id:globalThis.crypto?.randomUUID?.()||'photo-'+Date.now()+'-'+photos.length,url:URL.createObjectURL(file),name:file.name});
  }
  refreshPhotos();
});
on('camera', async enabled=>{
  const request=++cameraRequest;
  if(!enabled){cameraActive=false;gesture.stop();ui.setCameraActive(false);ui.setCameraStatus('摄像头已关闭');return;}
  if(cameraActive)return;
  ui.setCameraStatus('正在申请摄像头权限…');
  try{
    cameraActive=true;ui.setCameraActive(true);
    const result=await gesture.start();
    if(request!==cameraRequest)return;
    if(result===false)throw new Error('无法启动手势控制');
  }catch(err){
    if(request!==cameraRequest)return;
    cameraActive=false;gesture.stop();ui.setCameraActive(false);
    ui.setCameraStatus('启动失败：'+(err?.message || '请检查相机权限'));
  }
});
ui.setMode('tree');
ui.setTheme('gold');
ui.setCameraActive(false);
ui.setCameraStatus('摄像头未开启');
void loadSamples();
setupPersonalLetter();
setupMusic();
startOpening({renderer:scene});
for(const id of ['opening-enter','opening-skip']) document.getElementById(id).disabled=false;
document.documentElement.setAttribute('data-winter-ready','true');
window.addEventListener('pagehide',()=>{
  ++sampleGeneration;cameraActive=false;gesture.stop();scene.dispose();
  photos.forEach(p=>URL.revokeObjectURL(p.url));
});
