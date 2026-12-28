const a=require('../../server/auth.cjs'),g=require('../../server/github.cjs'),{validateImage}=require('../../server/validate-image.cjs');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return a.send(res,405,{error:'Method not allowed'});
 const session=a.guard(req,true);if(!session)return a.send(res,403,{error:'Please log in again'});
 try{const result=await g.publish(a.body(req),validateImage,session);return a.send(res,200,{...result,status:'saved'})}
 catch(e){return a.send(res,e.status===409?409:400,{error:e.message?.startsWith('Content changed')?e.message:e.status===409?'Content conflict. Reload and review.':'Publish failed. Check the files and configuration before retrying.'})}
};
