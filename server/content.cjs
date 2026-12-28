const fs = require('node:fs');
const path = require('node:path');
const fields = require('./text-fields.json');
const slots = require('./image-slots.json');
const defaults = Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]));
const esc = s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function validateField(key,value){
 if(!Object.hasOwn(fields,key)||typeof value!=='string') throw Error('Unknown text field');
 const v=value.trim();
 if(!v||v.length>(key.endsWith('description')?600:key.endsWith('title')?120:100)||/[<>\x00-\x1f]/.test(v)) throw Error('Enter valid plain text within the field limit');
 if(key==='contact.email'&&!/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(v))throw Error('Enter a valid email address');
 if(['contact.phone','contact.whatsapp'].includes(key)&&!/^\+?[\d ()-]{10,22}$/.test(v))throw Error('Enter a valid phone number');
 if(key==='contact.whatsapp'&&!/^\d{10,15}$/.test(v.replace(/\D/g,'')))throw Error('Enter a number with country code');
 return v;
}
function render(html,relative,values){
 const get=k=>validateField(k,values[k]??defaults[k]);
 if(relative==='index.html'){
  const title=get('home.title');
  const heading=title===defaults['home.title']?'Make your brand <em>impossible to ignore.</em>':esc(title);
  html=html.replace('Make your brand <em>impossible to ignore.</em>',heading);
  html=html.replace(esc(defaults['home.description']),esc(get('home.description')));
 }
 if(relative==='about-us.html'){
  for(const k of ['about.title','about.description'])html=html.replace(esc(defaults[k]),esc(get(k)));
 }
 const phone=get('contact.phone'),wa=get('contact.whatsapp'),email=get('contact.email');
 if(phone!==defaults['contact.phone']) html=html.replaceAll('tel:+919958873465','tel:+'+phone.replace(/\D/g,'')).replaceAll('+91 99588 73465',esc(phone));
 if(wa!==defaults['contact.whatsapp'])html=html.replaceAll('https://wa.me/919958873465','https://wa.me/'+wa.replace(/\D/g,''));
 if(email!==defaults['contact.email'])html=html.replaceAll('mailto:info@digibenz.com','mailto:'+esc(email)).replaceAll('>info@digibenz.com<','>'+esc(email)+'<');
 return html;
}
module.exports={fields,slots,defaults,validateField,render,esc};
