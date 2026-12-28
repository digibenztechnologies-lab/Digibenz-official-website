const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const g=require('../server/github.cjs'),{validateImage}=require('../server/validate-image.cjs'),values=require('../content/editable.json');
test('atomic publishing, retries and concurrent edits with mocked GitHub',async()=>{
 Object.assign(process.env,{VERCEL_ENV:'preview',GITHUB_BRANCH:'feature/digibenz-admin-panel',ADMIN_PREVIEW_PUBLISH:'true',GITHUB_TOKEN:'test-only'});
 const original=global.fetch;let head='a'.repeat(40),created=0,requestId=crypto.randomUUID(),message='',tree;
 global.fetch=async(url,opt={})=>{
  const p=new URL(url).pathname.replace(/^\/repos\/[^/]+\/[^/]+/,'');let data;
  if(p.startsWith('/git/ref/heads/'))data={object:{sha:head}};
  else if(p==='/commits')data=created?[{sha:head,commit:{message}}]:[];
  else if(p.startsWith('/git/commits/')&&opt.method==='GET')data={tree:{sha:'b'.repeat(40)}};
  else if(p.startsWith('/git/trees/')&&opt.method==='GET')data={tree:[]};
  else if(p.startsWith('/contents/'))data={content:Buffer.from(JSON.stringify(values)).toString('base64')};
  else if(p==='/git/trees'&&opt.method==='POST'){tree=JSON.parse(opt.body);data={sha:'c'.repeat(40)}}
  else if(p==='/git/commits'&&opt.method==='POST'){message=JSON.parse(opt.body).message;created++;data={sha:'d'.repeat(40)}}
  else if(p.startsWith('/git/refs/heads/')&&opt.method==='PATCH'){assert.equal(JSON.parse(opt.body).force,false);head='d'.repeat(40);data={}}
  else throw Error('Unexpected request '+p);
  return {ok:true,json:async()=>data};
 };
 try{
  const input={base:head,requestId,changes:{'home.title':'A new heading'},images:{}};
  const result=await g.publish(input,validateImage);assert.equal(result.sha,head);assert.equal(tree.tree.length,1);assert.equal(tree.tree[0].path,'content/editable.json');
  assert.equal((await g.publish(input,validateImage)).recovered,true);assert.equal(created,1);
  await assert.rejects(g.publish({...input,requestId:crypto.randomUUID()},validateImage),/Content changed/);
 }finally{global.fetch=original;delete process.env.VERCEL_ENV}
});
