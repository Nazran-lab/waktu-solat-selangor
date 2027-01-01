"""Read-only source checker for the 2027 Selangor prayer calendar.

Candidate files remain artifacts for independent review; this tool never pushes,
publishes, changes website files, or substitutes an unofficial calendar.
"""
import argparse
import calendar
import datetime as dt
import hashlib
import json
import re
import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit, unquote
from urllib.request import Request, build_opener, HTTPRedirectHandler
from email.utils import parsedate_to_datetime

PAGE = "https://www.muftiselangor.gov.my/takwim-solat/"
HOST = "www.muftiselangor.gov.my"
YEAR = 2027
DISTRICTS = {"Gombak", "Hulu Langat", "Hulu Selangor", "Klang", "Kuala Langat", "Kuala Selangor", "Petaling", "Sabak Bernam", "Sepang"}
MONTHS = ["MUHARRAM","SAFAR","RABI'UL AWWAL","RABI'UL AKHIR","JUMADAL ULA","JUMADAL AKHIRAH","RAJAB","SYA'BAN","RAMADHAN","SYAWWAL","ZULQA'DAH","ZULHIJJAH"]
LABELS = ["Muharam","Safar","Rabiulawal","Rabiulakhir","Jamadilawal","Jamadilakhir","Rejab","Syaaban","Ramadan","Syawal","Zulkaedah","Zulhijah"]
GMONTHS = "JANUARI FEBRUARI MAC APRIL MEI JUN JULAI OGOS SEPTEMBER OKTOBER NOVEMBER DISEMBER".split()
WEEKDAYS = "ISNIN SELASA RABU KHAMIS JUMAAT SABTU AHAD".split()
ROW = re.compile(r"^\s*(AHAD|ISNIN|SELASA|RABU|KHAMIS|JUMAAT|SABTU)\s+(\d+)\s+")
TIME = re.compile(r"\b\d{1,2}:\d{2}\b")
CAVEAT = "*Tertakluk kepada pengisytiharan Penyimpan Mohor Besar Raja-Raja"
UTC = dt.timezone.utc
MYT = dt.timezone(dt.timedelta(hours=8))
MAX_PAGE = 2 * 1024 * 1024
MAX_PDF = 64 * 1024 * 1024
MAX_TOTAL = 230 * 1024 * 1024

def require(ok, message):
    if not ok:
        raise ValueError(message)

def digest(b):
    return hashlib.sha256(b).hexdigest()

def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))

def official(url, pdf=False):
    x = urlsplit(url)
    require(x.scheme == "https" and x.hostname == HOST and x.netloc == HOST and not x.query and not x.fragment, "unapproved source URL")
    if pdf:
        require(re.fullmatch(r"/wp-content/uploads/\d{4}/\d{2}/[^/]+\.pdf", x.path, re.I), "unexpected PDF URL")
    else:
        require(url == PAGE, "unexpected landing URL")
    return url

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = set()
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            href = dict(attrs).get("href", "")
            if href:
                self.links.add(urljoin(PAGE, href))

def resolve_links(html, current):
    parser = Links()
    parser.feed(html.decode("utf-8"))
    result = {}
    for district, row in current.items():
        basename = unquote(urlsplit(row["pdf"]).path.rsplit("/",1)[-1]).casefold()
        eligible = {u for u in parser.links if unquote(urlsplit(u).path.rsplit("/",1)[-1]).casefold() == basename}
        require(len(eligible)==1, f"{district}: missing or ambiguous listed PDF")
        result[district] = official(eligible.pop(), pdf=True)
    require(len(set(result.values())) == 9, "duplicate district source")
    return result

def baseline(repo):
    data = (repo / "data.js").read_bytes()
    hbytes = (repo / "hijri.js").read_bytes()
    prefix = b"window.SOLAT="
    require(data.startswith(prefix) and b";\nwindow.DISTRICTS=" in data, "bad data.js format")
    payload, geometry = data[len(prefix):].split(b";\nwindow.DISTRICTS=", 1)
    districts = json.loads(payload)
    require(set(districts)==DISTRICTS, "baseline district mismatch")
    require(hbytes.startswith(b"window.HIJRI=") and hbytes.endswith(b";\n"), "bad hijri.js format")
    hijri = json.loads(hbytes[len(b"window.HIJRI="):-2])
    expected = {(dt.date(YEAR,1,1)+dt.timedelta(days=i)).isoformat() for i in range(365)}
    require(set(hijri["dates"]) == expected and hijri["months"] == LABELS, "baseline Hijri mismatch")
    for district, row in districts.items():
        require(set(row["times"])==expected and row["sha256"]==hijri["sourcePdfSha256"][district], "baseline source/dates mismatch")
        official(row["pdf"], pdf=True)
    return districts,hijri,geometry,data,hbytes

