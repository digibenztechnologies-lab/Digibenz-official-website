'use strict';
const $=s=>document.querySelector(s);
const notice=(s,error=false)=>{const n=$('#notice');n.textContent=s;n.className=error?'error':''};
async function request(path,options={}){
 const r=await fetch('/api/admin/'+path,{credentials:'same-origin',...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});
 const data=await r.json().catch(()=>({error:'Unexpected server response'}));
 if(!r.ok){const e=Error(data.error||'Request failed');e.status=r.status;throw e}return data;
}
if(document.body.dataset.page==='login'){
 $('#login-form').addEventListener('submit',async e=>{
  e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;notice('Signing in…');
  const f=new FormData(e.currentTarget);
  try{await request('login',{method:'POST',body:JSON.stringify({username:f.get('username'),password:f.get('password')})});location.replace('/admin')}
  catch(err){notice(err.message,true);b.disabled=false}
 });
}else{
 let data,csrf,changes={},images={},section='Overview',requestId=null,publishing=false;
 const count=()=>Object.keys(changes).length+Object.keys(images).length;
 function update(){const n=count();$('#pending').textContent=n?n+' pending change'+(n===1?'':'s'):'No changes';$('#publish').disabled=!n||publishing||!data?.canPublish;$('#discard').disabled=!n||publishing;requestId=null}
 function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
 function navigation(){
  const names=['Overview','Home Page','About Us','Website Design','Social Media','Branding','Packaging','Banner','Contact Details'];
  $('#nav').replaceChildren();
  for(const name of names){const b=el('button',name,name===section?'active':'');b.onclick=()=>{section=name;navigation();render()};$('#nav').append(b)}
 }
 function render(){
  const root=$('#section');root.replaceChildren();root.append(el('h2',section));
  if(section==='Overview'){root.append(el('p','Choose a section to edit its approved text or images. Changes stay in this browser until you publish.'));root.append(el('p','Content branch: '+data.branch,'muted'));return}
  const grid=el('div',undefined,'cards');root.append(grid);
  for(const [key,f] of Object.entries(data.fields)){
   if(f.section!==section)continue;
   const card=el('article',undefined,'card'),label=el('label',f.label),input=el('textarea');
   input.maxLength=key.endsWith('description')?600:key.endsWith('title')?120:100;input.value=changes[key]??data.values[key];label.append(input);card.append(label);
   input.oninput=()=>{if(input.value===data.values[key])delete changes[key];else changes[key]=input.value;update()};grid.append(card);
  }
  for(const [key,s] of Object.entries(data.images)){
   if(s.section!==section)continue;
   const card=el('article',undefined,'card');card.append(el('h3',s.label),el('p',s.width+' × '+s.height+' px · JPEG · max 1 MiB'));
   const previews=el('div',undefined,'previews'),current=el('img');current.src=s.preview;current.alt='Current '+s.label;previews.append(current);
   const next=el('img');next.alt='Replacement preview';next.hidden=!images[key];if(images[key])next.src='data:image/jpeg;base64,'+images[key];previews.append(next);card.append(previews);
   const label=el('label','Replace image'),file=el('input');file.type='file';file.accept='image/jpeg';label.append(file);card.append(label);
   const status=el('p',images[key]?'Replacement ready':'Choose an image with the same dimensions.');card.append(status);
   file.onchange=async()=>{
    const f=file.files[0];if(!f)return;
    try{
     if(f.type!=='image/jpeg'||f.size>s.maxBytes)throw Error('Choose a JPEG under 1 MiB.');
     const bitmap=await createImageBitmap(f);const ok=bitmap.width===s.width&&bitmap.height===s.height;bitmap.close();if(!ok)throw Error('Image dimensions must match.');
     const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f)});
     images[key]=url.split(',')[1];next.src=url;next.hidden=false;status.textContent='Replacement ready';update();
    }catch(err){status.textContent=err.message||'Image could not be read';file.value=''}
   };grid.append(card);
  }
 }
 async function init(){
  try{const s=await request('session');csrf=s.csrf;data=await request('content');navigation();render();if(!data.canPublish)notice('Publishing is disabled until the developer configures GitHub publishing.',true)}
  catch(err){if(err.status===401){location.replace('/admin/login');return}notice(err.message,true)}
 }
 $('#logout').onclick=async()=>{if(count()&&!confirm('Discard pending changes and log out?'))return;try{await request('logout',{method:'POST',headers:{'X-Admin-CSRF':csrf},body:'{}'});changes={};images={};location.replace('/admin/login')}catch(e){notice(e.message,true)}};
 $('#discard').onclick=()=>{changes={};images={};update();render();notice('Changes discarded.')};
 $('#publish').onclick=()=>$('#confirm').showModal();$('#cancel').onclick=()=>$('#confirm').close();
 $('#confirm-publish').onclick=async()=>{
  $('#confirm').close();if(publishing||!count())return;publishing=true;
  // Keep the same request ID if a response is lost.
  requestId=requestId||crypto.randomUUID();$('#publish').disabled=true;$('#discard').disabled=true;notice('Validating and saving to GitHub…');
  try{
   const r=await request('publish',{method:'POST',headers:{'X-Admin-CSRF':csrf},body:JSON.stringify({base:data.sha,requestId,changes,images})});
   changes={};images={};requestId=null;notice('Saved to GitHub. Checking deployment for '+r.sha.slice(0,7)+'…');
   const saved=r.sha;
   try{data=await request('content');navigation();render()}catch{notice('Saved to GitHub. Reload the dashboard to refresh the content.',true);return}
   for(let i=0;i<30;i++){
    const d=await request('deployment?sha='+saved);
    const labels={unavailable:'Deployment verification is not configured.',queued:'Deployment queued.',building:'Deployment in progress.',ready:'Preview deployment ready.',ready_unverified:'Build ready. Production domain verification is pending.',live:'Successfully published to the production domain.',failed:'Deployment failed.'};
    notice('Saved to GitHub. '+(labels[d.status]||d.status),d.status==='failed');
    if(!['queued','building'].includes(d.status))break;
    await new Promise(resolve=>setTimeout(resolve,5000));
   }
  }catch(e){notice(e.message+' If the connection failed, retry the same publish request to check for an existing commit.',true)}
  finally{publishing=false;$('#publish').disabled=!count()||!data?.canPublish;$('#discard').disabled=!count();$('#pending').textContent=count()?count()+' pending changes':'No changes'}
 };
 window.addEventListener('beforeunload',e=>{if(count()||publishing){e.preventDefault();e.returnValue=''}});
 init();
}
