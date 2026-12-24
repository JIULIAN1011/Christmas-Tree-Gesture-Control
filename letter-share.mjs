// Local, stateless personal letters: only the user's message travels in the
// URL fragment. The host does not receive fragments; private photos remain local.
export const MAX_LETTER_LENGTH=300;
export function limitLetter(value){return Array.from(String(value??'')).slice(0,MAX_LETTER_LENGTH).join('');}
export function makeLetterLink(href,value){
 const text=limitLetter(value);
 const bytes=new TextEncoder().encode(text);
 const encoded=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const url=new URL(href);url.hash='letter='+encoded;return url.href;
}
export function readLetterLink(href){
 try{
   const url=new URL(href),m=/^#letter=([A-Za-z0-9_-]{1,2000})$/.exec(url.hash);
   if(!m)return null;
   const b64=m[1].replace(/-/g,'+').replace(/_/g,'/'),bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
   return limitLetter(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch{return null;}
}
export function setupPersonalLetter({document:doc=globalThis.document,window:win=globalThis.window}={}){
 const input=doc?.getElementById('letter-content'),share=doc?.getElementById('letter-share'),counter=doc?.getElementById('letter-count'),status=doc?.getElementById('letter-share-status');
 if(!input||!share||!win)return;
 const preview=doc.querySelector('.opening-paper-message');
 const received=readLetterLink(win.location.href);
 if(received!==null){input.value=received;const compose=doc.getElementById('letter-compose');if(compose)compose.open=true;if(preview)preview.textContent=Array.from(received).slice(0,16).join('')+(Array.from(received).length>16?'…':'');}
 function update(){
   input.value=limitLetter(input.value);
   if(counter)counter.textContent=Array.from(input.value).length+'/'+MAX_LETTER_LENGTH;
   share.disabled=!input.value.trim();
 }
 input.addEventListener('input',update);update();
 share.addEventListener('click',async()=>{
   const link=makeLetterLink(win.location.href,input.value);
   try{
     await win.navigator.clipboard.writeText(link);
     if(status)status.textContent='来信链接已复制，可发送给想祝福的人。';
   }catch{
     if(status){
       status.textContent='请复制以下链接分享：';
       const manual=doc.createElement('input');manual.type='text';manual.readOnly=true;manual.value=link;manual.setAttribute('aria-label','来信分享链接');
       manual.style.cssText='width:100%;font-size:11px;margin-top:4px;';status.appendChild(manual);manual.focus();manual.select();
     }
   }
 });
 return {get received(){return received;}};
}
