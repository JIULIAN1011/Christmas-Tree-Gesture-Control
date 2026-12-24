// Local rendering of a historical public-domain score. Never autoplays
// before a deliberate user gesture, and keeps the same track across scenes.
export function setupMusic(doc=globalThis.document){
 const audio=doc.getElementById('winter-music');
 if(!audio)return;
 const intro=doc.getElementById('opening-music'),toggle=doc.getElementById('music-toggle');
 const volume=doc.getElementById('music-volume'),output=doc.getElementById('music-volume-value');
 let enabled=true,started=false;
 audio.loop=true;audio.volume=.45;
 function reflect(){
  for(const button of [intro,toggle]){
   if(!button)continue;
   button.setAttribute('aria-pressed',String(enabled));
   button.setAttribute('aria-label',enabled?'关闭背景音乐':'开启背景音乐');
   button.setAttribute('title',enabled?'关闭背景音乐':'开启背景音乐');
  }
  if(intro)intro.textContent=enabled?'♫ 音乐开启':'♪ 音乐关闭';
 }
 function play(){
  if(!enabled||!audio.paused)return;
  audio.muted=false;
  try{Promise.resolve(audio.play()).catch(()=>{enabled=false;audio.muted=true;reflect()})}
  catch{enabled=false;audio.muted=true;reflect()}
 }
 function begin(){if(started)return;started=true;play();}
 function flip(){
  enabled=!enabled;audio.muted=!enabled;reflect();
  if(!enabled){if(!audio.paused)audio.pause();}else if(started)play();
 }
 intro?.addEventListener('click',flip);
 toggle?.addEventListener('click',flip);
 volume?.addEventListener('input',()=>{
  const value=Math.max(0,Math.min(1,Number(volume.value)));
  if(!Number.isFinite(value))return;
  audio.volume=value;if(output)output.textContent=Math.round(value*100)+'%';
 });
 doc.addEventListener('click',e=>{
  const id=e.target.closest?.('#opening-enter,#opening-skip,#opening-envelope')?.id;
  if(['opening-enter','opening-skip','opening-envelope'].includes(id))begin();
 },true);
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!started&&doc.getElementById('letter-opening')?.hidden===false)begin()},true);
 reflect();
 return {begin};
}
