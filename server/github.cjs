const crypto=require('node:crypto');
const {slots,fields}=require('./content.cjs');
const env=process.env;
function config(write=false){
 const owner=env.GITHUB_OWNER||'digibenztechnologies-lab',repo=env.GITHUB_REPO||'Digibenz-official-website',branch=env.GITHUB_BRANCH;
 if(!branch||!/^[\w.-]+$/.test(owner)||!/^[\w.-]+$/.test(repo)||!/^[-\w./]+$/.test(branch)||branch.includes('..'))throw Error('Content configuration is missing');
 if(env.VERCEL_ENV==='production'&&branch!=='main')throw Error('Production content branch is invalid');
 if(write){
  if(!env.GITHUB_TOKEN)throw Error('Publishing configuration is missing');
  if(env.VERCEL_ENV==='preview'&&(branch!=='feature/digibenz-admin-panel'||env.ADMIN_PREVIEW_PUBLISH!=='true'))throw Error('Preview publishing is disabled');
  if(env.VERCEL_ENV==='production'&&env.ADMIN_PRODUCTION_PUBLISH!=='true')throw Error('Production publishing is disabled');
 }
 return {owner,repo,branch,base:'https://api.github.com/repos/'+owner+'/'+repo};
}
function canPublish(){try{config(true);return true}catch{return false}}
async function api(c,p,method='GET',data){
 const r=await fetch(c.base+p,{method,headers:{...(env.GITHUB_TOKEN?{Authorization:'Bearer '+env.GITHUB_TOKEN}:{}),Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json','User-Agent':'Digibenz-Admin'},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(method==='POST'&&p==='/git/blobs'?90000:20000)});
 if(!r.ok){const e=Error(r.status===409||r.status===422?'Content conflict or repository request rejected':'GitHub request failed');e.status=r.status;throw e}
 return r.json();
}
async function head(c){return (await api(c,'/git/ref/heads/'+c.branch.split('/').map(encodeURIComponent).join('/'))).object.sha}
async function read(c,sha){
 const commit=await api(c,'/git/commits/'+sha);
 const tree=await api(c,'/git/trees/'+commit.tree.sha+'?recursive=1');
 if(tree.truncated)throw Error('Repository tree is incomplete');
 const map=Object.fromEntries(tree.tree.filter(x=>x.type==='blob').map(x=>[x.path,x.sha]));
 const f=await api(c,'/contents/content/editable.json?ref='+sha);
 const values=JSON.parse(Buffer.from(f.content,'base64').toString('utf8'));
 return {map,values};
}
async function publish(input,validateImage,session){
 const c=config(true),{base,requestId,changes,images}=input;
 if(!/^[a-f0-9-]{36}$/.test(requestId||'')||!/^[a-f0-9]{40}$/.test(base||'')||!changes||typeof changes!=='object'||Array.isArray(changes)||!images||typeof images!=='object'||Array.isArray(images))throw Error('Invalid publish request');
 const {validateField}=require('./content.cjs');
 const entries=Object.entries(changes),pics=Object.entries(images);
 const {catalog,textValue,documentUrl}=require('./catalog.cjs');
 const pageEdits=input.pageEdits||{},documentLinks=input.documentLinks||{},uploads=input.uploads||{};
 for(const obj of [pageEdits,documentLinks,uploads])if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('Invalid changes');
 const textChanges=Object.fromEntries(Object.entries(pageEdits).map(([k,v])=>[k,textValue(k,v)]));
 const linkChanges=Object.fromEntries(Object.entries(documentLinks).map(([k,v])=>{if(!Object.hasOwn(catalog.documents,k))throw Error('Unknown document');return [k,documentUrl(v)]}));
 const uploadEntries=Object.entries(uploads);
 if(uploadEntries.length>10||Object.keys(textChanges).length>200||Object.keys(linkChanges).length>20)throw Error('Too many changes');
 if(uploadEntries.length&&!session?.nonce)throw Error('Invalid session');
 if(!entries.length&&!pics.length&&!Object.keys(textChanges).length&&!Object.keys(linkChanges).length&&!uploadEntries.length)throw Error('No changes');
 if(entries.length>Object.keys(fields).length||pics.length>Object.keys(slots).length)throw Error('Too many changes');
 let total=0;const validated=[];
 for(const [id,raw] of pics){
  const slot=Object.hasOwn(slots,id)?slots[id]:null;if(!slot||typeof raw!=='string'||raw.length>Math.ceil(slot.maxBytes/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))throw Error('Invalid image');
  const buf=Buffer.from(raw,'base64');total+=buf.length;
  if(buf.toString('base64')!==raw||buf.length>slot.maxBytes||total>2097152)throw Error('Image size exceeds the limit');
  await validateImage(buf,slot);validated.push([slot,raw]);
 }
 const next={};for(const [k,v] of entries)next[k]=validateField(k,v);
 let current=await head(c);
 // A previous successful request can be recovered after a lost response.
 const recent=await api(c,'/commits?sha='+encodeURIComponent(c.branch)+'&per_page=30');
 const prior=recent.find(x=>x.commit.message.includes('Admin-Request: '+requestId));
 if(prior)return {sha:prior.sha,recovered:true};
 if(current!==base){const e=Error('Content changed since it was loaded. Reload and review your changes.');e.status=409;throw e}
 const {map,values}=await read(c,current);
 const tree=[];
 async function getContent(name){const f=await api(c,'/contents/content/'+name+'?ref='+current);return JSON.parse(Buffer.from(f.content,'base64').toString())}
 if(Object.keys(textChanges).length){const v=await getContent('page-edits.json');Object.assign(v,textChanges);tree.push({path:'content/page-edits.json',mode:'100644',type:'blob',content:JSON.stringify(v,null,2)+'\n'})}
 const links=Object.keys(linkChanges).length||uploadEntries.some(([k])=>k.startsWith('document:'))?await getContent('document-links.json'):null;
 if(links)Object.assign(links,linkChanges);
 for(const [key,tickets] of uploadEntries){
  const {assemble}=require('./media.cjs');const {slot,raw}=await assemble(key,tickets,session.nonce,c,api);
  if(key.startsWith('media:')&&!map[slot.path])throw Error('Asset missing');
  if(pics.some(([id])=>slots[id]?.path===slot.path))throw Error('Duplicate asset');
  const blob=await api(c,'/git/blobs','POST',{content:raw,encoding:'base64'});
  tree.push({path:slot.path,mode:'100644',type:'blob',sha:blob.sha});
  if(key.startsWith('document:'))links[key.split(':')[1]]='/'+slot.path;
 }
 if(links)tree.push({path:'content/document-links.json',mode:'100644',type:'blob',content:JSON.stringify(links,null,2)+'\n'});
 if(entries.length){Object.assign(values,next);tree.push({path:'content/editable.json',mode:'100644',type:'blob',content:JSON.stringify(values,null,2)+'\n'})}
 for(const [slot,raw] of validated){
  if(!map[slot.path])throw Error('Approved image is missing');
  const blob=await api(c,'/git/blobs','POST',{content:raw,encoding:'base64'});
  tree.push({path:slot.path,mode:'100644',type:'blob',sha:blob.sha});
 }
 const commit=await api(c,'/git/commits/'+current);
 const t=await api(c,'/git/trees','POST',{base_tree:commit.tree.sha,tree});
 const newCommit=await api(c,'/git/commits','POST',{message:'CMS: Update approved website content\n\nAdmin-Request: '+requestId,tree:t.sha,parents:[current]});
 try{await api(c,'/git/refs/heads/'+c.branch.split('/').map(encodeURIComponent).join('/'),'PATCH',{sha:newCommit.sha,force:false})}catch(e){if(e.status===422||e.status===409)e.status=409;throw e}
 return {sha:newCommit.sha};
}
module.exports={config,canPublish,api,head,read,publish};
