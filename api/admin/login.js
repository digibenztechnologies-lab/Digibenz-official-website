const a=require('../../server/auth.cjs');
module.exports=(req,res)=>{
 if(req.method!=='POST')return a.send(res,405,{error:'Method not allowed'});
 if(!a.configured())return a.send(res,503,{error:'Admin setup is required'});
 if(!a.originOK(req))return a.send(res,403,{error:'Request rejected'});
 try{
 const b=a.body(req);
 if(typeof b.username!=='string'||typeof b.password!=='string'||b.username.length>100||b.password.length>256)return a.send(res,401,{error:'Invalid login'});
 const valid=a.verifyPassword(b.password,process.env.ADMIN_PASSWORD_HASH);
 if(!a.equal(b.username,process.env.ADMIN_USERNAME)||!valid)return a.send(res,401,{error:'Invalid login'});
 res.setHeader('Set-Cookie',a.issue());return a.send(res,200,{ok:true});
 }catch{return a.send(res,400,{error:'Invalid request'})}
};
