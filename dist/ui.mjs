import {mountAurora} from './aurora.mjs';
const modes = Object.freeze({
  tree: { index: '01', title: 'AURORA CHRISTMAS', description: '极光雪夜' },
  galaxy: { index: '02', title: 'NEBULA OF WINTER', description: '满天星河' },
  heart: { index: '03', title: 'SEALED WITH LOVE', description: '心意如初' },
  ring: { index: '04', title: 'APPLE OF PEACE', description: '一颗平安果' }
});
const themes = ['gold', 'ice', 'rose'];
const cameraLabels = Object.freeze({
  idle: '等待开启', loading: '正在加载手势模型…', starting: '正在开启摄像头…',
  ready: '手势识别已就绪', running: '识别中', active: '识别中',
  paused: '识别已暂停', stopped: '摄像头已关闭', error: '识别启动失败',
  unsupported: '当前设备不支持手势'
});
// The skeleton preview contains only normalized joint coordinates; never
// copy the source video into this canvas.
const HAND_BONES = Object.freeze([
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],
  [13,17],[17,18],[18,19],[19,20],[17,0]
]);
const validJoint = joint => !!joint && Number.isFinite(joint.x) && Number.isFinite(joint.y);
const gestureLabels = Object.freeze({
  none: '正在等待手势', open: '张开手掌', palm: '张开手掌', fist: '握拳',
  pinch: '捏合 · 照片', heart: '竖拇指 · 爱心', thumbsUp: '竖拇指 · 爱心', thumbs_up: '竖拇指 · 爱心', thumb: '竖拇指 · 爱心', ring: '单手比耶 · 平安果', peace: '单手比耶 · 平安果', doublePeace: '单手比耶 · 平安果', point: '食指指向', rotate: '旋转'
});

export function drawHandSkeleton(context, hands, width, height, sourceWidth=0, sourceHeight=0) {
  context.fillStyle = '#000';
  context.fillRect(0,0,width,height);
  if (!Array.isArray(hands) || !hands.length || width<=0 || height<=0) return;
  // Preserve the source aspect ratio and mirror front-facing coordinates.
  const aspect = sourceWidth > 0 && sourceHeight > 0
    ? sourceWidth / sourceHeight : 4/3;
  const contentWidth = Math.min(width, height*aspect);
  const contentHeight = Math.min(height, width/aspect);
  const left = (width-contentWidth)/2, top = (height-contentHeight)/2;
  const point = joint => [left + (1-joint.x)*contentWidth, top + joint.y*contentHeight];
  context.save();
  context.beginPath(); context.rect(left,top,contentWidth,contentHeight); context.clip();
  const unit = Math.min(width,height);
  const lineWidth = Math.max(1,unit*.014);
  const jointRadius = Math.max(1.5,unit*.021);
  for (const [index,hand] of hands.slice(0,2).entries()) {
    if (!Array.isArray(hand) || hand.length < 21) continue;
    const color = index === 0 ? '#75efb5' : '#f6d48b';
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    for (const [a,b] of HAND_BONES) {
      if (!validJoint(hand[a]) || !validJoint(hand[b])) continue;
      const [ax,ay] = point(hand[a]), [bx,by] = point(hand[b]);
      context.moveTo(ax,ay); context.lineTo(bx,by);
    }
    context.stroke();
    context.fillStyle = '#f2fff6';
    context.beginPath();
    for (const joint of hand.slice(0,21)) {
      if (!validJoint(joint)) continue;
      const [x,y] = point(joint);
      context.moveTo(x+jointRadius,y);
      context.arc(x,y,jointRadius,0,Math.PI*2);
    }
    context.fill();
  }
  context.restore();
}

