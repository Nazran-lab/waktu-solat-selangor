import datetime as dt
import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from semak_takwim import *

REPO=Path(__file__).resolve().parents[1]
NOW=dt.datetime(2027,1,1,7,tzinfo=UTC)

def fixture_text(district, vals, dates):
    """Synthetic layout fixture from verified checked-in values; not native evidence."""
    pages=[]
    def native(row):
        return MONTHS[row[1]-1]
    for m in range(1,13):
        keys=[x for x in vals if x[:7]==f"2027-{m:02}"]
        head=native(dates[keys[0]])
        if dates[keys[0]][0]==1:
            # Not encountered in the native year.
            raise AssertionError("fixture first-day transition")
        ls=["TAKWIM WAKTU SOLAT NEGERI SELANGOR 2027/ 1448-1449H",f"BULAN {GMONTHS[m-1]}",f"DAERAH {district.upper()}"]
        if " " in head:
            a,b=head.split(" ",1);ls += [a,f"HARI {GMONTHS[m-1]}       IMSAK SUBUH SYURUQ ZOHOR ASAR MAGHRIB ISYA'",b]
        else:ls += [f"HARI {GMONTHS[m-1]} {head} IMSAK SUBUH SYURUQ ZOHOR ASAR MAGHRIB ISYA'"]
        for k in keys:
            d=dt.date.fromisoformat(k);day,month,year,star=dates[k]; wd=WEEKDAYS[d.weekday()]
            token=(native(dates[k]) if day==1 else str(day))
            ts=" ".join(f"{x//60}:{x%60:02}" for x in vals[k])
            if day==1 and " " in token:
                a,b=token.split(" ",1);ls += [a,f"{wd} {d.day}       {ts}",b]
            else:ls += [f"{wd} {d.day} {('*' if star else '')+token} {ts}"]
        if any(dates[k][3] for k in keys):ls.append(CAVEAT)
        pages.append("\n".join(ls))
    return "\f".join(pages)

