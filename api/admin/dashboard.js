const a=require('../../server/auth.cjs');
module.exports=(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.status(405).end();return}
 if(!a.session(req)){res.writeHead(302,{Location:'/admin/login'});res.end();return}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.status(200).end(require('../../server/pages.cjs').dashboard);
};
