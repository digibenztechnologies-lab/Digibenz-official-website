const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {catalog,apply,textValue,documentUrl}=require('../server/catalog.cjs');
const m=require('../server/media.cjs');
test('catalog references match source and include media and PDF links',()=>{
 for(const t of Object.values(catalog.text)){const s=fs.readFileSync(t.page,'utf8');assert.equal(s.slice(t.start,t.end),t.raw)}
 assert.ok(Object.values(catalog.media).some(s=>s.type==='mp4'));
 assert.ok(Object.keys(catalog.documents).length>=2);
});
test('text and PDF edits are escaped and source checked',()=>{
 const [id,t]=Object.entries(catalog.text)[0];const html=fs.readFileSync(t.page,'utf8');
 assert.ok(apply(html,t.page,{[id]:'<b>hello</b>'},{}).includes('&lt;b&gt;hello&lt;/b&gt;'));
 assert.throws(()=>textValue('unknown','test'));assert.throws(()=>documentUrl('javascript:alert(1)'));
 assert.throws(()=>documentUrl('https://user:pass@example.com/test.pdf'));
});
test('upload tickets bind the session and reject unsafe files',async()=>{
 process.env.ADMIN_SESSION_SECRET='a'.repeat(40);
 const ticket=m.ticket({sha:'a'.repeat(40),exp:Date.now()+10000},'one');
 assert.equal(m.unticket(ticket,'one').sha,'a'.repeat(40));assert.throws(()=>m.unticket(ticket,'two'));
 await assert.rejects(m.validateMedia(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),'svg'));
 await assert.rejects(m.validateMedia(Buffer.from('not an mp4'),'mp4'));
});
