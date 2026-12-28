const a=require('../../server/auth.cjs'),g=require('../../server/github.cjs'),{slots,fields}=require('../../server/content.cjs');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return a.send(res,405,{error:'Method not allowed'});
 if(!a.guard(req))return a.send(res,401,{error:'Please log in'});
 try{const c=g.config(),sha=await g.head(c),{map,values}=await g.read(c,sha);
 const images=Object.fromEntries(Object.entries(slots).filter(([,s])=>map[s.path]).map(([id,s])=>[id,{...s,preview:'https://raw.githubusercontent.com/'+c.owner+'/'+c.repo+'/'+sha+'/'+s.path}]));
 return a.send(res,200,{sha,values,fields,images,branch:c.branch,canPublish:g.canPublish()});
 }catch{return a.send(res,503,{error:'Could not load the configured content branch'})}
};
