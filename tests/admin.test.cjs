const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const a=require('../server/auth.cjs'),c=require('../server/content.cjs'),{validateImage}=require('../server/validate-image.cjs');
const jpeg=require('jpeg-js');
const login=require('../api/admin/login.js'),logout=require('../api/admin/logout.js'),session=require('../api/admin/session.js'),dashboard=require('../api/admin/dashboard.js'),publish=require('../api/admin/publish.js');
function response(){return {headers:{},code:200,setHeader(k,v){this.headers[k]=v;return this},status(n){this.code=n;return this},json(v){this.body=v;return this},end(v){this.body=v;return this},writeHead(n,h){this.code=n;Object.assign(this.headers,h);return this}}}
const salt='a'.repeat(32),password='a long test-only password';
Object.assign(process.env,{ADMIN_USERNAME:'test-admin',ADMIN_PASSWORD_HASH:'scrypt$'+salt+'$'+crypto.scryptSync(password,salt,64).toString('hex'),ADMIN_SESSION_SECRET:'s'.repeat(48),ADMIN_RATE_LIMIT_CONFIGURED:'true',ADMIN_ORIGIN:'http://localhost:3000'});
const origin='http://localhost:3000';
test('login, protected routes, CSRF and logout',async()=>{
 let r=response();await login({method:'POST',headers:{origin},body:{username:'test-admin',password:'wrong'}},r);assert.equal(r.code,401);
 r=response();await login({method:'POST',headers:{origin},body:{username:'test-admin',password}},r);assert.equal(r.code,200);
 const cookie=r.headers['Set-Cookie'].split(';')[0];assert.match(r.headers['Set-Cookie'],/HttpOnly/);assert.match(r.headers['Set-Cookie'],/SameSite=Strict/);
 const req={headers:{cookie,origin},method:'GET'};r=response();session(req,r);assert.equal(r.code,200);const csrf=r.body.csrf;
 assert.equal(a.guard(req,true),null);assert.ok(a.guard({...req,headers:{...req.headers,'x-admin-csrf':csrf}},true));
 r=response();await publish({method:'POST',headers:{}},r);assert.equal(r.code,403);
 r=response();dashboard({method:'GET',headers:{}},r);assert.equal(r.code,302);
 r=response();logout({method:'POST',headers:{cookie,origin,'x-admin-csrf':csrf}},r);assert.equal(r.code,200);assert.match(r.headers['Set-Cookie'],/Max-Age=0/);
 assert.equal(a.session({headers:{cookie:cookie+'x'}}),null);
});
test('expired sessions and missing rate limit fail closed',()=>{
 const p=Buffer.from(JSON.stringify({exp:1,nonce:'x'})).toString('base64url');
 const sig=crypto.createHmac('sha256',process.env.ADMIN_SESSION_SECRET).update(p).digest('base64url');
 assert.equal(a.session({headers:{cookie:'db_admin='+p+'.'+sig}}),null);
 process.env.ADMIN_RATE_LIMIT_CONFIGURED='false';assert.equal(a.configured(),false);process.env.ADMIN_RATE_LIMIT_CONFIGURED='true';
});
test('plain text, contact validation and unchanged initial public HTML',()=>{
 assert.throws(()=>c.validateField('home.title','<script>alert(1)</script>'));
 assert.throws(()=>c.validateField('../file','abc'));assert.throws(()=>c.validateField('contact.email','bad'));
 assert.throws(()=>c.validateField('contact.whatsapp','123'));assert.throws(()=>c.validateField('home.title','x'.repeat(121)));
 for(const p of ['index.html','about-us.html','contact-us.html']){const html=fs.readFileSync(p,'utf8');assert.equal(c.render(html,p,c.defaults),html)}
 const changed={...c.defaults,'home.title':'Growth & creativity'};assert.match(c.render(fs.readFileSync('index.html','utf8'),'index.html',changed),/Growth &amp; creativity/);
});
test('bounded JPEG decoding and invalid uploads',async()=>{
 const raw=Buffer.alloc(16*12*4,128);const image=jpeg.encode({data:raw,width:16,height:12},80).data;
 await validateImage(image,{width:16,height:12,maxBytes:100000});
 await assert.rejects(validateImage(image,{width:12,height:16,maxBytes:100000}));
 await assert.rejects(validateImage(image,{width:16,height:12,maxBytes:10}));
 await assert.rejects(validateImage(Buffer.from('<svg/>'),{width:16,height:12,maxBytes:100000}));
 await assert.rejects(validateImage(image.subarray(0,20),{width:16,height:12,maxBytes:100000}));
});
test('publish refuses arbitrary slots and disabled production',async()=>{
 const g=require('../server/github.cjs');Object.assign(process.env,{GITHUB_TOKEN:'test-only',GITHUB_BRANCH:'feature/digibenz-admin-panel',VERCEL_ENV:'preview',ADMIN_PREVIEW_PUBLISH:'true'});
 const base='a'.repeat(40),requestId=crypto.randomUUID();
 await assert.rejects(g.publish({base,requestId,changes:{},images:{'../../evil':'YWJj'}},validateImage));
 await assert.rejects(g.publish({base,requestId,changes:{'unknown':'x'},images:{}},validateImage));
 process.env.VERCEL_ENV='production';assert.throws(()=>g.config());delete process.env.VERCEL_ENV;
});