// The app owns photo order. This viewer owns only display layers, animation
// tokens and focus; it emits navigation requests rather than changing index.
// Accept projected client rectangles from either renderer. Keep this math
// based on the untransformed modal and actual photo display area.
function photoRect(rect) {
  const x=rect?.x??rect?.left, y=rect?.y??rect?.top;
  const width=rect?.width, height=rect?.height;
  return [x,y,width,height].every(Number.isFinite)&&width>0&&height>0
    ? {x,y,width,height} : null;
}
export function createPhotoViewer({
  dialog, primary, incoming, caption, prev, next, stage, closeButton, emit,
  reducedMotion=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false,
  activeElement=()=>document.activeElement,
  readStyle=element=>getComputedStyle(element),
  focusFallback=()=>document.getElementById('photo-upload'),
  thumbnailAnchor=id=>Array.from(globalThis.document?.querySelectorAll?.('.photo-thumb')||[])
    .find(element=>element.dataset.photoId===String(id))?.getBoundingClientRect()
}) {
  let current=null, trigger=null, closing=false, anchorResolver=null;
  let modalToken=0, imageToken=0, modalAnimation=null, motionPhase='closed';
  let swipe=null;
  const settle=animation=>animation?.finished?.catch(()=>{}) ?? Promise.resolve();
  function cancelModal(){
    ++modalToken;
    modalAnimation?.cancel();modalAnimation=null;
  }
  const animate=(element,frames,duration,easing='cubic-bezier(.22,.7,.27,1)')=>{
    if(reducedMotion() || typeof element.animate!=='function')return null;
    return element.animate(frames,{duration,easing,fill:'both'});
  };
  const centerFrame={opacity:1,transform:'translate(0px,0px) scale(1)'};
  function commit(photo) {
    current=photo;
    primary.src=photo.url;
    primary.alt=photo.name || '冬日记忆';
    caption.textContent=photo.name || '一份冬日记忆';
  }
  function visibleStyle() {
    const style=readStyle(dialog);
    return {opacity:Number(style?.opacity ?? 1),transform:style?.transform || 'none'};
  }
  function setPhotoAnchorResolver(resolver) {
    anchorResolver=typeof resolver==='function'?resolver:null;
  }
  function anchoredFrame(photoId) {
    const modal=photoRect(dialog.getBoundingClientRect());
    const photoStage=photoRect(stage.getBoundingClientRect())||modal;
    let anchor;
    try{anchor=photoRect(anchorResolver?.(photoId));}catch{}
    if(!anchor){try{anchor=photoRect(thumbnailAnchor(photoId));}catch{}}
    if(!anchor || !modal || !photoStage)return {opacity:.08,transform:'translate(0px,0px) scale(.12)'};
    // Align the actual displayed photo area to the attachment instead of
    // aligning the dialog's caption or chrome. Transform origin is center.
    const mx=modal.x+modal.width/2, my=modal.y+modal.height/2;
    const px=photoStage.x+photoStage.width/2, py=photoStage.y+photoStage.height/2;
    const scale=Math.max(.005,Math.min(1,anchor.width/photoStage.width,anchor.height/photoStage.height));
    const dx=anchor.x+anchor.width/2-mx-(px-mx)*scale;
    const dy=anchor.y+anchor.height/2-my-(py-my)*scale;
    const round=n=>Math.round(n*10000)/10000;
    return {opacity:.08,transform:`translate(${round(dx)}px,${round(dy)}px) scale(${round(scale)})`};
  }
  async function move(frames,duration,phase,hold=false,easing) {
    const token=++modalToken;
    motionPhase=phase;
    const animation=animate(dialog,frames,duration,easing);
    modalAnimation=animation;
    await settle(animation);
    if(token!==modalToken || modalAnimation!==animation)return false;
    if(hold){motionPhase='at-anchor';}
    else{cancelModal();motionPhase='idle';}
    return true;
  }
  async function expand(from, duration=255) {
    dialog.getBoundingClientRect();
    dialog.classList.add('photo-visible');
    dialog.classList.add('photo-travel');
    const finished=await move([from,centerFrame],duration,'opening');
    if(finished)dialog.classList.remove('photo-travel');
    return finished;
  }
  function revealFromCurrent() {
    const from=visibleStyle();
    cancelModal();closing=false;
    return expand(from,235);
  }
  async function retract(photoId,phase='retracting') {
    const from=visibleStyle();
    cancelModal();
    // Resolve at the instant the current photo returns: the scene may have
    // rotated or drifted while this image was open.
    const to=anchoredFrame(photoId);
    dialog.classList.remove('photo-visible');
    dialog.classList.add('photo-travel');
    return move([from,{...to,opacity:0}],225,phase,true,'cubic-bezier(.42,0,.72,.96)');
  }
  function open(photo) {
    trigger=activeElement();
    commit(photo);
    if(typeof dialog.showModal==='function')dialog.showModal();
    else dialog.setAttribute('open','');
    const origin=anchoredFrame(photo.id);
    void expand(origin,280);
    closeButton?.focus?.({preventScroll:true});
  }
  async function decode(image) {
    if(typeof image.decode==='function'){
      try{await image.decode();return true;}catch{return !!(image.complete&&image.naturalWidth);}
    }
    if(image.complete)return image.naturalWidth>0;
    return new Promise(resolve=>{
      image.addEventListener('load',()=>resolve(true),{once:true});
      image.addEventListener('error',()=>resolve(false),{once:true});
    });
  }
  async function show(photo) {
    if(!photo?.url)return closePhoto();
    const token=++imageToken;
    // Supersede a pending close, but let its geometry remain intact until
    // the newer image is ready to travel.
    const wasClosing=closing;
    closing=false;
    incoming.hidden=true;
    if(!dialog.open){open(photo);return;}
    if(current?.url===photo.url && current?.id===photo.id){
      if(wasClosing||motionPhase==='retracting'||motionPhase==='at-anchor'||motionPhase==='closing')void revealFromCurrent();
      return;
    }
    incoming.src=photo.url;
    incoming.alt='';
    const loaded=await decode(incoming);
    if(token!==imageToken || !dialog.open || closing)return;
    if(!loaded){
      if(wasClosing||motionPhase==='retracting'||motionPhase==='at-anchor'||motionPhase==='closing')void revealFromCurrent();
      return;
    }
    if(reducedMotion()){
      cancelModal();commit(photo);incoming.hidden=true;
      dialog.classList.add('photo-visible');dialog.classList.remove('photo-travel');motionPhase='idle';return;
    }
    // Never directly crossfade between enlarged photos. First fly the old
    // photo to its projected scene rectangle. Keep the prepared new image
    // hidden until that return completes.
    const returned=await retract(current?.id);
    if(!returned || token!==imageToken || !dialog.open || closing)return;
    // The return animation holds an invisible frame at the old anchor.
    // Swap and start at the new anchor in the same task (no clear-frame flash).
    cancelModal();
    commit(photo);
    incoming.hidden=false;
    const from=anchoredFrame(photo.id);
    const expanded=await expand(from,255);
    if(expanded&&token===imageToken)incoming.hidden=true;
  }
  async function closePhoto() {
    if(!dialog.open || closing)return;
    closing=true;
    const token=++imageToken;
    incoming.hidden=true;
    const returned=await retract(current?.id,'closing');
    if(!returned || token!==imageToken || !closing || !dialog.open)return;
    cancelModal();closing=false;
    if(typeof dialog.close==='function')dialog.close();
    else{dialog.removeAttribute('open');closed();}
  }
  function closed() {
    if(dialog.open)return;
    ++imageToken;closing=false;cancelModal();
    incoming.hidden=true;motionPhase='closed';
    dialog.classList.remove('photo-visible');dialog.classList.remove('photo-travel');
    const destination=trigger && trigger.isConnected!==false?trigger:focusFallback();
    destination?.focus?.({preventScroll:true});
    trigger=null;
  }
  function navigate(step) {
    if(!dialog.open || closing || prev.disabled || next.disabled)return;
    emit(step===1?'photo-next':'photo-prev');
  }
  prev.addEventListener('click',()=>navigate(-1));
  next.addEventListener('click',()=>navigate(1));
  closeButton.addEventListener('click',()=>void closePhoto());
  dialog.addEventListener('cancel',event=>{event.preventDefault();void closePhoto();});
  dialog.addEventListener('close',closed);
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const bounds=dialog.getBoundingClientRect();
    if(event.clientX<bounds.left || event.clientX>bounds.left+bounds.width || event.clientY<bounds.top || event.clientY>bounds.top+bounds.height)void closePhoto();
  });
  dialog.addEventListener('keydown',event=>{
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();event.stopPropagation();
      navigate(event.key==='ArrowRight'?1:-1);
    } else if(event.key==='Escape'){
      event.preventDefault();event.stopPropagation();void closePhoto();
    }
  });
  stage.addEventListener('pointerdown',event=>{
    if(!['touch','pen'].includes(event.pointerType)||event.target?.closest?.('button'))return;
    swipe={id:event.pointerId,x:event.clientX,y:event.clientY};
    try{stage.setPointerCapture(event.pointerId);}catch{}
  });
  stage.addEventListener('pointerup',event=>{
    if(!swipe || swipe.id!==event.pointerId)return;
    const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;swipe=null;
    if(Math.abs(dx)>35 && Math.abs(dx)>Math.abs(dy)*1.25)navigate(dx<0?1:-1);
  });
  stage.addEventListener('pointercancel',()=>{swipe=null;});
  function setPhotoCount(count){
    prev.disabled=next.disabled=count<2;
    if(count===0 && dialog.open)void closePhoto();
  }
  return {show,closePhoto,isPhotoOpen:()=>dialog.open&&!closing,setPhotoCount,setPhotoAnchorResolver};
}

