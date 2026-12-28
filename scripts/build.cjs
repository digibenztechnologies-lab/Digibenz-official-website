const fs=require('node:fs'),path=require('node:path');
const {render,defaults,validateField,slots}=require('../server/content.cjs');
const values=require('../content/editable.json');
const {apply}=require('../server/catalog.cjs');
const edits=require('../content/page-edits.json'),links=require('../content/document-links.json');
for(const k of Object.keys(defaults))validateField(k,values[k]);
for(const s of Object.values(slots))if(!fs.existsSync(s.path))throw Error('Missing approved image '+s.path);
const out='dist';
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out);
function copy(src,dest){
 const st=fs.statSync(src);
 if(st.isDirectory()){fs.mkdirSync(dest,{recursive:true});for(const n of fs.readdirSync(src))if(!n.startsWith('.'))copy(path.join(src,n),path.join(dest,n));return}
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 if(src.endsWith('.html')&&!src.startsWith('admin/'))fs.writeFileSync(dest,render(apply(fs.readFileSync(src,'utf8'),src,edits,links),src,values));
 else fs.copyFileSync(src,dest);
}
for(const n of fs.readdirSync('.')){
 if(n.startsWith('.')||['dist','node_modules','api','server','content','scripts','tests','docs','supabase','admin','package.json','pnpm-lock.yaml','vercel.json'].includes(n))continue;
 if(fs.statSync(n).isDirectory()||/\.(html|css|js|png|ico|svg|webmanifest|xml|txt)$/.test(n))copy(n,path.join(out,n));
}
fs.mkdirSync(path.join(out,'admin'),{recursive:true});
for(const n of ['admin.css','admin.js'])copy('admin/'+n,path.join(out,'admin',n));
console.log('Static output built in dist');
