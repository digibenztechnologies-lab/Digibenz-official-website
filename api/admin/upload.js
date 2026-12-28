const a=require('../../server/auth.cjs'),g=require('../../server/github.cjs'),m=require('../../server/media.cjs');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return a.send(res,405,{error:'Method not allowed'});
 const session=a.guard(req,true);if(!session)return a.send(res,403,{error:'Please log in again'});
 try{
  const c=g.config(true),v=a.body(req);const b=m.validateChunk(v);
  const blob=await g.api(c,'/git/blobs','POST',{content:b.toString('base64'),encoding:'base64'});
  const token=m.ticket({key:v.key,uploadId:v.uploadId,index:v.index,total:v.total,sha:blob.sha,exp:Date.now()+60*60*1000},session.nonce);
  return a.send(res,200,{ticket:token});
 }catch{return a.send(res,400,{error:'Upload failed. Check the file and publishing configuration.'})}
};
