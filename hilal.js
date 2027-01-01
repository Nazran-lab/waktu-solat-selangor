"use strict";
(function(global){
  const DAY=86400000, months=[9,10,12], authority="Penyimpan Mohor Besar Raja-Raja";
  const hosts=new Set(["majlisraja-raja.gov.my","www.majlisraja-raja.gov.my","www.islam.gov.my","islam.gov.my","www.muftiselangor.gov.my","www.jais.gov.my","jais.gov.my"]);
  function dateNumber(s){
    if(typeof s!=="string"||!/^2027-\d{2}-\d{2}$/.test(s))return NaN;
    const n=Date.parse(s+"T00:00:00Z");
    return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?n/DAY:NaN;
  }
  function timestamp(s){
    if(typeof s!=="string"||!/^2027-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/.test(s)||!Number.isFinite(dateNumber(s.slice(0,10))))return NaN;
    const t=Date.parse(s);
    if(!Number.isFinite(t)||new Date(t+8*3600000).toISOString().slice(0,19)!==s.slice(0,19))return NaN;
    return t;
  }
  function directSource(s){
    try{
      if(typeof s!=="string"||s.length>1000)return false;
      const u=new URL(s);
      return u.protocol==="https:"&&hosts.has(u.hostname)&&!u.port&&!u.username&&!u.password&&u.pathname.replace(/\/+$/,"").split("/").length>=2&&u.pathname.replace(/\/+$/,"").length>8&&!/\/(cerapan-anak-bulan|takwim-solat|soalan-lazim)\/?$/i.test(u.pathname);
    }catch{return false}
  }
  function validated(payload,cal,now){
    if(!payload||payload.schema!==1||!Array.isArray(payload.records)||payload.records.length>3||!cal?.dates||!Number.isFinite(+now))return null;
    const results=[];
    for(const r of payload.records){
      if(!r||r.status!=="verified"||r.scope!=="Malaysia"||r.authority!==authority||r.source_type!=="pengisytiharan"||r.year!==1448||!months.includes(r.month)||!directSource(r.source_url)||typeof r.document_sha256!=="string"||!/^[a-f0-9]{64}$/.test(r.document_sha256))return null;
      const start=dateNumber(r.start_date), at=timestamp(r.verified_at), expected=Object.entries(cal.dates).filter(([,v])=>Array.isArray(v)&&v[0]===1&&v[1]===r.month&&v[2]===r.year);
      if(!Number.isFinite(start)||!Number.isFinite(at)||at>+now||dateNumber(r.verified_at.slice(0,10))<start-2||expected.length!==1||Math.abs(dateNumber(expected[0][0])-start)>1||results.some(x=>x.record.month===r.month))return null;
      results.push({start,record:r,expected:dateNumber(expected[0][0])});
    }
    results.sort((a,b)=>a.start-b.start);
    for(let i=1;i<results.length;i++){
      const a=results[i-1],b=results[i], gap=b.start-a.start, count=b.record.month-a.record.month;
      if(count<=0||gap<count*29||gap>count*30)return null;
    }
    return results;
  }
  function resolve(payload,cal,s,today,now){
    const row=cal?.dates?.[s], d=dateNumber(s), todayNum=dateNumber(today);
    if(!Array.isArray(row)||!Number.isFinite(d)||!Number.isFinite(todayNum))return {row,state:"baseline"};
    const records=validated(payload,cal,now);
    if(!records?.length)return {row,state:"baseline"};
    // Select the latest declaration actually covering this civil date.
    // A later known start always terminates the previous declared month.
    let provisional=false;
    for(let i=records.length-1;i>=0;i--){
      const a=records[i],r=a.record,day=d-a.start+1, next=records[i+1];
      if(next&&d>=next.start)continue;
      const confirmed30=day===30&&next&&next.record.month===r.month+1&&next.start===a.start+30;
      const confirmed=day>=1&&(day<=29||confirmed30)&&(d<=todayNum||day===1||(r.month===12&&day===10));
      if(confirmed)return {row:[day,r.month,r.year,false],state:"confirmed",record:r};
      // Leave future/unresolved dates on the official baseline, explicitly provisional.
      // For an unresolved later date retain the native baseline, never propagate the shift.
      if(d>=Math.min(a.start,a.expected)&&(d<=Math.max(a.start,a.expected)+30||d>todayNum))
        provisional=true;
    }
    return provisional?{row:[row[0],row[1],row[2],true],state:"provisional"}:{row,state:"baseline"};
  }
  global.HILAL={resolve};
})(window);
