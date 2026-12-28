const jpeg=require('jpeg-js');
// Read EXIF orientation without applying transformations.
function orientation(buf){
 let p=2;
 while(p+4<=buf.length&&buf[p]===255){
  const marker=buf[p+1];if(marker===0xda||marker===0xd9)break;
  const n=buf.readUInt16BE(p+2);if(n<2||p+2+n>buf.length)throw Error('Invalid JPEG');
  const start=p+4,end=p+2+n;
  if(marker===0xe1&&buf.subarray(start,start+6).equals(Buffer.from('Exif\0\0'))){
   const t=start+6;if(t+8>end)throw Error('Invalid EXIF');
   const le=buf.toString('ascii',t,t+2)==='II';
   if(!le&&buf.toString('ascii',t,t+2)!=='MM')throw Error('Invalid EXIF');
   const u16=i=>{if(i<t||i+2>end)throw Error('Invalid EXIF');return le?buf.readUInt16LE(i):buf.readUInt16BE(i)};
   const u32=i=>{if(i<t||i+4>end)throw Error('Invalid EXIF');return le?buf.readUInt32LE(i):buf.readUInt32BE(i)};
   if(u16(t+2)!==42)throw Error('Invalid EXIF');
   const dir=t+u32(t+4),count=u16(dir);
   for(let i=0;i<count;i++){const e=dir+2+12*i;if(e+12>end)throw Error('Invalid EXIF');if(u16(e)===0x112){if(u16(e+2)!==3||u32(e+4)!==1)throw Error('Invalid EXIF');return u16(e+8)}}
  }
  p=end;
 }
 return 1;
}
async function validateImage(buf,slot){
 if(buf.length>slot.maxBytes||buf.length<4||buf[0]!==255||buf[1]!==216||buf[2]!==255||buf.at(-2)!==255||buf.at(-1)!==217)throw Error('Upload a JPEG image within the size limit');
 try{
  if(orientation(buf)!==1)throw Error('Image orientation must be normal');
  const image=jpeg.decode(buf,{useTArray:true,formatAsRGBA:true,requiredWidth:slot.width,requiredHeight:slot.height,maxResolutionInMP:20,maxMemoryUsageInMB:256,strictMaxMemoryUsage:true,tolerantDecoding:false});
  if(image.width!==slot.width||image.height!==slot.height)throw Error('Image dimensions must match the current image');
 }catch(e){if(e.message.startsWith('Image '))throw e;throw Error('Image could not be decoded safely')}
}
module.exports={validateImage};