def parse_calendar(text, district):
    pages=[pg for pg in text.replace("’","'").split("\f") if pg.strip()]
    require(len(pages)==12, f"{district}: not twelve pages")
    hij, times = {}, {}
    cur=None; year=1448; prev=None
    for month,page in enumerate(pages,1):
        lines=page.splitlines()
        require(re.search(r"TAKWIM WAKTU SOLAT NEGERI SELANGOR\s+2027\s*/\s*1448\s*[-–]\s*1449H",page,re.I), "wrong year/calendar")
        require(re.search(r"BULAN\s+"+GMONTHS[month-1]+r"\b",page,re.I), "month header mismatch")
        require(re.search(r"DAERAH\s+"+district.upper()+r"\b",page,re.I), "district header mismatch")
        idx=next((i for i,l in enumerate(lines) if re.search(r"\bHARI\b",l)),None)
        require(idx is not None and 0<idx<len(lines)-1,"missing header")
        header=re.search(r"\bHARI\s+"+GMONTHS[month-1]+r"\s+(.*?)\s*IMSAK",lines[idx])
        require(header is not None,"invalid heading")
        label=header.group(1).strip() or (lines[idx-1].strip()+" "+lines[idx+1].strip())
        require(label in MONTHS and (cur is None or cur==label),"Hijri header mismatch")
        cur=label; days=[]; stars=0
        for i,line in enumerate(lines):
            match=ROW.match(line)
            if not match: continue
            values=TIME.findall(line)
            require(len(values)==7,"invalid time column count")
            first=TIME.search(line)
            raw=line[match.end():first.start()].strip()
            if not raw:
                require(0<i<len(lines)-1,"missing multi-line Hijri label")
                raw=lines[i-1].strip()+" "+lines[i+1].strip()
                require(raw in MONTHS,"unknown multi-line Hijri label")
            star=raw.startswith("*"); raw=raw.lstrip("*")
            if raw in MONTHS:
                require(prev and prev[0] in (29,30) and MONTHS[(MONTHS.index(cur)+1)%12]==raw,"invalid Hijri transition")
                cur=raw; day=1
                if cur=="MUHARRAM": year+=1
            else:
                require(raw.isascii() and raw.isdigit(),"invalid Hijri day")
                day=int(raw)
                require(1<=day<=30 and (not prev or (cur==prev[1] and day==prev[0]+1)),"Hijri discontinuity")
            date=dt.date(YEAR,month,int(match.group(2)))
            require(WEEKDAYS[date.weekday()]==match.group(1),"Gregorian weekday mismatch")
            vals=[int(v.split(":")[0])*60+int(v.split(":")[1]) for v in values]
            require(all(0<=int(v.split(":")[0])<24 and 0<=int(v.split(":")[1])<60 for v in values),"invalid prayer clock")
            require(0<vals[0]<vals[1]<vals[2]<vals[3]<vals[4]<vals[5]<vals[6]<1440 and vals[1]-vals[0]==10,"prayer time order/imsak invalid")
            key=date.isoformat(); require(key not in hij,"duplicate date")
            hij[key]=[day,MONTHS.index(cur)+1,year,star]; times[key]=vals
            days.append(date.day); stars+=star; prev=(day,cur)
        require(days==list(range(1,calendar.monthrange(YEAR,month)[1]+1)),"missing/nonordered dates")
        require(bool(stars)==(CAVEAT in page),"asterisk declaration caveat mismatch")
    require(len(hij)==365 and len(times)==365 and year==1449,"incomplete 2027 calendar")
    return times,hij

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def http_get(url, limit, headers=None):
    # Never follow a redirect to an unapproved source.
    req=Request(url,headers={"User-Agent":"SelangorCalendarSourceCheck/1.0","Accept-Encoding":"identity",**(headers or {})})
    try:
        with build_opener(NoRedirect()).open(req,timeout=45) as res:
            require(res.geturl()==url,"unexpected redirect")
            require(res.status==200,"unexpected HTTP status")
            advertised=res.headers.get("Content-Length")
            if advertised: require(int(advertised)<=limit,"content length exceeds bound")
            b=res.read(limit+1)
            require(len(b)<=limit and bool(b),"response exceeds bound/empty")
            if advertised: require(len(b)==int(advertised),"truncated response")
            return 200,b,dict(res.headers)
    except HTTPError as e:
        if e.code==304 and headers and e.geturl()==url:
            return 304,b"",dict(e.headers)
        raise

