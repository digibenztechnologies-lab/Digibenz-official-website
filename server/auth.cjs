const crypto=require('node:crypto');
const env=process.env;
const ttl=60*60;
function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function configured(){return !!(env.ADMIN_USERNAME&&/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(env.ADMIN_PASSWORD_HASH||'')&&Buffer.byteLength(env.ADMIN_SESSION_SECRET||'')>=32&&env.ADMIN_RATE_LIMIT_CONFIGURED==='true')}
function verifyPassword(p,hash){try{const [scheme,salt,digest]=hash.split('$');if(scheme!=='scrypt'||!/^([a-f0-9]{32})$/.test(salt)||!/^([a-f0-9]{128})$/.test(digest))return false;return equal(crypto.scryptSync(p,salt,64).toString('hex'),digest)}catch{return false}}
function sign(s){return crypto.createHmac('sha256',env.ADMIN_SESSION_SECRET).update(s).digest('base64url')}
function cookie(name,value,maxAge){return name+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(env.VERCEL||env.NODE_ENV==='production'?'; Secure':'')}
function issue(){let payload=Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+ttl,nonce:crypto.randomBytes(24).toString('base64url')})).toString('base64url');return cookie('db_admin',payload+'.'+sign(payload),ttl)}
function session(req){try{if(!configured())return null;let raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('db_admin='))?.slice(9);let [p,s,...extra]=(raw||'').split('.');if(extra.length||!p||!s||!equal(sign(p),s))return null;let v=JSON.parse(Buffer.from(p,'base64url'));return v.exp>Math.floor(Date.now()/1000)&&v.nonce?v:null}catch{return null}}
function csrf(s){return crypto.createHmac('sha256',env.ADMIN_SESSION_SECRET).update('csrf:'+s.nonce).digest('base64url')}
function originOK(req){try{const o=new URL(req.headers.origin);const allowed=env.ADMIN_ORIGIN;if(allowed)return o.origin===new URL(allowed).origin;return !env.VERCEL&&o.origin==='http://localhost:3000'}catch{return false}}
function guard(req,write=false){const s=session(req);if(!s)return null;if(write&&(!originOK(req)||!equal(req.headers['x-admin-csrf']||'',csrf(s))))return null;return s}
function send(res,status,obj){res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.status(status).json(obj)}
function body(req){if(typeof req.body==='string'){try{return JSON.parse(req.body)}catch{throw Error('Invalid request')}}return req.body||{}}
module.exports={configured,verifyPassword,equal,issue,session,csrf,guard,originOK,send,body,clear:()=>cookie('db_admin','',0)};
