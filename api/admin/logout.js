const a=require('../../server/auth.cjs');
module.exports=(req,res)=>{
 if(req.method!=='POST')return a.send(res,405,{error:'Method not allowed'});
 if(!a.guard(req,true))return a.send(res,403,{error:'Request rejected'});
 res.setHeader('Set-Cookie',a.clear());return a.send(res,200,{ok:true});
};
