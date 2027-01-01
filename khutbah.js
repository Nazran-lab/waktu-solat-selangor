"use strict";
(function(root){
 const JAIS="https://e-khutbah.jais.gov.my/senarai-khutbah-jumaat/";
 const TZ="Asia/Kuala_Lumpur";
 function fridayMYT(now=new Date()){
   const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(v=>[v.type,v.value]));
   const d=new Date(p.year+"-"+p.month+"-"+p.day+"T00:00:00Z");
   d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+2)%7));
   return d.toISOString().slice(0,10);
 }
 function officialURL(value,issuer="JAIS"){
   try{const u=new URL(value);return u.protocol==="https:" && (issuer==="JAIS"?["e-khutbah.jais.gov.my","www.jais.gov.my","jais.gov.my"]:issuer==="JMNS"?["www.muftiselangor.gov.my"]:[]).includes(u.hostname) && !u.username&&!u.password&&!u.port && (u.pathname!=="/"||u.search) && u.pathname.replace(/\/+$/,"")!=="/senarai-khutbah-jumaat" ? u.href : null}catch{return null}
 }
 // Optional, independently verified slide PDF for the same official edition.
 function slidesURL(edition){
   if(edition?.issuer!=="JAIS"||edition.source_type!=="khutbah"||typeof edition.slides_url!=="string")return null;
   try{
     const u=new URL(edition.slides_url),text=new URL(edition.source_url);
     if(u.protocol!=="https:"||u.hostname!=="e-khutbah.jais.gov.my"||u.username||u.password||u.port||u.search||u.hash||text.hostname!==u.hostname)return null;
     const slide=u.pathname.match(/^\/wp-content\/uploads\/(\d{4}\/(?:0[1-9]|1[0-2]))\/S-([A-Z0-9][A-Z0-9-]{2,180})\.pdf$/i);
     if(!slide)return null;
     const [y,m,d]=edition.date.split("-");
     const textPath="/wp-content/uploads/"+slide[1]+"/"+d+"."+m+"."+y+"-RUMI-"+slide[2]+".pdf";
     return text.pathname.toLowerCase()===textPath.toLowerCase()?u.href:null;
   }catch{return null}
 }
 const validText=(v,max)=>typeof v==="string" && v.trim().length>0 && v.length<=max && !/[<>]/.test(v) && !/\p{Script=Arabic}/u.test(v);
 function currentEdition(data,now=new Date()){
   const e=data?.edition;
   if(data?.schema!==1 || !e || e.status!=="verified" || !((e.issuer==="JAIS"&&e.source_type==="khutbah")||(e.issuer==="JMNS"&&e.source_type==="intisari"&&e.fallback_reason==="JAIS_unavailable")) || typeof e.document_sha256!=="string" || !/^[a-f0-9]{64}$/.test(e.document_sha256) || typeof e.date!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || !officialURL(e.source_url,e.issuer) || !validText(e.title,140) || Object.hasOwn(e,"intro") || Object.hasOwn(e,"reflection") || !Array.isArray(e.points) || e.points.length<3 || e.points.length>4 || !e.points.every(p=>validText(p,180))) return null;
   if(typeof e.verified_at!=="string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?\+08:00$/.test(e.verified_at))return null;
   const friday=fridayMYT(now),nextFriday=new Date(friday+"T00:00:00Z");nextFriday.setUTCDate(nextFriday.getUTCDate()+7);
   const upcoming=e.date===nextFriday.toISOString().slice(0,10);
   if(e.date!==friday&&!upcoming)return null;
   const verified=new Date(e.verified_at),earliest=new Date(e.date+"T00:00:00+08:00");earliest.setUTCDate(earliest.getUTCDate()-6);
   if(!Number.isFinite(verified.getTime())||verified>now||verified<earliest)return null;
   const local=new Date(verified.getTime()+8*3600000).toISOString().slice(0,19),native=e.verified_at.slice(0,-6);if(local!==(native.length===16?native+":00":native))return null;
   return {...e,upcoming,source_url:officialURL(e.source_url,e.issuer),slides_url:slidesURL(e)};
 }
 function render(doc,data,now=new Date()){
   const $=id=>doc.getElementById(id),card=$("khutbahEdition"),link=$("khutbahSource"),details=$("khutbahDetails"),slides=$("khutbahSlides");
   const edition=currentEdition(data,now);
   slides.hidden=true;slides.removeAttribute("href");
   if(!edition){card.hidden=true;details.open=false;link.href=JAIS;link.textContent="Rujuk teks rasmi JAIS";$("khutbahTitle").textContent="Khutbah Jumaat";return null}
   $("khutbahTitle").textContent=edition.upcoming?"Khutbah Jumaat akan datang":"Khutbah Jumaat";
   $("khutbahCredit").textContent=edition.issuer==="JMNS"?"Ringkasan berdasarkan intisari rasmi Jabatan Mufti Negeri Selangor, bukan teks penuh khutbah JAIS.":"Ringkasan berdasarkan teks rasmi JAIS, bukan teks penuh khutbah.";
   link.textContent=edition.issuer==="JMNS"?"Intisari rasmi Mufti Selangor":"Rujuk teks rasmi JAIS";
   $("khutbahDate").textContent=new Intl.DateTimeFormat("ms-MY",{timeZone:TZ,weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(edition.date+"T12:00:00+08:00"));
   $("khutbahHeadline").textContent=edition.title;
   const list=$("khutbahPoints");list.replaceChildren();
   for(const point of edition.points){const li=doc.createElement("li");li.textContent=point;list.append(li)}
   if(edition.slides_url){slides.href=edition.slides_url;slides.hidden=false}
   link.href=edition.source_url;card.hidden=false;
   return edition.date;
 }
 async function refresh(doc,fetcher,now=new Date()){
   try{const r=await fetcher("khutbah.json",{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw Error("not available");return render(doc,await r.json(),now)}catch{return render(doc,null,now)}
 }
 if(typeof module==="object"&&module.exports)module.exports={fridayMYT,officialURL,slidesURL,currentEdition,render,refresh};
 else if(root.document?.getElementById("khutbahEdition")&&typeof root.fetch==="function"){
   let week="",state=0;
   const sync=async()=>{const now=new Date(),next=fridayMYT(now);if(next!==week){week=next;render(root.document,null,now)}const token=++state;try{const r=await root.fetch("khutbah.json",{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw Error();const data=await r.json();if(token===state)render(root.document,data,new Date())}catch{if(token===state)render(root.document,null,new Date())}};
   sync();root.setInterval(sync,5*60*1000);root.setInterval(()=>{if(fridayMYT(new Date())!==week)sync()},15000);root.document.addEventListener("visibilitychange",()=>{if(!root.document.hidden)sync()});
 }
})(typeof window==="object"?window:globalThis);
