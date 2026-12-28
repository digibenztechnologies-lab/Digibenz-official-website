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
 let data,csrf,changes={},images={},pageEdits={},documentLinks={},files={},staged={},section='Overview',requestId=null,publishing=false,libraryOffset=0,libraryQuery='';
 const count=()=>[changes,images,pageEdits,documentLinks,files].reduce((n,o)=>n+Object.keys(o).length,0);
 function update(){const n=count();$('#pending').textContent=n?n+' pending change'+(n===1?'':'s'):'No changes';$('#publish').disabled=!n||publishing||!data?.canPublish;$('#discard').disabled=!n||publishing;requestId=null}
 function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
 function navigation(){
  const names=['Overview','All Page Text','Media Library','PDF Documents','Home Page','About Us','Website Design','Social Media','Branding','Packaging','Banner','Contact Details'];
  $('#nav').replaceChildren();
  for(const name of names){const b=el('button',name,name===section?'active':'');b.onclick=()=>{section=name;libraryOffset=0;libraryQuery='';navigation();render()};$('#nav').append(b)}
 }
 function render(){
  const root=$('#section');root.replaceChildren();root.append(el('h2',section));
  if(section==='Overview'){root.append(el('p','Choose a section to edit its approved text or images. Changes stay in this browser until you publish.'));root.append(el('p','Content branch: '+data.branch,'muted'));return}
  if(['All Page Text','Media Library','PDF Documents'].includes(section)){renderLibrary(root);return}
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

 async function renderLibrary(root){
  const currentSection=section,kind=section==='All Page Text'?'text':section==='Media Library'?'media':'documents';
  const tools=el('div',undefined,'library-tools'),search=el('input'),go=el('button','Search'),prev=el('button','Previous','secondary'),next=el('button','Next','secondary'),position=el('span');
  search.placeholder='Search page or file name';search.value=libraryQuery;tools.append(search,go,prev,next,position);root.append(tools);
  const grid=el('div',undefined,'cards');root.append(grid);
  async function load(){
   grid.replaceChildren(el('p','Loading…'));prev.disabled=next.disabled=true;
   try{
    const result=await request('catalog?kind='+kind+'&q='+encodeURIComponent(libraryQuery)+'&offset='+libraryOffset);
    if(section!==currentSection||!grid.isConnected)return;
    grid.replaceChildren();position.textContent=(result.total?libraryOffset+1:0)+'–'+Math.min(libraryOffset+40,result.total)+' of '+result.total;
    prev.disabled=libraryOffset===0;next.disabled=libraryOffset+40>=result.total;
    for(const item of result.items){
     const card=el('article',undefined,'card');grid.append(card);
     card.append(el('h3',item.path||item.page),el('p',item.path||item.tag||'PDF link','path'));
     if(kind==='text'){
      const input=el('textarea');const initial=item.value;input.value=pageEdits[item.id]??initial;input.maxLength=4000;card.append(input);
      input.oninput=()=>{if(input.value===initial)delete pageEdits[item.id];else pageEdits[item.id]=input.value;update()};
     }else if(kind==='documents'){
      const input=el('input');input.type='url';input.value=documentLinks[item.id]??item.value;card.append(input);
      input.oninput=()=>{if(input.value===item.value)delete documentLinks[item.id];else documentLinks[item.id]=input.value;delete files['document:'+item.id];delete staged['document:'+item.id];update()};
      addFile(card,'document:'+item.id,'.pdf',20,()=>{delete documentLinks[item.id]});
     }else{
      if(item.type==='mp4'){const v=el('video',undefined,'asset-preview');v.src=item.preview;v.controls=true;v.preload='metadata';card.append(v)}
      else{const img=el('img',undefined,'asset-preview');img.src=item.preview;img.alt=item.path;img.loading='lazy';card.append(img)}
      addFile(card,'media:'+item.id,'.'+item.type, item.type==='mp4'?32:8);
     }
    }
   }catch(e){grid.replaceChildren(el('p',e.message,'error'))}
  }
  function run(){libraryQuery=search.value.trim();libraryOffset=0;load()}
  go.onclick=run;search.onkeydown=e=>{if(e.key==='Enter')run()};prev.onclick=()=>{libraryOffset=Math.max(0,libraryOffset-40);load()};next.onclick=()=>{libraryOffset+=40;load()};load();
 }
 function addFile(card,key,accept,limit,onSelect=()=>{}){
  const label=el('label','Replace file'),input=el('input');input.type='file';input.accept=accept;label.append(input);card.append(label);
  const status=el('p',files[key]?'Ready: '+files[key].name:'Maximum '+limit+' MB','replace-status');card.append(status);
  input.onchange=()=>{const f=input.files[0];if(!f)return;
   if(!f.name.toLowerCase().endsWith(accept)||f.size>limit*1024*1024||!f.size){status.textContent='Choose a valid '+accept+' file within the size limit.';input.value='';return}
   files[key]=f;delete staged[key];onSelect();status.textContent='Ready: '+f.name;update();
  };
  const clear=el('button','Remove replacement','secondary');clear.type='button';clear.onclick=()=>{delete files[key];delete staged[key];input.value='';status.textContent='Replacement removed';update()};card.append(clear);
 }
 async function stageFiles(){
  for(const [key,file] of Object.entries(files)){
   if(staged[key])continue;
   const chunkSize=1024*1024,total=Math.ceil(file.size/chunkSize),uploadId=crypto.randomUUID(),tickets=[];
   for(let index=0;index<total;index++){
    notice('Uploading '+file.name+' ('+(index+1)+'/'+total+')…');
    const bytes=new Uint8Array(await file.slice(index*chunkSize,(index+1)*chunkSize).arrayBuffer());
    let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const r=await request('upload',{method:'POST',headers:{'X-Admin-CSRF':csrf},body:JSON.stringify({key,uploadId,index,total,chunk:btoa(binary)})});tickets.push(r.ticket);
   }
   staged[key]=tickets;
  }
 }

 let tracking=false;
 async function trackDeployment(sha){
  if(tracking)return;tracking=true;
  try{
   for(let i=0;i<60;i++){
    const d=await request('deployment?sha='+sha);
    const labels={unavailable:'Deployment tracking needs Vercel configuration.',queued:'Deployment queued.',building:'Deployment in progress.',ready:'Preview deployment ready.',ready_unverified:'Build ready. Production domain verification is pending.',live:'Published and verified on digibenz.com.',failed:'Deployment failed.'};
    notice('GitHub commit '+sha.slice(0,7)+' — '+(labels[d.status]||d.status),d.status==='failed');
    if(d.url&&/^https:\/\/[a-z0-9.-]+\.vercel\.app$/i.test(d.url)){
     const link=el('a',' View deployment ↗');link.href=d.url;link.target='_blank';link.rel='noopener';$('#notice').append(link);
    }
    if(!['queued','building'].includes(d.status)){sessionStorage.removeItem('db_pending_deployment');return}
    await new Promise(resolve=>setTimeout(resolve,5000));
   }
   notice('Deployment is still pending. Reload this page to check again.');
  }catch(e){notice('Saved to GitHub. Deployment status could not be checked yet. Reload to retry.',true)}
  finally{tracking=false}
 }
 async function init(){
  try{const s=await request('session');csrf=s.csrf;data=await request('content');navigation();render();if(!data.canPublish)notice('Publishing is disabled until the developer configures GitHub publishing.',true);else {const sha=sessionStorage.getItem('db_pending_deployment');if(sha&&/^[a-f0-9]{40}$/.test(sha))trackDeployment(sha)}}
  catch(err){if(err.status===401){location.replace('/admin/login');return}notice(err.message,true)}
 }
 $('#logout').onclick=async()=>{if(count()&&!confirm('Discard pending changes and log out?'))return;try{await request('logout',{method:'POST',headers:{'X-Admin-CSRF':csrf},body:'{}'});changes={};images={};pageEdits={};documentLinks={};files={};staged={};location.replace('/admin/login')}catch(e){notice(e.message,true)}};
 $('#discard').onclick=()=>{changes={};images={};pageEdits={};documentLinks={};files={};staged={};update();render();notice('Changes discarded.')};
 $('#publish').onclick=()=>$('#confirm').showModal();$('#cancel').onclick=()=>$('#confirm').close();
 $('#confirm-publish').onclick=async()=>{
  $('#confirm').close();if(publishing||!count())return;publishing=true;
  // Keep the same request ID if a response is lost.
  requestId=requestId||crypto.randomUUID();$('#publish').disabled=true;$('#discard').disabled=true;notice('Validating and saving to GitHub…');
  try{
   await stageFiles();notice('Validating and saving to GitHub…');
   const r=await request('publish',{method:'POST',headers:{'X-Admin-CSRF':csrf},body:JSON.stringify({base:data.sha,requestId,changes,images,pageEdits,documentLinks,uploads:staged})});
   changes={};images={};pageEdits={};documentLinks={};files={};staged={};requestId=null;notice('Saved to GitHub. Checking deployment for '+r.sha.slice(0,7)+'…');
   const saved=r.sha;
   try{data=await request('content');navigation();render()}catch{notice('Saved to GitHub. Reload the dashboard to refresh the content.',true);return}
   sessionStorage.setItem('db_pending_deployment',saved);
   await trackDeployment(saved);
  }catch(e){notice(e.message+' If the connection failed, retry the same publish request to check for an existing commit.',true)}
  finally{publishing=false;$('#publish').disabled=!count()||!data?.canPublish;$('#discard').disabled=!count();$('#pending').textContent=count()?count()+' pending changes':'No changes'}
 };
 window.addEventListener('beforeunload',e=>{if(count()||publishing){e.preventDefault();e.returnValue=''}});
 init();
}
