'use strict';
const $ = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('nav button')];
const video = document.querySelector('video');
let track, lock, choice = 0, generation = 0, busy = false, timer;
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const torch = (camera,on) => camera.applyConstraints({advanced:[{torch:on}]});
function pulseMs(value){
  return choice===2 ? ({90:55,150:80,250:120})[value] : Number(value);
}
function update(){
  for(const option of $('pulse').options)option.textContent=pulseMs(option.value)+' ms';
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===choice)));
  $('go').textContent = track && !$('go').disabled ? (choice ? 'Start '+nameOfMode() : 'Open flitsknop') : 'Camera activeren';
  $('stop').hidden = !track || $('go').disabled;
  $('state').textContent = track && !$('go').disabled ? '● KLAAR' : '● UIT';
  $('scene').textContent = $('duration').value+' s met vaste timing';
}
function nameOfMode(){return buttons[choice].childNodes[1].textContent}
buttons.forEach((button,i)=>button.onclick=()=>{choice=i;update()});
for(const id of ['pulse','pace','duration']){
  const field=$(id);
  try{const saved=localStorage.getItem(id);if([...field.options].some(o=>o.value===saved))field.value=saved}catch{}
  field.onchange=()=>{try{localStorage.setItem(id,field.value)}catch{}update()};
}
update();
function stop(message='Camera uit.'){
  generation++;
  clearTimeout(timer);
  if(track){
    const old=track;
    track=null;
    torch(old,false).catch(()=>{});
    old.stop();
  }
  video.srcObject=null;
  lock?.release().catch(()=>{});
  lock=null;
  busy=false;
  $('panel').hidden=false;
  $('stage').hidden=true;
  $('go').disabled=false;
  $('msg').textContent=message;
  update();
}
async function activate(){
  const session=++generation;
  $('go').disabled=true;
  $('msg').textContent='Wachten op de achtercamera…';
  try{
    if(!navigator.mediaDevices?.getUserMedia)return stop('Open de HTTPS-link rechtstreeks in Safari of Chrome op je telefoon.');
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:640}},audio:false});
    if(session!==generation || document.hidden){stream.getTracks().forEach(t=>t.stop());return}
    track=stream.getVideoTracks()[0];
    const camera=track;
    camera.onended=()=>{if(camera===track)stop('Camera onderbroken. Activeer opnieuw.')};
    video.srcObject=stream;
    await video.play();
    if(session!==generation)return;
    const cap=camera.getCapabilities?.().torch;
    if(!(cap===true || cap?.includes?.(true)))return stop('Geen bruikbaar flitslicht gevonden. Probeer Safari op iPhone of Chrome op Android met een achtercamera.');
    await torch(camera,false);
    if(session!==generation)return;
    $('msg').textContent='Camera klaar. Kies je stand en open het donkere podiumscherm.';
    $('go').disabled=false;
    update();
    try{
      const wake=await navigator.wakeLock.request('screen');
      if(session!==generation)await wake.release();
      else lock=wake;
    }catch{if(session===generation)$('msg').textContent+=' Houd het scherm zelf wakker.'}
  }catch(e){
    if(session===generation)stop(e.name==='NotAllowedError'?'Cameratoegang geweigerd. Geef deze website toegang in je browserinstellingen.':'Camera niet beschikbaar. Sluit andere camera-apps en probeer opnieuw.');
  }
}
async function flash(session){
  if(busy || session!==generation || !track)return;
  busy=true;
  const camera=track;
  const guard=setTimeout(()=>{if(session===generation)stop('Camera reageert te traag. Effect gestopt.')},1600);
  try{
    await torch(camera,true);
    if(session!==generation)return;
    await wait(pulseMs($('pulse').value));
    if(session!==generation)return;
    await torch(camera,false);
    await wait(choice===2 ? 85 : 390);
  }catch{if(session===generation)stop('Flitslicht onderbroken. Activeer de camera opnieuw.')}
  finally{clearTimeout(guard);if(session===generation)busy=false}
}
async function run(session){
  const pattern=[900,1900,800,850,2650,1200,1700];
  const speed=+$('pace').value;
  // [number of flashes, onset spacing, pause after last onset] in ms
  const bursts=[[2,235,1950],[3,315,1120],[1,0,1100],[3,190,1550]];
  let index=0, remaining=0;
  if(choice===3)timer=setTimeout(()=>stop('Scène afgelopen. Camera uit.'),1000*$('duration').value);
  else await wait(100+Math.random()*800);
  while(session===generation){
    const start=performance.now();
    await flash(session);
    if(session!==generation)return;
    let interval;
    if(choice===1)interval=1500+Math.random()*3000;
    if(choice===2){
      const [count,spacing,pause]=bursts[index];
      if(!remaining)remaining=count;
      const jitter=0.9+Math.random()*0.2;
      if(--remaining){
        interval=spacing*jitter*speed;
      }else{
        interval=Math.max(1050,pause*jitter*speed);
        index=(index+1)%bursts.length;
      }
    }
    if(choice===3)interval=pattern[index++%pattern.length];
    await wait(Math.max(0,(choice===2 ? interval : interval*speed)-(performance.now()-start)));
  }
}
$('go').onclick=()=>{
  if(!track)return activate();
  $('panel').hidden=true;
  $('stage').hidden=false;
  $('mode').textContent=nameOfMode().toUpperCase();
  $('trigger').textContent=choice?'Stop':'Flits';
  $('end').hidden=!!choice;
  if(choice)run(generation);
};
$('trigger').onclick=()=>choice?stop():flash(generation);
$('end').onclick=$('stop').onclick=()=>stop();
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
window.addEventListener('pagehide',()=>stop());
document.addEventListener('keydown',e=>{if(e.key==='Escape')stop()});
