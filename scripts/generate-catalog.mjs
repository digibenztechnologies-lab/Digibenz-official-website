import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {parse} from 'parse5';
const catalog={text:{},media:{},documents:{}};
const id=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,24);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const pages=[...fs.readdirSync('.').filter(x=>x.endsWith('.html')),...['services','industries','blog'].flatMap(d=>walk(d).filter(x=>x.endsWith('.html')))];
const excluded=new Set(['script','style','svg','noscript','code','pre','textarea','title']);
for(const page of pages){
 if(['404.html','500.html','coming-soon.html','thank-you.html'].includes(page))continue;
 const html=fs.readFileSync(page,'utf8'),doc=parse(html,{sourceCodeLocationInfo:true});
 function visit(n,body=false,blocked=false,tagParent=''){
  const tag=n.tagName||'';body=body||tag==='body';blocked=blocked||excluded.has(tag);
  if(n.nodeName==='#text'&&body&&!blocked&&n.sourceCodeLocation){
   const l=n.sourceCodeLocation,whole=html.slice(l.startOffset,l.endOffset),raw=whole.trim(),v=n.value.trim();
   if(v.length>=2&&/[A-Za-z]/.test(v)&&v.length<=4000&&raw&&!raw.includes('<')){
    const start=l.startOffset+whole.indexOf(raw),end=start+raw.length;
    catalog.text[id(page+':'+start+':'+raw)]={page,start,end,raw,value:v,tag:tagParent};
   }
  }
  if(tag==='a'&&n.sourceCodeLocation?.attrs?.href){
   const href=n.attrs?.find(x=>x.name==='href')?.value,loc=n.sourceCodeLocation.attrs.href;
   if(href&&/\.pdf(?:[?#]|$)/i.test(href)&&/^https:\/\//i.test(href)){
    catalog.documents[id(page+':'+loc.startOffset)]={page,url:href,start:loc.startOffset,end:loc.endOffset,raw:html.slice(loc.startOffset,loc.endOffset)};
   }
  }
  for(const c of n.childNodes||[])visit(c,body,blocked,tag);
 }
 visit(doc);
}
for(const file of [...walk('assets'),...fs.readdirSync('.').filter(x=>/\.(png|svg|ico)$/i.test(x))].filter(x=>/\.(jpeg|jpg|png|svg|mp4|ico)$/i.test(x))){
 catalog.media[id(file)]={path:file,type:path.extname(file).slice(1).toLowerCase(),size:fs.statSync(file).size};
}
fs.writeFileSync('server/catalog.json',JSON.stringify(catalog));
for(const f of ['content/page-edits.json','content/document-links.json'])if(!fs.existsSync(f))fs.writeFileSync(f,'{}\n');
console.log(Object.fromEntries(Object.entries(catalog).map(([k,v])=>[k,Object.keys(v).length])));