export function createUI() {
  const $ = id => document.getElementById(id);
  const scene = $('scene');
  const aurora = mountAurora($('aurora-sky'));
  window.addEventListener('pagehide', aurora.dispose, {once:true});
  const cameraToggle = $('camera-toggle');
  const cameraCard = $('camera-card');
  const cameraStatus = $('camera-status');
  const cameraVideo = $('camera-preview');
  const skeleton = $('hand-skeleton');
  const handContext = skeleton?.getContext('2d', {alpha:false});

  const photoInput = $('photo-input');
  const photoList = $('photo-list');
  const settings = $('settings-modal');
  const photoModal = $('photo-modal');
  const modeButtons = [...document.querySelectorAll('.mode-button[data-mode]')];
  const themeButtons = [...document.querySelectorAll('.theme-button[data-theme]')];
  let cameraActive = false;
  let photos = [];
  let modalTrigger = null;
  const emit = (type, detail) => document.dispatchEvent(new CustomEvent('gift:' + type, {detail}));
  const photoViewer = createPhotoViewer({
    dialog:photoModal, primary:$('photo-full'), incoming:$('photo-incoming'),
    caption:$('photo-caption'), prev:$('photo-prev'), next:$('photo-next'),
    stage:$('photo-stage'), closeButton:$('photo-close'), emit
  });


  function setMode(mode) {
    if (!Object.hasOwn(modes, mode)) return;
    const info = modes[mode];
    document.body.dataset.mode = mode;
    modeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
    $('mode-index').textContent = info.index + ' / 04';
    $('mode-title').textContent = info.title;
    $('mode-description').textContent = info.description;
  }

  function selectMode(mode) {
    setMode(mode);
    emit('mode', mode);
  }

  function setTheme(theme) {
    if (!themes.includes(theme)) return;
    document.body.dataset.theme = theme;
    themeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.theme === theme)));
  }

  function setRenderer(backend) {
    const value = String(backend ?? '').toLowerCase();
    const status = {webgl: 'WebGL 三维', canvas: 'Canvas 兼容', auto: '检测中', pending: '检测中', unavailable: '不可用'}[value] || '检测中';
    $('renderer-status').textContent = status;
  }

  function clearHandSkeleton() {
    if (!handContext) return;
    handContext.setTransform(1,0,0,1,0,0);
    handContext.fillStyle = '#000';
    handContext.fillRect(0,0,skeleton.width,skeleton.height);
  }

  function setHandSkeleton(frame) {
    if (!handContext) return;
    if (!cameraActive) { clearHandSkeleton(); return; }
    const width = skeleton.clientWidth, height = skeleton.clientHeight;
    if (width <= 0 || height <= 0) { clearHandSkeleton(); return; }
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const pixelWidth = Math.max(1, Math.round(width*dpr));
    const pixelHeight = Math.max(1, Math.round(height*dpr));
    if (skeleton.width !== pixelWidth || skeleton.height !== pixelHeight) {
      skeleton.width = pixelWidth; skeleton.height = pixelHeight;
    }
    const hands = Array.isArray(frame?.landmarks) ? frame.landmarks : [];
    if (!hands.length) { clearHandSkeleton(); return; }
    handContext.setTransform(pixelWidth/width,0,0,pixelHeight/height,0,0);
    drawHandSkeleton(handContext, hands, width, height, cameraVideo.videoWidth, cameraVideo.videoHeight);
  }

  function setCameraStatus(status) {
    const value = typeof status === 'object' && status !== null
      ? status.message ?? status.label ?? status.status ?? status.state ?? status.kind ?? '等待开启'
      : status;
    const message = cameraLabels[value] ?? String(value || '等待开启');
    cameraStatus.textContent = message;
    cameraToggle.title = message;
    const notice = $('camera-notice');
    const isFailure = /失败|不支持|拒绝|不可用|错误|error|denied|unsupported|failed/i.test(message);
    notice.textContent = isFailure ? message + '。仍可通过点击和拖动体验。' : '';
    notice.hidden = !isFailure;
    if (isFailure || /关闭|暂停|stopped|paused/i.test(message)) clearHandSkeleton();
  }

  function setCameraActive(value) {
    cameraActive = Boolean(value);
    cameraCard.hidden = !cameraActive;
    cameraToggle.setAttribute('aria-pressed', String(cameraActive));
    clearHandSkeleton();
    const title = cameraActive ? '关闭手势' : '开启手势';
    cameraToggle.setAttribute('aria-label', title);
    $('camera-toggle-label').textContent = title;
    if (!cameraActive) {
      setCameraStatus('idle');
      setGesture('none');
    }
  }

  function changeCamera(value) {
    setCameraActive(value);
    if (value) setCameraStatus('starting');
    emit('camera', Boolean(value));
  }

  function setGesture(label) {
    const value = typeof label === 'object' && label !== null ? label.label ?? label.name ?? label.type : label;
    $('gesture-label').textContent = (gestureLabels[value] ?? String(value || gestureLabels.none)).replace(/星环|光环/g, '平安果');
  }

  function setPhotos(input) {
    photos = Array.isArray(input) ? input.filter(photo => photo && photo.url && photo.id != null) : [];
    $('photo-count').textContent = String(photos.length).padStart(2, '0');
    photoViewer.setPhotoCount(photos.length);
    const hasSamples = photos.some(photo => photo.sample === true);
    $('sample-clear').hidden = !hasSamples;
    $('sample-load').hidden = photos.length > 0;
    $('sample-controls').hidden = photos.length > 0 && !hasSamples;

    const fragment = document.createDocumentFragment();
    if (!photos.length) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent = '为来信附上一张照片';
      fragment.append(empty);
    } else {
      for (const photo of photos) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'photo-thumb';
        button.dataset.photoId = String(photo.id);
        const name = photo.name || '冬日记忆';
        const isSample = photo.sample === true;
        button.setAttribute('aria-label', '查看照片 ' + name + (isSample ? '（示例）' : ''));
        const image = document.createElement('img');
        image.src = photo.url;
        image.alt = name;
        image.loading = 'lazy';
        image.decoding = 'async';
        button.append(image);
        if (isSample) {
          const badge = document.createElement('span');
          badge.className = 'sample-badge';
          badge.textContent = '示例';
          badge.setAttribute('aria-hidden','true');
          button.append(badge);
        }
        button.addEventListener('click', () => emit('photo', photo.id));
        fragment.append(button);
      }
    }
    photoList.replaceChildren(fragment);
    if (photos.length) $('gallery-details').open = true;
  }

  function openModal(dialog) {
    if (dialog.open) return;
    modalTrigger = document.activeElement;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function closeModal(dialog) {
    if (!dialog.open) return;
    if (typeof dialog.close === 'function') dialog.close();
    else {
      dialog.removeAttribute('open');
      modalTrigger?.focus?.();
    }
  }

  function showPhoto(input, options) {
    const photo = typeof input === 'object' ? input : photos.find(item => String(item.id) === String(input));
    if(settings.open)closeModal(settings);
    return photoViewer.show(photo, options);
  }

  modeButtons.forEach(button => button.addEventListener('click', () => selectMode(button.dataset.mode)));
  themeButtons.forEach(button => button.addEventListener('click', () => {
    setTheme(button.dataset.theme);
    emit('theme', button.dataset.theme);
  }));

  cameraToggle.addEventListener('click', () => changeCamera(!cameraActive));
  $('camera-close').addEventListener('click', () => changeCamera(false));
  $('photo-upload').addEventListener('click', () => photoInput.click());
  $('sample-clear').addEventListener('click', () => emit('clear-samples'));
  $('sample-load').addEventListener('click', () => emit('load-samples'));
  photoInput.addEventListener('change', () => {
    const files = Array.from(photoInput.files || []).filter(file => file.type.startsWith('image/'));
    if (files.length) emit('photos', files);
    photoInput.value = '';
  });

  $('quality').addEventListener('change', event => { aurora.setQuality(event.target.value); emit('quality', event.target.value); });
  $('renderer').addEventListener('change', event => {
    const value = event.target.value;
    if (['auto', 'webgl', 'canvas'].includes(value)) emit('renderer', value);
  });
  $('intensity').addEventListener('input', event => {
    const raw = Number(event.target.value);
    if (!Number.isFinite(raw)) return;
    const value = Math.min(1.6, Math.max(.7, raw));
    $('intensity-value').value = Math.round(value * 100) + '%';
    emit('intensity', value);
  });
  $('sensitivity').addEventListener('input', event => {
    const value = Number(event.target.value);
    $('sensitivity-value').value = Math.round(value * 100) + '%';
    emit('sensitivity', value);
  });

  $('settings-open').addEventListener('click', () => openModal(settings));
  $('settings-close').addEventListener('click', () => closeModal(settings));
  for (const dialog of [settings]) {
    dialog.addEventListener('close', () => {
      modalTrigger?.focus?.();
      modalTrigger = null;
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
        closeModal(dialog);
      }
    });
  }
  const fullscreen = $('fullscreen');
  if (!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen) fullscreen.hidden = true;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        await (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement);
      }
    } catch {
      fullscreen.setAttribute('title', '当前浏览器不支持全屏');
    }
  });
  const updateFullscreen = () => {
    const label = document.fullscreenElement || document.webkitFullscreenElement ? '退出全屏' : '全屏';
    fullscreen.setAttribute('aria-label', label);
    fullscreen.title = label;
  };
  document.addEventListener('fullscreenchange', updateFullscreen);
  document.addEventListener('webkitfullscreenchange', updateFullscreen);

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || settings.open || photoModal.open) return;
    if (event.target?.matches?.('input,textarea,select,button,[contenteditable=true]')) return;
    const keys = ['tree', 'galaxy', 'heart', 'ring'];
    const number = Number(event.key);
    if (Number.isInteger(number) && number >= 1 && number <= 4) {
      event.preventDefault();
      selectMode(keys[number - 1]);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (event.target === scene || event.target === document.body) {
        event.preventDefault();
        emit('rotate', event.key === 'ArrowLeft' ? -.22 : .22);
      }
    }
  });

  setMode('tree');
  setTheme('gold');
  setCameraActive(false);
  return {setMode, setTheme, setCameraStatus, setCameraActive, setPhotos, showPhoto, setGesture, setRenderer, setHandSkeleton, isPhotoOpen:photoViewer.isPhotoOpen, closePhoto:photoViewer.closePhoto, setPhotoAnchorResolver:photoViewer.setPhotoAnchorResolver};
}
