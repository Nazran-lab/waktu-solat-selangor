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
 // Original visual summaries, never copies of the JAIS slide art or source words.
 const sha256=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
 function slidePreview(e){
   const p=e?.slides_visual;
   if(!slidesURL(e)||!p||p.schema!==1||p.review_status!=="verified_summary"||!sha256(p.source_sha256)||!Number.isInteger(p.page_count)||p.page_count<1||p.page_count>200||!Array.isArray(p.cards)||p.cards.length<1||p.cards.length>6)return null;
   const cards=[];
   for(const x of p.cards){
     if(!x||!validText(x.heading,80)||!validText(x.body,220)||!Array.isArray(x.source_pages)||x.source_pages.length<1||x.source_pages.length>4||x.source_pages.some((n,i)=>!Number.isInteger(n)||n<1||n>p.page_count||(i&&n<=x.source_pages[i-1])))return null;
     cards.push({heading:x.heading,body:x.body,source_pages:x.source_pages});
   }
   return {key:e.date+":"+p.source_sha256+":"+JSON.stringify(cards),cards};
 }
 const galleries=new WeakMap();
 function renderGallery(doc,edition,details){
   const $=id=>doc.getElementById(id),box=$("khutbahGallery"),heading=$("khutbahSlideHeading"),body=$("khutbahSlideBody"),count=$("khutbahSlideCount"),caption=$("khutbahSlideCaption"),textSummary=$("khutbahTextSummary"),prev=$("khutbahSlidePrev"),next=$("khutbahSlideNext");
   let state=galleries.get(doc);
   if(!state){
     state={key:null,cards:[],index:0};
     galleries.set(doc,state);
     const clear=()=>{heading.textContent="";body.textContent="";caption.textContent="";count.textContent=""};
     const show=()=>{
       if(!state.cards.length){clear();return}
       const x=state.cards[state.index];
       heading.textContent=x.heading;body.textContent=x.body;
       caption.textContent="Rujukan slaid rasmi: halaman "+x.source_pages.join(", ");
       count.textContent=(state.index+1)+" / "+state.cards.length;
       prev.disabled=state.index===0;next.disabled=state.index===state.cards.length-1;
     };
     const move=step=>{const n=state.index+step;if(details.open&&n>=0&&n<state.cards.length){state.index=n;show()}};
     state.clear=clear;state.show=show;
     prev.addEventListener("click",()=>move(-1));next.addEventListener("click",()=>move(1));
     box.addEventListener("keydown",event=>{if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();move(event.key==="ArrowLeft"?-1:1)}});
   }
   const gallery=slidePreview(edition);
   if(!gallery){state.key=null;state.cards=[];state.index=0;state.clear();box.hidden=true;textSummary.open=true;return}
   if(state.key===gallery.key){box.hidden=false;return}
   state.key=gallery.key;state.cards=gallery.cards;state.index=0;box.hidden=false;textSummary.open=false;state.show();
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
   renderGallery(doc,edition,details);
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
 if(typeof module==="object"&&module.exports)module.exports={fridayMYT,officialURL,slidesURL,slidePreview,currentEdition,render,refresh};
 else if(root.document?.getElementById("khutbahEdition")&&typeof root.fetch==="function"){
   let week="",state=0;
   const sync=async()=>{const now=new Date(),next=fridayMYT(now);if(next!==week){week=next;render(root.document,null,now)}const token=++state;try{const r=await root.fetch("khutbah.json",{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw Error();const data=await r.json();if(token===state)render(root.document,data,new Date())}catch{if(token===state)render(root.document,null,new Date())}};
   sync();root.setInterval(sync,5*60*1000);root.setInterval(()=>{if(fridayMYT(new Date())!==week)sync()},15000);root.document.addEventListener("visibilitychange",()=>{if(!root.document.hidden)sync()});
 }
})(typeof window==="object"?window:globalThis);
