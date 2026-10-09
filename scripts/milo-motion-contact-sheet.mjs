/** TEST ONLY deterministic review of deployed CSS and supplied WebP frames.
 * This is a Chromium/WAAPI review harness, not a Remotion render. */
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

export async function captureMiloContactSheets(page,output){
 const fps=60;
 const studies=[
  {kind:'gestures',frames:[0,3,6,10,15,18,21,39]},
  {kind:'contexts',frames:[0,12,30,60,90,120,150,179]}
 ];
 const receipts=[];
 for(const {kind,frames} of studies){
  await page.evaluate(async kind=>{
   const {releaseMilo}=await import(new URL('/motion.mjs',location.href).href);releaseMilo(document);
   const {miloScene}=await import(new URL('/milo-scenes.mjs',location.href).href);
   const {createMiloToast}=await import(new URL('/milo-notifications.mjs',location.href).href);
   document.body.innerHTML='<main id="temporal-review"><header><h1>Milo · '+kind+'</h1><p>TEST ONLY · deterministic browser study</p><p id="frame-label"></p></header><section></section></main>';
   const section=document.querySelector('#temporal-review section');
   if(kind==='contexts'){
    section.innerHTML=['route','food','stay','fuel','charging','rest'].map(key=>`<article><h2>${key}</h2>${miloScene(key,154)}<div>${miloScene(key,48)}${miloScene(key,40)}</div></article>`).join('');
    for(const img of section.querySelectorAll('img')){img.dataset.miloState='think';img.dataset.miloPlaying='true';}
   }else{
    section.innerHTML='<article><h2>Address confirmed · 250 ms</h2><img data-milo data-milo-state="confirm" data-milo-playing="true" src="/assets/mascot/idle.png" width="64" height="64"><p>Paris selected</p></article>';
    for(const [kind,message] of [['info','Search cancelled'],['warning','Please check access'],['error','Could not save']]){
     const box=document.createElement('article');box.className='toast';box.innerHTML='<h2>'+kind+'</h2>'+miloScene('route',48)+'<p class="message"></p>';section.append(box);(/** @type {HTMLElement} */ (box.querySelector('.milo-scene'))).dataset.miloContext='notice';
     const image=box.querySelector('img');const notice=createMiloToast({box,text:box.querySelector('.message'),image,setState:(img,state)=>{img.dataset.miloState=state;img.dataset.miloPlaying='true';},reset:()=>{}});
     notice.show(message,kind);notice.hide();box.hidden=false;
    }
   }
  },kind);
  await page.addStyleTag({content:`html,body{margin:0;padding:0;height:auto;min-height:0;overflow:visible;display:block;background:#f7f5ef}#temporal-review{width:360px;max-width:none;margin:0;padding:18px;box-sizing:border-box;color:#344132;font-family:system-ui}#temporal-review h1{font-size:20px;margin:0 0 8px}#temporal-review p{font-size:13px;margin:5px 0}#frame-label{font-variant-numeric:tabular-nums;min-height:36px}#temporal-review section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#temporal-review article{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;border:1px solid #d9d9cd;border-radius:12px;background:#fffdf8;padding:10px 2px}#temporal-review h2{font-size:12px;text-align:center;margin:0 0 10px}#temporal-review article>div{display:flex;align-items:end;gap:8px}#temporal-review .toast{color:#344132;position:static;transform:none;width:auto;max-width:none;margin:0;box-shadow:none;animation:none}#temporal-review .message{min-height:36px;text-align:center}#temporal-review img{object-fit:contain;transform-origin:50% 78%}`});
  await page.setViewportSize({width:360,height:1100});
  const samples=[];
  for(const frame of frames){
   const timeMs=frame*1000/fps;
   const decoded=await page.evaluate(async({timeMs,frame,fps,kind})=>{
    let sourceFrame=null;
    if(kind==='contexts'){
     const bytes=await(await fetch('/assets/mascot/think-256.webp')).arrayBuffer();
     const decoder=new globalThis['ImageDecoder']({data:bytes,type:'image/webp'});await decoder.tracks.ready;
     // Decode sequentially to select the actual source frame containing t.
     for(let index=0;index<decoder.tracks.selectedTrack.frameCount;index++){
      const {image}=await decoder.decode({frameIndex:index});
      if(timeMs*1000<image.timestamp+image.duration||index===decoder.tracks.selectedTrack.frameCount-1){
       const canvas=document.createElement('canvas');canvas.width=image.displayWidth;canvas.height=image.displayHeight;canvas.getContext('2d').drawImage(image,0,0);const src=canvas.toDataURL();
       for(const img of document.querySelectorAll('img'))img.src=src;
       sourceFrame={index,timestampMs:image.timestamp/1000,durationMs:image.duration/1000};image.close();break;
      }
      image.close();
     }
     decoder.close();
    }
    await Promise.all([...document.querySelectorAll('img')].map(img=>img.decode()));
    const animations=document.getAnimations();
    for(const animation of animations){animation.pause();animation.currentTime=timeMs;}
    document.querySelector('#frame-label').textContent=`frame ${frame} / ${fps} fps · t=${timeMs.toFixed(2)} ms`+(sourceFrame?` · WebP frame ${sourceFrame.index} @ ${sourceFrame.timestampMs} ms`:' · exact CSS time');
    return {sourceFrame,animations:animations.map(animation=>({name:(/** @type {CSSAnimation} */ (animation)).animationName,timeMs:Number(animation.currentTime),state:animation.playState})),overflow:document.documentElement.scrollWidth>innerWidth};
   },{timeMs,frame,fps,kind});
   assert.equal(decoded.overflow,false);assert.ok(decoded.animations.length>0);assert.ok(decoded.animations.every(animation=>animation.state==='paused'&&animation.timeMs===timeMs));
   const filename=`${kind}-f${String(frame).padStart(3,'0')}.png`;
   const bytes=await page.locator('#temporal-review').screenshot({path:path.join(output,filename)});
   samples.push({frame,fps,timeMs,...decoded,filename,sha256:createHash('sha256').update(bytes).digest('hex'),dataUrl:`data:image/png;base64,${bytes.toString('base64')}`});
  }
  // Tile already captured frames; no resampling, screenshot delay or animation can alter their poses.
  await page.evaluate(samples=>{
   document.body.innerHTML='<main id="contact-sheet"></main>';const sheet=document.querySelector('#contact-sheet');
   for(const sample of samples){const img=document.createElement('img');img.src=sample.dataUrl;img.width=360;img.alt=sample.filename;sheet.append(img);}
  },samples);
  await page.addStyleTag({content:'html,body{margin:0;padding:0;height:auto;min-height:0;overflow:visible;display:block;background:#dedfd5}#contact-sheet{margin:0;padding:0;max-width:none;overflow:visible;display:grid;grid-template-columns:repeat(4,360px);gap:4px;width:max-content}#contact-sheet>img{display:block;width:360px;height:auto}'});
  await page.setViewportSize({width:1452,height:1100});await page.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
  const bounds=await page.locator('#contact-sheet').boundingBox();await page.setViewportSize({width:Math.ceil(bounds.width),height:Math.ceil(bounds.height)});
  const filename=`${kind}-contact-sheet.png`;const bytes=await page.locator('#contact-sheet').screenshot({path:path.join(output,filename)});
  receipts.push({kind,filename,sha256:createHash('sha256').update(bytes).digest('hex'),samples:samples.map(({dataUrl,...sample})=>sample)});
 }
 await writeFile(path.join(output,'temporal-samples.json'),JSON.stringify({testOnly:true,engine:'Chromium CSS/WAAPI + WebCodecs ImageDecoder; Remotion principle transferred, no Remotion engine',fps,receipts},null,2));
 return receipts.map(({kind,filename,sha256})=>({kind,filename,sha256}));
}
