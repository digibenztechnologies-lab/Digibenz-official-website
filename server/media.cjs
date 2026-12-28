const crypto=require('node:crypto');
const {DOMParser}=require('@xmldom/xmldom');
const {PDFDocument,PDFName,PDFDict,PDFArray}=require('pdf-lib');
const jpeg=require('jpeg-js'),{PNG}=require('pngjs');
const {catalog}=require('./catalog.cjs');
const CHUNK=1024*1024;
function slotFor(key){
 const [kind,id,...rest]=String(key).split(':');
 if(rest.length||!['media','document'].includes(kind)||! /^[a-f0-9]{24}$/.test(id||''))throw Error('Invalid asset');
 const s=kind==='media'?catalog.media[id]:catalog.documents[id];if(!s)throw Error('Unknown asset');
 const type=kind==='media'?s.type:'pdf';
 return {type,path:kind==='media'?s.path:'assets/admin-documents/'+id+'.pdf',max:type==='mp4'?32*CHUNK:type==='pdf'?20*CHUNK:8*CHUNK};
}
function ticket(payload,nonce){
 const p=Buffer.from(JSON.stringify(payload)).toString('base64url');
 return p+'.'+crypto.createHmac('sha256',process.env.ADMIN_SESSION_SECRET).update('upload:'+nonce+':'+p).digest('base64url');
}
function unticket(t,nonce){
 if(typeof t!=='string'||t.length>800)throw Error('Invalid upload ticket');
 const [p,s,...rest]=t.split('.');if(!p||!s||rest.length)throw Error('Invalid upload ticket');
 const expected=crypto.createHmac('sha256',process.env.ADMIN_SESSION_SECRET).update('upload:'+nonce+':'+p).digest();
 const got=Buffer.from(s,'base64url');if(got.length!==expected.length||!crypto.timingSafeEqual(got,expected))throw Error('Invalid upload ticket');
 const v=JSON.parse(Buffer.from(p,'base64url'));if(v.exp<Date.now()||!/^[a-f0-9]{40}$/.test(v.sha))throw Error('Expired upload');return v;
}
function validateChunk(input){
 const s=slotFor(input.key);
 if(!/^[a-f0-9-]{36}$/.test(input.uploadId||'')||!Number.isInteger(input.index)||!Number.isInteger(input.total)||input.index<0||input.index>=input.total||input.total>Math.ceil(s.max/CHUNK))throw Error('Invalid chunk');
 if(typeof input.chunk!=='string'||input.chunk.length>Math.ceil(CHUNK/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(input.chunk))throw Error('Invalid chunk');
 const b=Buffer.from(input.chunk,'base64');
 if(!b.length||b.length>CHUNK||b.toString('base64')!==input.chunk||(input.index<input.total-1&&b.length!==CHUNK))throw Error('Invalid chunk size');
 return b;
}
async function validateMedia(b,type){
 if(type==='jpeg'||type==='jpg'){
  const d=jpeg.decode(b,{useTArray:true,maxMemoryUsageInMB:128,maxResolutionInMP:20});if(!d.width||!d.height)throw Error('Invalid JPEG');
 }else if(type==='png'){
  if(b.length<24||b.readUInt32BE(16)*b.readUInt32BE(20)>20000000)throw Error('PNG too large');PNG.sync.read(b);
 }else if(type==='ico'){
  if(b.length<22||b.readUInt16LE(0)!==0||b.readUInt16LE(2)!==1)throw Error('Invalid ICO');
  const n=b.readUInt16LE(4);if(!n||n>20||6+n*16>b.length)throw Error('Invalid ICO');
  for(let i=0;i<n;i++){const size=b.readUInt32LE(6+i*16+8),offset=b.readUInt32LE(6+i*16+12);if(offset<6+n*16||offset+size>b.length||size<8)throw Error('Invalid ICO');const frame=b.subarray(offset,offset+size);if(frame.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))await validateMedia(frame,'png');else throw Error('Use PNG-based ICO frames')}
 }else if(type==='svg'){
  const str=b.toString('utf8');
  if(/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(str))throw Error('Unsafe SVG');
  const doc=new DOMParser({onError:()=>{throw Error('Invalid SVG')}}).parseFromString(str,'image/svg+xml');
  const attrs=new Set('xmlns xmlns:xlink xlink:href href id viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points fill fill-opacity fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-opacity opacity transform offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod clip-path clip-rule mask filter filterUnits stdDeviation dx dy in in2 result mode type values color-interpolation-filters font-family font-size font-weight text-anchor preserveAspectRatio patternUnits patternTransform'.split(' '));
  const tags=new Set('svg g defs path rect circle ellipse line polyline polygon text tspan linearGradient radialGradient stop clipPath mask pattern filter feGaussianBlur feOffset feBlend feColorMatrix feMerge feMergeNode'.split(' '));
  function walk(n){if(n.nodeType===1){
   if(!tags.has(n.localName)||n.namespaceURI!=='http://www.w3.org/2000/svg')throw Error('Unsafe SVG element');
   for(const a of Array.from(n.attributes)){const v=a.value;if(!attrs.has(a.name)||/^on/i.test(a.localName)||a.localName==='style'||(/href/i.test(a.localName)&&!/^#[\w.-]+$/.test(v))||/javascript:|data:|https?:|@import/i.test(v)&&a.name!=='xmlns'&&a.name!=='xmlns:xlink'||/url\s*\((?!#[\w.-]+\))/i.test(v))throw Error('Unsafe SVG attribute')}
  }for(const c of Array.from(n.childNodes||[]))walk(c)}
  if(doc.documentElement.localName!=='svg')throw Error('Invalid SVG');walk(doc.documentElement);
 }else if(type==='mp4'){
  let pos=0;const boxes=new Set();
  while(pos+8<=b.length){let size=b.readUInt32BE(pos),name=b.toString('ascii',pos+4,pos+8),header=8;
   if(size===1){if(pos+16>b.length)throw Error('Invalid MP4');size=Number(b.readBigUInt64BE(pos+8));header=16}
   if(size===0)size=b.length-pos;
   if(!Number.isSafeInteger(size)||size<header||pos+size>b.length)throw Error('Invalid MP4');
   boxes.add(name);pos+=size;
  }
  if(pos!==b.length||!['ftyp','moov','mdat'].every(x=>boxes.has(x)))throw Error('Use a complete MP4 file');
 }else if(type==='pdf'){
  if(!b.subarray(0,5).equals(Buffer.from('%PDF-')))throw Error('Invalid PDF');
  const doc=await PDFDocument.load(b,{ignoreEncryption:false,throwOnInvalidObject:true,updateMetadata:false});
  const bad=new Set(['JavaScript','JS','Launch','EmbeddedFile','OpenAction','AA','RichMedia','SubmitForm','ImportData','GoToR']);
  const seen=new Set();
  function check(o){if(!o||seen.has(o))return;seen.add(o);
   if(o instanceof PDFDict){for(const [k,v] of o.entries()){if(bad.has(k.decodeText())||(k===PDFName.of('S')&&bad.has(String(v).slice(1))))throw Error('Active PDF content is not allowed');check(v)}}
   else if(o instanceof PDFArray)for(const x of o.asArray())check(x);
  }
  for(const [,o] of doc.context.enumerateIndirectObjects())check(o);
 }else throw Error('Unsupported media');
}
async function assemble(key,tickets,nonce,c,api){
 const s=slotFor(key);if(!Array.isArray(tickets)||!tickets.length||tickets.length>Math.ceil(s.max/CHUNK))throw Error('Invalid upload');
 const parts=tickets.map(t=>unticket(t,nonce));const first=parts[0];
 if(parts.some((p,i)=>p.key!==key||p.index!==i||p.total!==parts.length||p.uploadId!==first.uploadId))throw Error('Invalid upload order');
 const buffers=[];let total=0;
 for(let i=0;i<parts.length;i+=4){const batch=await Promise.all(parts.slice(i,i+4).map(p=>api(c,'/git/blobs/'+p.sha)));for(const blob of batch){const b=Buffer.from(blob.content,'base64');total+=b.length;if(total>s.max||b.length>CHUNK)throw Error('Asset too large');buffers.push(b)}}
 const buf=Buffer.concat(buffers);await validateMedia(buf,s.type);return {slot:s,raw:buf.toString('base64')};
}
module.exports={CHUNK,slotFor,ticket,unticket,validateChunk,validateMedia,assemble};
