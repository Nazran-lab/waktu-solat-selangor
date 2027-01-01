const assert=require('node:assert/strict'),fs=require('fs');
const {fridayMYT,officialURL,slidesURL,slidePreview,currentEdition,render,refresh}=require('./khutbah.js');
const html=fs.readFileSync(__dirname+'/index.html','utf8'),css=fs.readFileSync(__dirname+'/style.css','utf8');
const prod=JSON.parse(fs.readFileSync(__dirname+'/khutbah.json','utf8'));
assert.equal(prod.schema,1);
if(prod.edition!==null){assert(!JSON.stringify(prod).includes('test-only-fixture'));assert(currentEdition(prod,new Date(prod.edition.verified_at)),'Production edition must pass structural and calendar gates');}
const empty={schema:1,edition:null};
assert(html.indexOf('class="panel daily"')<html.indexOf('class="panel khutbah"'));
assert(html.indexOf('class="panel khutbah"')<html.indexOf('class="panel monthly"'));
assert(css.includes('.khutbah{order:5;')&&css.includes('.monthly{order:6}')&&css.includes('.source{order:7}'));
assert(html.includes('id="khutbahEdition" hidden'));
assert(html.includes('<summary>Ringkasan khutbah</summary>'));
assert(html.includes('id="khutbahSlides"')&&html.includes('>Lihat slaid rasmi JAIS</a>'));
assert(!html.includes('<iframe'));
assert(!/khutbahReflection|khutbahIntro|Renungan untuk diamalkan|Refleksi mingguan|Intipati dan renungan/.test(html));
assert(!/\.khutbah-reflection|\.khutbah-intro/.test(css));
assert(!Object.hasOwn(prod.edition||{},'intro'));assert(!Object.hasOwn(prod.edition||{},'reflection'));
assert(!/\p{Script=Arabic}/u.test(JSON.stringify(prod)));
const now=new Date('2027-01-01T05:00:00Z');
// Synthetic test-only text and URL. Not a real JAIS edition.
const e={status:'verified',issuer:'JAIS',source_type:'khutbah',document_sha256:'a'.repeat(64), date:'2027-01-01', verified_at:'2027-01-01T08:00+08:00',title:'TEST title',points:['TEST A','TEST B','TEST C'],source_url:'https://e-khutbah.jais.gov.my/test-only-fixture'};
const data={schema:1,edition:e};
assert.equal(fridayMYT(new Date('2026-12-31T15:59:59Z')),'2026-12-25');
assert.equal(fridayMYT(new Date('2026-12-31T16:00:00Z')),'2027-01-01');
assert.equal(fridayMYT(new Date('2027-01-07T15:59:59Z')),'2027-01-01');
assert.equal(fridayMYT(new Date('2027-01-07T16:00:00Z')),'2027-01-08');
assert.equal(currentEdition(data,now).date,e.date);
for(const patch of [{date:'2026-12-25'},{date:'2027-01-08'},{issuer:'unknown'},{source_type:'intisari'},{document_sha256:'invalid'},{date:'2027-01-02'},{status:'draft'},{verified_at:'2027-01-01T18:00+08:00'},{verified_at:'invalid'},{verified_at:'2026-12-32T08:00+08:00'},{title:'<img onerror=alert(1)>'},{intro:'legacy intro'},{points:['one']},{points:['one','two','three','four','five']},{reflection:'legacy advice'},{points:['TEST A','TEST B','بسم الله']},{source_url:'javascript:alert(1)'},{source_url:'https://e-khutbah.jais.gov.my.evil.example/test'},{source_url:'https://e-khutbah.jais.gov.my/'},{source_url:'https://e-khutbah.jais.gov.my/senarai-khutbah-jumaat/'},{source_url:'https://attacker@e-khutbah.jais.gov.my/path'}])assert.equal(currentEdition({schema:1,edition:{...e,...patch}},now),null);
assert.equal(currentEdition(empty,now),null);
assert.equal(currentEdition(data,new Date('2027-01-08T00:00:00Z')),null);
const thursday=new Date('2026-12-31T05:00:00Z');
const advance={schema:1,edition:{...e,verified_at:'2026-12-31T09:00+08:00'}};
assert.equal(currentEdition(advance,thursday).upcoming,true);
assert.equal(currentEdition(advance,now).upcoming,false);
assert.equal(currentEdition({schema:1,edition:{...e,verified_at:'2026-12-25T09:00+08:00'}},now),null);
const mufti={schema:1,edition:{...e,issuer:'JMNS',source_type:'intisari',fallback_reason:'JAIS_unavailable',source_url:'https://www.muftiselangor.gov.my/test-only-fixture'}};
assert.equal(currentEdition(mufti,now).issuer,'JMNS');
assert.equal(currentEdition({schema:1,edition:{...mufti.edition,fallback_reason:null}},now),null);
assert.equal(currentEdition({schema:1,edition:{...mufti.edition,source_url:e.source_url}},now),null);
assert.equal(currentEdition({schema:1,edition:{...e,source_url:mufti.edition.source_url}},now),null);
class Node{constructor(){this.children=[];this.hidden=false;this.open=false;this.textContent='';this.href='';this.src='';this.events={}}addEventListener(n,f){this.events[n]=f}removeAttribute(name){this[name]=''}replaceChildren(){this.children=[]}append(el){this.children.push(el)}};
const els={};const doc={getElementById(id){return els[id]??=new Node()},createElement(){return new Node()}};
assert.equal(render(doc,empty,now),null);assert(els.khutbahEdition.hidden);assert.equal(els.khutbahSource.href,'https://e-khutbah.jais.gov.my/senarai-khutbah-jumaat/');
assert.equal(render(doc,data,now),e.date);assert(!els.khutbahEdition.hidden);assert.equal(els.khutbahHeadline.textContent,e.title);assert.deepEqual(els.khutbahPoints.children.map(x=>x.textContent),e.points);assert.equal(els.khutbahSource.href,e.source_url);
assert.equal(render(doc,advance,thursday),e.date);assert.equal(els.khutbahTitle.textContent,'Khutbah Jumaat akan datang');
assert.equal(render(doc,advance,now),e.date);assert.equal(els.khutbahTitle.textContent,'Khutbah Jumaat');
assert.equal(render(doc,mufti,now),e.date);assert.equal(els.khutbahSource.textContent,'Intisari rasmi Mufti Selangor');assert(els.khutbahCredit.textContent.includes('bukan teks penuh khutbah JAIS'));
const withSlides={schema:1,edition:{...e,source_url:'https://e-khutbah.jais.gov.my/wp-content/uploads/2026/12/01.01.2027-RUMI-TEST-FIXTURE.pdf',slides_url:'https://e-khutbah.jais.gov.my/wp-content/uploads/2026/12/S-TEST-FIXTURE.pdf'}};
assert.equal(slidesURL(withSlides.edition),withSlides.edition.slides_url);
assert.equal(render(doc,withSlides,now),e.date);assert(!els.khutbahSlides.hidden);assert.equal(els.khutbahSlides.href,withSlides.edition.slides_url);
for(const slides_url of ['https://example.test/wp-content/uploads/2026/12/S-TEST-FIXTURE.pdf','https://e-khutbah.jais.gov.my.evil.example/wp-content/uploads/2026/12/S-TEST-FIXTURE.pdf','https://attacker@e-khutbah.jais.gov.my/wp-content/uploads/2026/12/S-TEST-FIXTURE.pdf','http://e-khutbah.jais.gov.my/wp-content/uploads/2026/12/S-TEST-FIXTURE.pdf','https://e-khutbah.jais.gov.my/wp-content/uploads/2026/12/S-OTHER-EDITION.pdf','https://e-khutbah.jais.gov.my/wp-content/uploads/2026/11/S-TEST-FIXTURE.pdf','https://e-khutbah.jais.gov.my/wp-content/uploads/2026/12/S-TEST-FIXTURE.ppsx','https://e-khutbah.jais.gov.my/wp-content/uploads/2026/12/S-TEST-FIXTURE.pdf?x=1',null]){
  assert.equal(render(doc,{schema:1,edition:{...withSlides.edition,slides_url}},now),e.date);
  assert(els.khutbahSlides.hidden);assert.equal(els.khutbahSlides.href,'');
}
assert.equal(slidesURL({...withSlides.edition,date:'2027-01-08'}),null);
assert.equal(slidesURL({...withSlides.edition,issuer:'JMNS'}),null);
assert.equal(render(doc,withSlides,now),e.date);assert(!els.khutbahSlides.hidden);
assert.equal(render(doc,data,now),e.date);assert(els.khutbahSlides.hidden);assert.equal(els.khutbahSlides.href,'');
assert.equal(render(doc,withSlides,now),e.date);
assert.equal(render(doc,withSlides,new Date('2027-01-08T00:00:00Z')),null);assert(els.khutbahSlides.hidden);assert.equal(els.khutbahSlides.href,'');
if(prod.edition?.slides_url)assert.equal(slidesURL(prod.edition),prod.edition.slides_url);
// Synthetic visual summaries. No real source or copied artwork.
const visualEdition={...withSlides.edition,slides_visual:{schema:1,review_status:'verified_summary',source_sha256:'b'.repeat(64),page_count:60,cards:[{heading:'TEST CARD A',body:'TEST neutral theme A',source_pages:[2,3]},{heading:'TEST CARD B',body:'TEST neutral theme B',source_pages:[5]}]}};
const gallery={schema:1,edition:visualEdition};
assert.equal(slidePreview(visualEdition).cards.length,2);
els.khutbahDetails.open=false;
assert.equal(render(doc,gallery,now),e.date);assert(!els.khutbahGallery.hidden);assert(!els.khutbahTextSummary.open);
assert.equal(els.khutbahSlideHeading.textContent,'TEST CARD A');assert(els.khutbahSlidePrev.disabled);
els.khutbahSlideNext.events.click();assert.equal(els.khutbahSlideHeading.textContent,'TEST CARD A');
els.khutbahDetails.open=true;
els.khutbahSlideNext.events.click();assert.equal(els.khutbahSlideHeading.textContent,'TEST CARD B');assert(els.khutbahSlideNext.disabled);assert.equal(els.khutbahSlideCount.textContent,'2 / 2');
assert(els.khutbahSlideCaption.textContent.includes('halaman 5'));
els.khutbahSlideNext.events.click();assert.equal(els.khutbahSlideHeading.textContent,'TEST CARD B');
assert.equal(render(doc,gallery,now),e.date);assert.equal(els.khutbahSlideHeading.textContent,'TEST CARD B');
let prevented=false;els.khutbahGallery.events.keydown({key:'ArrowLeft',preventDefault(){prevented=true}});assert(prevented);assert.equal(els.khutbahSlideHeading.textContent,'TEST CARD A');
const exampleCard=visualEdition.slides_visual.cards[0];
for(const patch of [{review_status:'draft'},{source_sha256:'bad'},{page_count:1},{cards:[]},{cards:[{...exampleCard,heading:'<script>'}]},{cards:[{...exampleCard,body:'بسم الله'}]},{cards:[{...exampleCard,source_pages:[2,2]}]},{cards:[{...exampleCard,source_pages:[3,2]}]},{cards:[{...exampleCard,source_pages:[61]}]}]){
 assert.equal(render(doc,{schema:1,edition:{...visualEdition,slides_visual:{...visualEdition.slides_visual,...patch}}},now),e.date);
 assert(els.khutbahGallery.hidden);assert.equal(els.khutbahSlideBody.textContent,'');assert(els.khutbahTextSummary.open);
}
assert.equal(slidePreview({...visualEdition,slides_url:'https://example.test/foo.pdf'}),null);
assert.equal(render(doc,gallery,now),e.date);assert.equal(render(doc,gallery,new Date('2027-01-08T00:00:00Z')),null);assert(els.khutbahGallery.hidden);assert.equal(els.khutbahSlideBody.textContent,'');
if(prod.edition?.slides_visual){const actual=slidePreview(prod.edition);assert(actual);assert(!/\p{Script=Arabic}/u.test(JSON.stringify(actual)));assert(!html.includes('id="khutbahSlideImage"'));}
assert.equal(render(doc,data,new Date('2027-01-08T00:00:00Z')),null);assert(els.khutbahEdition.hidden);assert.equal(els.khutbahSource.href,'https://e-khutbah.jais.gov.my/senarai-khutbah-jumaat/');
(async()=>{assert.equal(await refresh(doc,async(path,opts)=>{assert.equal(path,'khutbah.json');assert.equal(opts.cache,'no-store');return {ok:true,json:async()=>data}},now),e.date);assert.equal(await refresh(doc,async()=>({ok:false}),now),null);assert(els.khutbahEdition.hidden);assert.equal(await refresh(doc,async()=>{throw Error('network')},now),null);console.log('PASS: current/past/future Friday MYT, schema/source/date/size gates, missing/malformed/failed network, collapsed fallback, safe text rendering, mobile priority, synthetic-only fixture.')})().catch(e=>{console.error(e);process.exitCode=1});
