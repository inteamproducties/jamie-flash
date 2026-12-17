'use strict';
const $ = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('nav button')];
const video = document.querySelector('video');
let track, lock, choice = 0, generation = 0, busy = false, timer;
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const torch = (camera,on) => camera.applyConstraints({advanced:[{torch:on}]});
function pulseMs(value){
  return choice===2 ? ({90:35,150:45,250:70})[value] : Number(value);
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
    if(choice!==2)await wait(390);
  }catch{if(session===generation)stop('Flitslicht onderbroken. Activeer de camera opnieuw.')}
  finally{clearTimeout(guard);if(session===generation)busy=false}
}
// Each phone draws fresh timings, independent of the clock and other devices.
async function paparazzi(session,speed){
  await wait(30+Math.random()*850);
  while(session===generation){
    const roll=Math.random();
    const count=roll<0.12 ? 1 : roll<0.5 ? 2 : 3;
    for(let i=0;i<count && session===generation;i++){
      await flash(session);
      if(session!==generation)return;
      // Measure darkness after the LED has switched off, even on slower cameras.
      if(i+1<count)await wait((55+Math.random()*50)*speed);
    }
    await wait(1050+Math.random()*1200*speed);
  }
}
async function run(session){
  const pattern=[900,1900,800,850,2650,1200,1700];
  const speed=+$('pace').value;
  if(choice===2)return paparazzi(session,speed);
  let index=0;
  if(choice===3)timer=setTimeout(()=>stop('Scène afgelopen. Camera uit.'),1000*$('duration').value);
  else await wait(100+Math.random()*800);
  while(session===generation){
    const start=performance.now();
    await flash(session);
    if(session!==generation)return;
    const interval=choice===1 ? 1500+Math.random()*3000 : pattern[index++%pattern.length];
    await wait(Math.max(0,interval*speed-(performance.now()-start)));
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
