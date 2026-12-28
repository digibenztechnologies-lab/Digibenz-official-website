const a=require('../../server/auth.cjs'),g=require('../../server/github.cjs'),{catalog}=require('../../server/catalog.cjs');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return a.send(res,405,{error:'Method not allowed'});
 if(!a.guard(req))return a.send(res,401,{error:'Please log in'});
 const kind=req.query.kind;if(!['text','media','documents'].includes(kind))return a.send(res,400,{error:'Invalid section'});
 try{
  const c=g.config(),sha=await g.head(c),ref='?ref='+sha;
  async function read(name){const f=await g.api(c,'/contents/content/'+name+ref);return JSON.parse(Buffer.from(f.content,'base64').toString())}
  const edits=kind==='text'?await read('page-edits.json'):kind==='documents'?await read('document-links.json'):{};
  const q=String(req.query.q||'').toLowerCase().slice(0,150),offset=Math.max(0,Number.parseInt(req.query.offset)||0);
  const all=Object.entries(catalog[kind]).filter(([id,v])=>(id+' '+JSON.stringify(v)).toLowerCase().includes(q));
  const items=all.slice(offset,offset+40).map(([id,v])=>({id,page:v.page,path:v.path,type:v.type,size:v.size,tag:v.tag,value:edits[id]??v.value??v.url,preview:v.path?'https://raw.githubusercontent.com/'+c.owner+'/'+c.repo+'/'+sha+'/'+v.path.split('/').map(encodeURIComponent).join('/'):undefined}));
  return a.send(res,200,{items,total:all.length,sha});
 }catch{return a.send(res,503,{error:'Could not load the content library'})}
};
