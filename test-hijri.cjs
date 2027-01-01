const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),crypto=require('crypto');
const read=name=>fs.readFileSync(__dirname+'/'+name,'utf8');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
assert.equal(sha(read('data.js')),'25694b946a516fc7403ae693e836578451646559058909571ab17fa05799ce6f');
assert.equal(sha(read('hijri.js')),'7d0f6ea2654510355d4e9a12eef841b7e1ebe20f912862a05ce9d4fdb6d21b45');
const html=read('index.html');const scriptURLs=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);const scripts=scriptURLs.map(u=>u.split('?')[0]);
assert.deepEqual(scriptURLs,['data.js','hijri.js?v=20270101-hijri2','app.js?v=20270101-hijri2','khutbah.js?v=20270101-khutbah2']);
assert(html.includes('href="style.css?v=20270101-hijri2-khutbah1"'));
assert(html.includes('<div class="clock-dates"><small id="todayLabel"></small><small id="todayHijri" class="today-hijri">Tarikh Hijri tidak tersedia</small></div>'));
assert.deepEqual(scripts,['data.js','hijri.js','app.js','khutbah.js']);
const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids.length,new Set(ids).size);
class Node {constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.events={};this.attrs={};this.textContent='';this.innerHTML='';this.classList={toggle(){}};this.style={};this.value='';this.disabled=false}
 addEventListener(n,f){this.events[n]=f}setAttribute(k,v){this.attrs[k]=v}append(...xs){this.children.push(...xs)}replaceChildren(...xs){this.children=xs;this.innerHTML='';this.textContent=''}};
let current='2027-01-01T15:59:00Z';
class Clock extends Date{constructor(...a){super(...(a.length?a:[current]))}}
const el=Object.fromEntries(ids.map(id=>[id,new Node()]));
const c={window:{},Intl,Date:Clock,Math,Number,Object,URLSearchParams,URL,location:{search:'?daerah=Gombak',href:'https://example.test/?daerah=Gombak'},localStorage:{getItem(){return null},setItem(){},removeItem(){}},document:{getElementById:id=>el[id],createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t)},navigator:{},setInterval:f=>{c.tick=f}};
vm.createContext(c);for(const s of scripts)vm.runInContext(read(s),c,{filename:s});
const d=c.window.SOLAT,h=c.window.HIJRI,t=c.window.__solatTest;
assert.equal(Object.keys(d).length,9);for(const v of Object.values(d)){assert.equal(Object.keys(v.times).length,365);assert.equal(v.sha256,h.sourcePdfSha256[Object.keys(d).find(k=>d[k]===v)])}
assert.equal(Object.keys(h.dates).length,365);
const expected={'2027-01-01':'22 Rejab 1448 H','2027-01-10':'1 Syaaban 1448 H','2027-02-08':'1 Ramadan 1448 H*','2027-03-10':'1 Syawal 1448 H*','2027-04-09':'1 Zulkaedah 1448 H','2027-05-08':'1 Zulhijah 1448 H','2027-05-17':'10 Zulhijah 1448 H*','2027-06-06':'1 Muharam 1449 H','2027-07-06':'1 Safar 1449 H','2027-08-04':'1 Rabiulawal 1449 H','2027-09-02':'1 Rabiulakhir 1449 H','2027-10-02':'1 Jamadilawal 1449 H','2027-10-31':'1 Jamadilakhir 1449 H','2027-11-30':'1 Rejab 1449 H','2027-12-29':'1 Syaaban 1449 H','2027-12-31':'3 Syaaban 1449 H'};
for(const[k,v]of Object.entries(expected))assert.equal(t.hijriLabel(k),v);
for(const [k,row] of Object.entries(h.dates)){assert(t.isValid(k));assert(t.hijriLabel(k));assert.equal(row[3],['2027-02-08','2027-03-10','2027-05-17'].includes(k));for(const v of Object.values(d))assert.equal(v.times[k].length,7)}
assert.equal(t.hijriLabel('2028-01-01'),'');assert.equal(t.hijriLabel('2027-02-29'),'');
assert.equal(el.todayHijri.textContent,expected['2027-01-01']);assert.equal(el.heroHijri.textContent,expected['2027-01-01']);assert(el.dailyHijri.textContent.endsWith(expected['2027-01-01']));assert.equal(el.prayers.children.length,7);
function select(s){el.date.events.change({target:{value:s}})}
select('2027-02-08');assert.equal(el.heroHijri.textContent,expected['2027-02-08']);assert(el.dailyHijriNote.textContent.includes('Penyimpan Mohor Besar'));assert(el.hijriNote.textContent.includes('Penyimpan Mohor Besar'));assert.equal(el.todayHijri.textContent,expected['2027-01-01']);
let table=el.monthContainer.children[0];assert(table.innerHTML.includes('<th>Tarikh Hijri</th>'));let rows=table.children[0].children;assert.equal(rows.length,28);assert.equal(rows[7].children[1].textContent,expected['2027-02-08']);assert.equal(rows[7].children.length,9);
el.next.events.click();assert.equal(el.heroHijri.textContent,'2 Ramadan 1448 H');assert.equal(el.dailyHijriNote.textContent,'');
select('2027-05-17');assert(el.dailyHijriNote.textContent.includes('Penyimpan Mohor Besar'));
select('2027-12-31');assert(el.next.disabled);assert.equal(el.heroHijri.textContent,expected['2027-12-31']);
el.today.events.click();assert.equal(el.heroHijri.textContent,expected['2027-01-01']);current='2027-01-01T16:00:00Z';c.tick();assert.equal(el.todayHijri.textContent,'23 Rejab 1448 H');assert.equal(el.heroHijri.textContent,'23 Rejab 1448 H');
el.district.events.change({target:{value:'Sepang'}});assert.equal(el.heroHijri.textContent,'23 Rejab 1448 H');assert.equal(el.prayers.children[1].children[1].textContent,t.fmt(d.Sepang.times['2027-01-02'][1]));
const saved=c.window.HIJRI;delete c.window.HIJRI;select('2027-06-06');assert.equal(el.heroHijri.textContent,'Tarikh Hijri tidak tersedia');assert.equal(el.prayers.children.length,7);assert.equal(el.monthContainer.children[0].children[0].children[5].children[1].textContent,'—');c.window.HIJRI=saved;
assert.equal(t.resolveDistrict(101.685,3.139,30).status,'outside');assert.equal(t.resolveDistrict(101.518,3.075,30).district,'Petaling');
el.district.events.change({target:{value:''}});assert.equal(el.todayHijri.textContent,'23 Rejab 1448 H');assert(el.heroHijri.textContent);assert.equal(el.prayers.children[1].children[1].textContent,'—');
assert(!read('app.js').includes('islamic'));assert.equal(t.nowMYT(new Clock('2027-01-01T16:00:00Z')).date,'2027-01-02');
console.log('PASS: 365 exact lookup dates, 16 transition/edge fixtures, three official asterisks, 3,285 prayer rows untouched, full app script entry in DOM fixture, selected/day/month/midnight/fallback/district, GPS regression.');