def header(h,key):
    return next((str(v) for k,v in h.items() if k.casefold()==key.casefold()),None)

def pdf_text(b):
    require(b.startswith(b"%PDF-"),"response is not a PDF")
    with tempfile.TemporaryDirectory() as tmp:
        p=Path(tmp)/"source.pdf"; p.write_bytes(b)
        result=subprocess.run(["pdftotext","-layout",str(p),"-"],capture_output=True,check=True,timeout=120)
        require(len(result.stdout)<2*1024*1024,"PDF text exceeds bound")
        return result.stdout.decode("utf-8")

def parse_http_date(s):
    if not s:return None
    try:
        x=parsedate_to_datetime(s)
        return x.astimezone(UTC) if x.tzinfo else None
    except (TypeError, ValueError, OverflowError): return None

def validators(old,url,sha,now,force_full=False):
    if force_full or not isinstance(old,dict) or old.get("url")!=url or old.get("sha256")!=sha:return {}
    try:when=dt.datetime.fromisoformat(old["verified_at"])
    except (TypeError,ValueError,KeyError):return {}
    if when.tzinfo is None or not dt.timedelta(0)<=now-when<=dt.timedelta(days=7):return {}
    etag=old.get("etag"); modified=old.get("last_modified")
    if isinstance(etag,str) and 0<len(etag)<=256 and "\r" not in etag and "\n" not in etag:return {"If-None-Match":etag}
    if parse_http_date(modified) and parse_http_date(modified)<=now:return {"If-Modified-Since":modified}
    return {}

