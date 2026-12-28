const catalog=require('./catalog.json');
const {esc}=require('./content.cjs');
const fs=require('node:fs');
function textValue(id,v){
 if(!Object.hasOwn(catalog.text,id)||typeof v!=='string'||!v.trim()||v.length>4000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v))throw Error('Invalid text');
 return v.trim();
}
function documentUrl(v){
 if(typeof v!=='string'||v.length>2000)throw Error('Invalid PDF link');
 if(/^\/assets\/admin-documents\/[a-f0-9]{24}\.pdf$/.test(v))return v;
 const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||! /\.pdf$/i.test(u.pathname))throw Error('Use an HTTPS PDF link');return u.href;
}
function apply(html,page,edits,links){
 const replacements=[];
 for(const [id,v] of Object.entries(edits)){
  const t=catalog.text[id];if(!t)throw Error('Unknown text');if(t.page===page)replacements.push({...t,replacement:esc(textValue(id,v))});
 }
 for(const [id,v] of Object.entries(links)){
  const d=catalog.documents[id];if(!d)throw Error('Unknown document');if(d.page===page)replacements.push({...d,replacement:'href="'+esc(documentUrl(v))+'"'});
 }
 let last=html.length;
 for(const r of replacements.sort((a,b)=>b.start-a.start)){
  if(r.end>last||html.slice(r.start,r.end)!==r.raw)throw Error('Source changed for '+page);
  html=html.slice(0,r.start)+r.replacement+html.slice(r.end);last=r.start;
 }
 return html;
}
module.exports={catalog,textValue,documentUrl,apply};