class Checker(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.repo=Path(self.tmp.name)/"repo";self.repo.mkdir()
        self.out=Path(self.tmp.name)/"out";self.state=Path(self.tmp.name)/"state.json"
        d,h,g,original,orig_h=baseline(REPO)
        self.geo=g;self.docs={};self.byurl={}
        for district,v in d.items():
            txt=fixture_text(district,v["times"],h["dates"])
            b=b"%PDF-"+txt.encode()
            self.docs[district]=b;self.byurl[v["pdf"]]=district;v["sha256"]=digest(b)
        h["sourcePdfSha256"]={k:v["sha256"] for k,v in d.items()}
        (self.repo/"data.js").write_bytes(b"window.SOLAT="+compact(d).encode()+b";\nwindow.DISTRICTS="+g)
        (self.repo/"hijri.js").write_text("window.HIJRI="+compact(h)+";\n")
        self.d,self.h=d,h
        self.page=("<html>"+"".join(f'<a href="{url}">PDF</a>' for url in self.byurl)+"</html>").encode()
        self.calls=[]
    def fetch(self,url,limit,headers=None):
        self.calls.append((url,headers or {}))
        if url==PAGE:return 200,self.page,{}
        district=self.byurl[url]
        b=self.docs[district]
        etag='"'+digest(b)+'"'
        if headers and headers.get("If-None-Match")==etag:return 304,b"",{}
        return 200,b,{"ETag":etag,"Last-Modified":"Fri, 01 Jan 2027 00:00:00 GMT"}
    def run_check(self,**kw):
        return run(self.repo,self.out,self.state,fetch=self.fetch,to_text=lambda b:b[5:].decode(),now=NOW,**kw)
    def test_actual_canonical_projection(self):
        for district,row in self.d.items():
            vals,hd=parse_calendar(self.docs[district][5:].decode(),district)
            self.assertEqual(vals,row["times"]);self.assertEqual(hd,self.h["dates"])
        self.assertEqual(len(self.h["dates"]),365)
    def test_unchanged_and_conditional(self):
        r=self.run_check();self.assertEqual(r["status"],"unchanged");self.assertFalse((self.out/"data.js").exists())
        self.calls=[];r=self.run_check();self.assertEqual(r["status"],"unchanged")
        self.assertEqual(sum(bool(h) for u,h in self.calls),9)
        self.assertTrue(all(x["http"]==304 for x in r["districts"].values()))
    def test_verified_candidate_only(self):
        data=json.loads(json.dumps(self.d["Gombak"]["times"]))
        data["2027-01-01"][6]+=1
        self.docs["Gombak"]=b"%PDF-"+fixture_text("Gombak",data,self.h["dates"]).encode()
        r=self.run_check();self.assertEqual(r["status"],"review_required")
        self.assertEqual(r["prayer_days_changed"]["Gombak"],1);self.assertEqual(sum(r["prayer_days_changed"].values()),1);self.assertEqual(r["changed_prayer_rows"]["Gombak"],[{"date":"2027-01-01","before":self.d["Gombak"]["times"]["2027-01-01"],"after":data["2027-01-01"]}]);self.assertEqual(r["changed_hijri_rows"],[])
        b=(self.out/"data.js").read_bytes();self.assertEqual(b.split(b";\nwindow.DISTRICTS=")[1],self.geo)
        self.assertEqual(digest(b),r["candidate_data_sha256"]);self.assertEqual(r["hijri_days_changed"],0)
        self.assertEqual(baseline(self.repo)[0]["Gombak"]["times"],self.d["Gombak"]["times"])
    def test_pdf_repack_no_publish(self):
        self.docs["Gombak"]+=b"\n"
        r=self.run_check();self.assertEqual(r["status"],"source_changed_no_content");self.assertFalse((self.out/"data.js").exists())
    def test_missing_link(self):
        self.page=b"<html></html>"
        with self.assertRaisesRegex(ValueError,"missing or ambiguous"):self.run_check()
    def test_ambiguous_link(self):
        url=self.d["Gombak"]["pdf"];self.page+=f'<a href="{url.replace("/2026/11/","/2027/01/")}">copy</a>'.encode()
        with self.assertRaisesRegex(ValueError,"missing or ambiguous"):self.run_check()
    def test_unapproved_host(self):
        self.page=self.page.replace(HOST.encode(),b"not-example.invalid")
        with self.assertRaisesRegex(ValueError,"unapproved"):self.run_check()
    def test_missing_row(self):
        s=self.docs["Gombak"].decode().splitlines();i=next(i for i,l in enumerate(s) if l.startswith("JUMAAT 1 "))
        self.docs["Gombak"]="\n".join(s[:i]+s[i+1:]).encode()
        with self.assertRaises(ValueError):self.run_check()
    def test_wrong_weekday(self):
        self.docs["Gombak"]=self.docs["Gombak"].replace(b"JUMAAT 1 ",b"AHAD 1 ",1)
        with self.assertRaisesRegex(ValueError,"weekday"):self.run_check()
    def test_invalid_time(self):
        self.docs["Gombak"]=self.docs["Gombak"].replace(b"5:54",b"5:99",1)
        with self.assertRaises(ValueError):self.run_check()
    def test_wrong_district_or_year(self):
        for old,new in ((b"DAERAH GOMBAK",b"DAERAH PETALING"),(b"2027/",b"2026/")):
            with self.subTest(new=new),self.assertRaises(ValueError):
                parse_calendar(self.docs["Gombak"][5:].replace(old,new,1).decode(),"Gombak")
    def test_asterisk_missing_caveat(self):
        self.docs["Gombak"]=self.docs["Gombak"].replace(CAVEAT.encode(),b"",1)
        with self.assertRaisesRegex(ValueError,"caveat"):self.run_check()
    def test_hijri_conflict(self):
        hd=json.loads(json.dumps(self.h["dates"]));hd["2027-01-02"][3]=True
        self.docs["Gombak"]=b"%PDF-"+fixture_text("Gombak",self.d["Gombak"]["times"],hd).encode()
        with self.assertRaisesRegex(ValueError,"disagree"):self.run_check()
    def test_conditional_requires_association_and_refresh(self):
        old={"url":"https://x","sha256":"a","verified_at":NOW.isoformat(),"etag":"x"}
        self.assertEqual(validators(old,"https://x","b",NOW),{})
        self.assertEqual(validators(old,"https://x","a",NOW+dt.timedelta(days=8)),{})
        self.assertEqual(validators(old,"https://x","a",NOW),{"If-None-Match":"x"})
    def test_rollback_transport_hold(self):
        self.run_check()
        self.docs["Gombak"]+=b"\n"
        base=self.fetch
        def f(u,l,h=None):
            code,b,headers=base(u,l,h)
            if u==self.d["Gombak"]["pdf"]:headers["Last-Modified"]="Thu, 31 Dec 2026 23:00:00 GMT"
            return code,b,headers
        with self.assertRaisesRegex(ValueError,"rollback"):
            run(self.repo,self.out,self.state,fetch=f,to_text=lambda b:b[5:].decode(),now=NOW)
    def test_year_rollover_hold(self):
        with self.assertRaisesRegex(ValueError,"2027 checker only"):
            run(self.repo,self.out,self.state,fetch=self.fetch,to_text=lambda b:b[5:].decode(),now=dt.datetime(2028,1,1,tzinfo=UTC))
    def test_future_last_modified_hold(self):
        orig=self.fetch
        def f(u,l,h=None):
            code,b,headers=orig(u,l,h)
            return code,b,({"Last-Modified":"Sat, 01 Jan 2028 00:00:00 GMT"} if u!=PAGE else headers)
        with self.assertRaisesRegex(ValueError,"future"):
            run(self.repo,self.out,self.state,fetch=f,to_text=lambda b:b[5:].decode(),now=NOW)
    def test_source_listing_changed_mid_check(self):
        orig=self.fetch;count=0
        def f(u,l,h=None):
            nonlocal count
            if u==PAGE:
                count+=1
                if count==2:return 200,b"<html></html>",{}
            return orig(u,l,h)
        with self.assertRaises(ValueError):
            run(self.repo,self.out,self.state,fetch=f,to_text=lambda b:b[5:].decode(),now=NOW)

if __name__=="__main__":unittest.main()