def run(repo,out,state_file,fetch=http_get,to_text=pdf_text,now=None,force_full=False):
    now=now or dt.datetime.now(UTC)
    require(now.tzinfo is not None and now.astimezone(MYT).year==YEAR,"2027 checker only; next year requires a separately verified calendar")
    current,hijri,geometry,original,original_h=baseline(repo)
    try:state=json.loads(state_file.read_text())
    except (OSError,ValueError):state={}
    if not isinstance(state,dict):state={}
    status,landing,lh=fetch(PAGE, MAX_PAGE)
    require(status==200,"no authoritative landing")
    sources=resolve_links(landing,current)
    updated={}; hd={}; audit={}; newstate={}; budget=MAX_TOTAL
    for district,old in current.items():
        url=sources[district]; before=state.get(district,{})
        cond=validators(before,url,old["sha256"],now,force_full)
        status,pdf,headers=fetch(url,min(MAX_PDF,budget),cond)
        if status==304:
            require(bool(cond),"unrequested 304")
            updated[district]=old;hd[district]=hijri["dates"];newstate[district]=before
            audit[district]={"url":url,"sha256":old["sha256"],"http":304,"native_revision":None,"validated_against_baseline":True}
            continue
        require(status==200 and len(pdf)<=min(MAX_PDF,budget),"PDF budget/status invalid")
        budget-=len(pdf)
        sha=digest(pdf);modified=header(headers,"Last-Modified");mt=parse_http_date(modified)
        require(not modified or (mt is not None and mt<=now+dt.timedelta(minutes=5)),"future/invalid HTTP Last-Modified")
        prev=parse_http_date(before.get("last_modified")) if isinstance(before,dict) else None
        require(sha==old["sha256"] or prev is None or mt is None or mt>=prev,"possible rollback: older Last-Modified")
        vals,hdates=parse_calendar(to_text(pdf),district)
        if sha==old["sha256"]:
            require(vals==old["times"] and hdates==hijri["dates"],"canonical data does not match unchanged official PDF")
        updated[district]={"pdf":url,"sha256":sha,"times":vals}
        hd[district]=hdates
        newstate[district]={"url":url,"sha256":sha,"verified_at":now.isoformat(),"etag":header(headers,"ETag"),"last_modified":modified}
        audit[district]={"url":url,"sha256":sha,"http":200,"bytes":len(pdf),"http_last_modified":modified,"native_revision":None}
    # Recheck the landing link set once, not all nine large documents.
    status,land2,_=fetch(PAGE,MAX_PAGE)
    require(status==200 and sources==resolve_links(land2,current),"source listing changed mid-check")
    dates=next(iter(hd.values()))
    require(all(v==dates for v in hd.values()),"official district Hijri columns disagree")
    meaningful=any(updated[k]["times"]!=current[k]["times"] for k in current) or dates!=hijri["dates"]
    changed_source=any(updated[k]["sha256"]!=current[k]["sha256"] or updated[k]["pdf"]!=current[k]["pdf"] for k in current)
    out.mkdir(parents=True,exist_ok=True)
    report={"status":"review_required" if meaningful else ("source_changed_no_content" if changed_source else "unchanged"),
            "started_at":now.astimezone(MYT).isoformat(),"checked_at":dt.datetime.now(MYT).isoformat(),"native_revision":None,"scope":"2027 nine districts",
            "landing_url":PAGE,"landing_hash_before":digest(landing),"landing_hash_after":digest(land2),
            "districts":audit,"records":3285,"hijri_dates":365,
            "prayer_days_changed":{k:sum(updated[k]["times"][d]!=current[k]["times"][d] for d in current[k]["times"]) for k in current},
            "hijri_days_changed":sum(dates[d]!=hijri["dates"][d] for d in dates),
            "changed_prayer_rows":{k:[{"date":d,"before":current[k]["times"][d],"after":updated[k]["times"][d]} for d in current[k]["times"] if updated[k]["times"][d]!=current[k]["times"][d]] for k in current},
            "changed_hijri_rows":[{"date":d,"before":hijri["dates"][d],"after":dates[d]} for d in dates if dates[d]!=hijri["dates"][d]],
            "baseline_data_sha256":digest(original),"baseline_hijri_sha256":digest(original_h),
            "note":"HTTP validators are transport metadata only; no official revision timestamp is established. Independent review required before any update."}
    if meaningful:
        candidate=b"window.SOLAT="+compact(updated).encode()+b";\nwindow.DISTRICTS="+geometry
        newh={**hijri,"sourcePdfSha256":{k:v["sha256"] for k,v in updated.items()},"dates":dates}
        candidate_h=("window.HIJRI="+compact(newh)+";\n").encode()
        (out/"data.js").write_bytes(candidate);(out/"hijri.js").write_bytes(candidate_h)
        report["candidate_data_sha256"]=digest(candidate);report["candidate_hijri_sha256"]=digest(candidate_h)
    (out/"audit.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    # Only cache verified validators associated with the unchanged baseline;
    # no 304 of a candidate that has not been accepted.
    safe={k:v for k,v in newstate.items() if v.get("sha256")==current[k]["sha256"] and v.get("url")==current[k]["pdf"]}
    state_file.parent.mkdir(parents=True,exist_ok=True)
    state_file.write_text(json.dumps(safe,ensure_ascii=False)+"\n")
    return report

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--repo",type=Path,default=Path("."))
    ap.add_argument("--out",type=Path,required=True)
    ap.add_argument("--state",type=Path,required=True)
    ap.add_argument("--force-full",action="store_true")
    args=ap.parse_args()
    try:
        report=run(args.repo,args.out,args.state,force_full=args.force_full)
        print(json.dumps({k:v for k,v in report.items() if k not in ("changed_prayer_rows","changed_hijri_rows")},ensure_ascii=False))
    except Exception as exc:
        args.out.mkdir(parents=True,exist_ok=True)
        # Never leave candidate output from a failed attempt.
        for name in ("data.js","hijri.js"):
            (args.out/name).unlink(missing_ok=True)
        (args.out/"audit.json").write_text(json.dumps({"status":"hold","reason":str(exc),"checked_at":dt.datetime.now(MYT).isoformat()},ensure_ascii=False)+"\n")
        raise

if __name__=="__main__":main()
