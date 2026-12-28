const a=require('../../server/auth.cjs');
module.exports=(req,res)=>{
 if(req.method!=='GET')return a.send(res,405,{error:'Method not allowed'});
 const s=a.session(req);if(!s)return a.send(res,401,{error:'Please log in'});
 return a.send(res,200,{csrf:a.csrf(s),expires:s.exp});
};
