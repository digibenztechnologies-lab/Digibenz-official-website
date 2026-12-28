module.exports=(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','text/html; charset=utf-8');
 if(req.method!=='GET'){res.status(405).end();return}res.status(200).end(require('../../server/pages.cjs').login);
};
