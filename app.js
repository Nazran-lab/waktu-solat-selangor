"use strict";
const $=id=>document.getElementById(id), data=window.SOLAT, districts=window.DISTRICTS;
const order=['Imsak','Subuh','Syuruk','Zohor','Asar','Maghrib','Isyak'], wajib=[1,3,4,5,6];
const msDate=new Intl.DateTimeFormat('ms-MY',{timeZone:'Asia/Kuala_Lumpur',weekday:'long',day:'numeric',month:'long',year:'numeric'});
const msMonth=new Intl.DateTimeFormat('ms-MY',{timeZone:'Asia/Kuala_Lumpur',month:'long',year:'numeric'});
const myParts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function nowMYT(now=new Date()){const p=Object.fromEntries(myParts.formatToParts(now).map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,h:+p.hour,m:+p.minute,s:+p.second}}
function fmt(v){return String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0')}
function dateObj(s){return new Date(s+'T12:00:00+08:00')}
function shift(s,n){const x=dateObj(s);x.setUTCDate(x.getUTCDate()+n);return nowMYT(x).date}
function isValid(s){return /^2027-\d\d-\d\d$/.test(s)&&Object.values(data)[0].times[s]!==undefined}
const hijriCaveat='* Tertakluk kepada pengisytiharan Penyimpan Mohor Besar Raja-Raja.';
function hijriResult(s){
 const cal=window.HIJRI,now=new Date();
 return window.HILAL?.resolve(window.HILAL_DECLARATIONS,cal,s,nowMYT(now).date,now)||{row:cal?.dates?.[s],state:'baseline'};
}
function hijriLabel(s){
 const cal=window.HIJRI,{row}=hijriResult(s);
 if(!isValid(s)||!Array.isArray(row)||row.length!==4)return '';
 const [day,month,year,star]=row,label=cal.months?.[month-1];
 if(!Number.isInteger(day)||day<1||day>30||!Number.isInteger(month)||month<1||month>12||![1448,1449].includes(year)||typeof star!=='boolean'||typeof label!=='string')return '';
 return day+' '+label+' '+year+' H'+(star?'*':'');
}
function setHijri(id,s,prefix=''){
 const node=$(id),h=hijriLabel(s);
 node.textContent=prefix+(h||'Tarikh Hijri tidak tersedia');
 const result=hijriResult(s);
 node.title=result.state==='confirmed'?'Disahkan melalui pengisytiharan rasmi Malaysia':h.endsWith('*')?hijriCaveat:'';
 if(id==='todayHijri'&&result.state==='confirmed')node.textContent+=' · Disahkan';
}

function setHijriNote(s){
 const node=$('dailyHijriNote'), result=hijriResult(s);
 node.replaceChildren();
 if(result.state==='confirmed'){
  node.textContent='Disahkan melalui pengisytiharan rasmi Malaysia. ';
  const a=document.createElement('a');a.href=result.record.source_url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Sumber rasmi';node.append(a);
 }else if(result.state==='provisional')node.textContent='Tarikh takwim sementara, belum disahkan bagi tarikh pilihan.';
 else node.textContent=hijriLabel(s).endsWith('*')?hijriCaveat:'';
}

function inRing(x,y,ring){let hit=false; for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [ax,ay]=ring[i],[bx,by]=ring[j];if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax) hit=!hit}return hit}
function contains(f,x,y){return f.geometry.coordinates.some(poly=>inRing(x,y,poly[0])&&!poly.slice(1).some(r=>inRing(x,y,r)))}
function borderDistance(f,x,y){let best=Infinity;const cos=Math.cos(y*Math.PI/180);for(const poly of f.geometry.coordinates)for(const ring of poly)for(let i=0,j=ring.length-1;i<ring.length;j=i++){const ax=(ring[j][0]-x)*111320*cos,ay=(ring[j][1]-y)*110540,bx=(ring[i][0]-x)*111320*cos,by=(ring[i][1]-y)*110540,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(ax+t*dx,ay+t*dy))}return best}
function resolveDistrict(x,y,accuracy,features=districts){if(![x,y,accuracy].every(Number.isFinite)||accuracy<0||accuracy>10000)return {status:'uncertain'};const hit=features.filter(f=>contains(f,x,y));if(hit.length!==1)return {status:hit.length?'uncertain':'outside'};if(borderDistance(hit[0],x,y)<=Math.max(accuracy,300))return {status:'boundary',district:hit[0].properties.district};return {status:'ok',district:hit[0].properties.district}}
function nextPrayer(d,s,n){if(!data[d]?.times[s])return null;const vals=data[d].times[s],sec=n.h*3600+n.m*60+n.s;for(const ix of wajib)if(vals[ix]*60>sec)return {ix,time:vals[ix],date:s,remaining:vals[ix]*60-sec};const tomorrow=shift(s,1),v=data[d].times[tomorrow];return v?{ix:1,time:v[1],date:tomorrow,remaining:86400-sec+v[1]*60}:null}
const params=new URLSearchParams(location.search);let selected=Object.hasOwn(data,params.get('daerah'))?params.get('daerah'):'', date=isValid(params.get('tarikh')||'')?params.get('tarikh'):nowMYT().date;
if(!selected){try{const x=localStorage.getItem('ms-solat-district');if(Object.hasOwn(data,x))selected=x}catch{}}
if(!isValid(date))date='2027-01-01';
function setDistrict(n,reason='manual'){if(!Object.hasOwn(data,n))return;selected=n;$('district').value=n;try{localStorage.setItem('ms-solat-district',n)}catch{}$('locMessage').textContent=reason==='gps'?'Lokasi sepadan dengan daerah '+n+'. Sila sahkan daerah jika anda berada dekat sempadan.':'Daerah dipilih: '+n+'. Anda boleh tukar pada bila-bila masa.';render()}
for(const n of Object.keys(data).sort((a,b)=>a.localeCompare(b,'ms'))){const opt=document.createElement('option');opt.value=n;opt.textContent=n;$('district').append(opt)}
$('district').value=selected;$('date').value=date;
$('district').addEventListener('change',e=>{if(e.target.value)setDistrict(e.target.value);else{selected='';try{localStorage.removeItem('ms-solat-district')}catch{}render()}});
$('date').addEventListener('change',e=>{if(isValid(e.target.value)){date=e.target.value;render()}else e.target.value=date});
$('prev').addEventListener('click',()=>{const d=shift(date,-1);if(isValid(d)){date=d;render()}});
$('next').addEventListener('click',()=>{const d=shift(date,1);if(isValid(d)){date=d;render()}});
$('today').addEventListener('click',()=>{const d=nowMYT().date;if(isValid(d)){date=d;render()}});
$('geo').addEventListener('click',()=>{if(!navigator.geolocation){$('locMessage').textContent='Pelayar tidak menyokong lokasi. Pilih daerah secara manual.';return} $('geo').disabled=true;$('locMessage').textContent='Mencari daerah berdasarkan lokasi peranti…';navigator.geolocation.getCurrentPosition(p=>{const c=p.coords,r=resolveDistrict(c.longitude,c.latitude,c.accuracy);$('geo').disabled=false;if(r.status==='ok')setDistrict(r.district,'gps');else{$('locMessage').textContent=r.status==='outside'?'Lokasi anda tidak dapat dipadankan dengan sembilan daerah Selangor. Pilih sendiri jika sesuai.':r.status==='boundary'?'Lokasi berhampiran sempadan '+r.district+'. Sila pilih daerah yang betul secara manual.':'Lokasi kurang tepat. Sila pilih daerah secara manual.'}},()=>{$('geo').disabled=false;$('locMessage').textContent='Lokasi tidak dapat diakses. Pilih daerah pada senarai atau peta.'},{enableHighAccuracy:true,timeout:12000,maximumAge:60000})});
$('share').addEventListener('click',async()=>{const u=new URL(location.href);u.search='';u.searchParams.set('daerah',selected);u.searchParams.set('tarikh',date);try{await navigator.clipboard.writeText(u.href);$('shareStatus').textContent='Pautan daerah dan tarikh disalin.'}catch{$('shareStatus').textContent=u.href}});
const ns='http://www.w3.org/2000/svg', points=districts.flatMap(f=>f.geometry.coordinates.flat(2));
const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
const scale=Math.min(392/(maxX-minX),337/(maxY-minY)), offsetX=(430-(maxX-minX)*scale)/2,offsetY=(375-(maxY-minY)*scale)/2;
const proj=(x,y)=>[offsetX+(x-minX)*scale,offsetY+(maxY-y)*scale];
function labelPoint(f){const pts=f.geometry.coordinates.flat(2),a=Math.min(...pts.map(p=>p[0])),b=Math.max(...pts.map(p=>p[0])),c=Math.min(...pts.map(p=>p[1])),d=Math.max(...pts.map(p=>p[1]));let best=[(a+b)/2,(c+d)/2],dist=-1;for(let i=0;i<=22;i++)for(let j=0;j<=22;j++){const x=a+(b-a)*i/22,y=c+(d-c)*j/22;if(!contains(f,x,y))continue;const z=borderDistance(f,x,y);if(z>dist){best=[x,y];dist=z}}return proj(...best)}
const mapElements={};for(const f of districts){const name=f.properties.district,x=document.createElementNS(ns,'path');x.setAttribute('d',f.geometry.coordinates.map(poly=>poly.map(ring=>ring.map((p,i)=>(i?'L':'M')+proj(...p).map(n=>n.toFixed(1)).join(' ')).join(' ')+' Z').join(' ')).join(' '));x.setAttribute('fill-rule','evenodd');x.setAttribute('class','shape');x.setAttribute('tabindex','0');x.setAttribute('role','button');x.setAttribute('aria-label',name);x.addEventListener('click',()=>setDistrict(name));x.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setDistrict(name)}});$('map').append(x);mapElements[name]={x};}
for(const f of districts){const name=f.properties.district,z=document.createElementNS(ns,'text'),[x,y]=labelPoint(f),words=name.split(' ');z.setAttribute('x',x);z.setAttribute('y',y-(words.length>1?4:0));z.setAttribute('class','maplabel');if(words.length===1)z.textContent=name;else words.forEach((word,i)=>{const t=document.createElementNS(ns,'tspan');t.setAttribute('x',x);t.setAttribute('dy',i?10:0);t.textContent=word;z.append(t)});$('map').append(z);mapElements[name].z=z}
let lastDay='',lastMinute='';
function render(){const n=nowMYT();const valid=isValid(date),vals=selected&&valid?data[selected].times[date]:null; $('date').value=date;$('prev').disabled=!isValid(shift(date,-1));$('next').disabled=!isValid(shift(date,1));$('today').disabled=!isValid(n.date);$('dailyTitle').textContent=selected?'Daerah '+selected:'Waktu solat';$('heroDate').textContent=msDate.format(dateObj(date));setHijri('heroHijri',date);setHijri('dailyHijri',date,msDate.format(dateObj(date))+' · ');setHijriNote(date);const monthDates=Object.keys(window.HIJRI?.dates||{}).filter(d=>d.slice(0,7)===date.slice(0,7));$('hijriNote').textContent=monthDates.some(d=>hijriResult(d).state==='provisional')?'* Tarikh takwim sementara, belum disahkan bagi tarikh berkenaan.':monthDates.some(d=>hijriLabel(d).endsWith('*'))?hijriCaveat:'';$('monthTitle').textContent=msMonth.format(dateObj(date));$('share').disabled=!vals;$('pdf').href=selected?data[selected].pdf:'https://www.muftiselangor.gov.my/takwim-solat/';
for(const [name,{x,z}] of Object.entries(mapElements)){x.classList.toggle('selected',name===selected);z.classList.toggle('selected',name===selected);x.setAttribute('aria-pressed',String(name===selected))}
$('prayers').replaceChildren();const upcoming=selected&&date===n.date?nextPrayer(selected,date,n):null;
for(const [i,name] of order.entries()){const t=document.createElement('article');t.className='prayer'+(i===0||i===2?' info':'')+(upcoming?.ix===i&&upcoming.date===date?' next':'');const label=document.createElement('span');label.className='name';label.textContent=name;const strong=document.createElement('strong');strong.textContent=vals?fmt(vals[i]):'—';const small=document.createElement('small');small.textContent=i===0?'Rujukan berpuasa':i===2?'Terbit matahari':upcoming?.ix===i&&upcoming.date===date?'Waktu berikutnya':' ';t.append(label,strong,small);$('prayers').append(t)}
$('dailySource').textContent=selected?'Takwim rasmi 2027 · '+selected+' · Waktu Malaysia':'Pilih daerah terlebih dahulu.';
$('monthContainer').replaceChildren();if(!vals){$('monthContainer').innerHTML='<div class="empty">Pilih daerah untuk melihat jadual lengkap bulan ini.</div>'}else{const table=document.createElement('table');table.innerHTML='<thead><tr><th>Tarikh</th><th>Tarikh Hijri</th>'+order.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead>';const tbody=document.createElement('tbody');for(const [d,times] of Object.entries(data[selected].times).filter(([d])=>d.slice(0,7)===date.slice(0,7))){const tr=document.createElement('tr');if(d===n.date)tr.className='todayrow';const td=document.createElement('td');td.textContent=new Intl.DateTimeFormat('ms-MY',{timeZone:'Asia/Kuala_Lumpur',weekday:'short',day:'numeric',month:'short'}).format(dateObj(d));tr.append(td);const hd=document.createElement('td');hd.textContent=hijriLabel(d)||'—';if(hijriResult(d).state==='confirmed')hd.title='Disahkan melalui pengisytiharan rasmi Malaysia';else if(hd.textContent.endsWith('*'))hd.title=hijriCaveat;tr.append(hd);for(const v of times){const cell=document.createElement('td');cell.textContent=fmt(v);tr.append(cell)}tbody.append(tr)}table.append(tbody);$('monthContainer').append(table)}
updateClock();
}
function updateClock(){const n=nowMYT(),val=selected&&data[selected]?.times[date],isToday=date===n.date;$('clock').textContent=fmt(n.h*60+n.m);$('todayLabel').textContent=msDate.format(dateObj(n.date));setHijri('todayHijri',n.date);if(lastDay&&lastDay!==n.date&&date===lastDay&&isValid(n.date)){date=n.date;lastDay=n.date;render();return}lastDay=n.date;const nowMinute=n.date+' '+n.h+':'+n.m;
if(lastMinute&&nowMinute!==lastMinute&&isToday&&selected){lastMinute=nowMinute;render();return}lastMinute=nowMinute;
const next=val&&isToday?nextPrayer(selected,date,n):null;$('progressTrack').hidden=true;
$('heroContext').textContent=selected?(isToday?'Waktu solat berikutnya':'Jadual pilihan · '+selected):'Waktu solat setempat';$('dayTag').textContent=selected||'MYT';$('heroNote').textContent='Takwim rasmi Mufti Selangor';
if(!val){$('nextName').textContent='Pilih daerah anda';$('nextTime').textContent='--:--';$('countdown').textContent='Lihat waktu solat mengikut takwim rasmi.'}
else if(!isToday){$('nextName').textContent='Subuh';$('nextTime').textContent=fmt(val[1]);$('countdown').textContent='Waktu pertama pada tarikh pilihan.'}
else if(!next){$('nextName').textContent='Takwim 2027 tamat';$('nextTime').textContent='—';$('countdown').textContent='Rujuk takwim rasmi tahun berikutnya.'}
else{$('nextName').textContent=order[next.ix]+(next.date!==date?' esok':'');$('nextTime').textContent=fmt(next.time);const hr=Math.floor(next.remaining/3600),mn=Math.floor(next.remaining%3600/60),sec=next.remaining%60;$('countdown').textContent='Dalam '+(hr?hr+' jam ':'')+mn+' min '+String(sec).padStart(2,'0')+' saat';const idx=wajib.indexOf(next.ix);let interval;if(idx>0)interval=(next.time-val[wajib[idx-1]])*60;else interval=next.date===date?(86400-data[selected].times[shift(date,-1)]?.[6]*60+next.time*60):(86400-val[6]*60+next.time*60);if(Number.isFinite(interval)&&interval>0){$('progressTrack').hidden=false;$('progressFill').style.width=Math.max(0,Math.min(100,100*(1-next.remaining/interval)))+'%'}}
}
render();setInterval(updateClock,1000);
window.__solatTest={resolveDistrict,contains,borderDistance,nextPrayer,nowMYT,fmt,shift,isValid,hijriLabel,hijriResult};
