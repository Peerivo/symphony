#!/usr/bin/env python3
"""Collect public question headings only. Never fetch post bodies or profiles."""
import hashlib, json, os, re, sys, time, urllib.request, urllib.parse, urllib.robotparser
from html.parser import HTMLParser
from pathlib import Path
UA="SymphonyResearch/1.0"
ROOT=Path(os.environ.get("SYMPHONY_WORKER_STATE","/var/lib/peerivo/symphony-worker"))
CONFIG=Path("fixtures/ingestion/question-sources-v1.json")
class Anchors(HTMLParser):
    def __init__(self): super().__init__(convert_charrefs=True); self.current=None; self.rows=[]
    def handle_starttag(self,tag,attrs):
        if tag=="link" and "next" in dict(attrs).get("rel","").split(): self.rows.append([dict(attrs).get("href",""),""])
        if tag=="a": self.current=[dict(attrs).get("href",""),""]
    def handle_data(self,data):
        if self.current is not None: self.current[1]+=data
    def handle_endtag(self,tag):
        if tag=="a" and self.current is not None: self.rows.append(self.current); self.current=None
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def fetch(url,cap):
    req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":"text/html,text/plain"})
    with urllib.request.build_opener(NoRedirect).open(req,timeout=12) as res:
        data=res.read(cap+1)
        if len(data)>cap: raise ValueError("response too large")
        return data.decode(res.headers.get_content_charset() or "utf-8","replace")
def normalize(text):
    return " ".join(re.findall(r"[a-zа-я0-9]+",text.lower().replace("ё","е")))
TOPIC=re.compile(r"бог|господ|христ|молит|поста?|церк|храм|исповед|причас|евангел|библи|писани|апостол|свят|грех|покая|прощ|вер[аыуеой]|духов|псалт|крещ|икон|спасен|милосерд|заповед|таинств|акафист|канон|благодат|ангел|священ",re.I)
PRIVATE=re.compile(r"\b(я|мне|меня|мой|моя|мо[иею]|мы|нас|наш[аи]?|муж|жена|дочь|сын|реб[её]нок)\b|суицид|самоубий|насили|изнасил|убий|болезн|диагноз|беремен|месячн|лечен|психиатр|телефон|[\w.+-]+@[\w.-]+|\d{5,}",re.I)
def eligible(title):
    return 16<=len(title)<=180 and title.endswith("?") and title.count("?")==1 and bool(TOPIC.search(title)) and not PRIVATE.search(title)
def save(p,data):
    temp=p.with_suffix(".next")
    with temp.open("w",encoding="utf-8") as f:json.dump(data,f,ensure_ascii=False,indent=2);f.write("\n");f.flush();os.fsync(f.fileno())
    os.chmod(temp,0o600);os.replace(temp,p)
def load(p,default):return json.loads(p.read_text()) if p.exists() else default
def main():
    ROOT.mkdir(mode=0o700,parents=True,exist_ok=True)
    state=ROOT/"questions.json"; queue=load(state,{"version":1,"items":[]})
    seen={x["id"] for x in queue["items"]}; norms={normalize(x["question"]) for x in queue["items"]}
    # Keep evaluation queries out of the training/draft queue.
    for p in Path("fixtures/evaluation").glob("*.json"):
        try:
            d=json.loads(p.read_text()); rows=d.get("cases",[]) if isinstance(d,dict) else []
            norms.update(normalize(x["query"]) for x in rows if isinstance(x,dict) and isinstance(x.get("query"),str))
        except (ValueError,TypeError): pass
    for line in Path("fixtures/evaluation/public-search-100.tsv").read_text().splitlines():
        norms.update(normalize(s) for s in line.split("\t") if "?" in s)
    for p in Path("fixtures/apologetics").glob("*.json"):
        d=json.loads(p.read_text())
        if isinstance(d,dict):
            for x in d.get("cases",[]):
                if isinstance(x,dict):norms.update(normalize(s) for s in [x.get("question",""),*x.get("aliases",[])] if isinstance(s,str))
    sources=json.loads(CONFIG.read_text())["sources"]; robots={}; counts={}; added=0
    cursors=load(ROOT/"source-cursors.json",{})
    for source in sources:
        base=source["url"]; host=source["host"]; count=0
        prefix=urllib.parse.urlsplit(base).path.rstrip("/")
        page=cursors.get(source["id"],1)
        url_page=base if page==1 else "https://"+host+prefix+"/page/"+str(page)+("/" if host=="azbyka.ru" else "")
        try:
            if host not in robots:
                rp=urllib.robotparser.RobotFileParser();rp.parse(fetch("https://"+host+"/robots.txt",200000).splitlines());robots[host]=rp
            rp=robots[host]
            if not rp.can_fetch(UA,url_page):counts[source["id"]]="ROBOTS_DENIED";continue
            pause=max(5,rp.crawl_delay(UA) or 0,rp.crawl_delay("*") or 0)
            if pause>30:counts[source["id"]]="CRAWL_DELAY_TOO_LONG";continue
            time.sleep(pause)
            parser=Anchors();parser.feed(fetch(url_page,2000000))
            next_pages=set()
            for href,_ in parser.rows:
                u=urllib.parse.urlsplit(urllib.parse.urljoin(url_page,href));m=re.fullmatch(re.escape(prefix)+r"/page/(\d+)/?",u.path)
                if u.scheme=="https" and u.netloc==host and m and int(m.group(1))==page+1:next_pages.add(page+1)
            for href,title in parser.rows:
                title=" ".join(title.split())
                u=urllib.parse.urlsplit(urllib.parse.urljoin(base,href))
                if u.scheme!="https" or u.netloc!=host or not re.fullmatch(source["pathPattern"],u.path):continue
                url=urllib.parse.urlunsplit(("https",host,u.path,"",""))
                if not rp.can_fetch(UA,url) or not eligible(title):continue
                norm=normalize(title); uid=hashlib.sha256(norm.encode()).hexdigest()[:24]
                if uid in seen or norm in norms:continue
                queue["items"].append({"id":uid,"question":title,"sourceUrl":url,"sourceId":source["id"],"status":"PENDING","attempts":0})
                seen.add(uid);norms.add(norm);count+=1;added+=1
                if count>=25 or added>=50:break
            counts[source["id"]]=count
            if count<25 and added<50:cursors[source["id"]]=page+1 if next_pages else 1
            if added>=50:break
        except Exception as e:counts[source["id"]]=type(e).__name__
    save(state,queue);save(ROOT/"source-cursors.json",cursors)
    print(json.dumps({"collected":added,"pending":sum(x["status"]=="PENDING" for x in queue["items"]),"sources":counts},ensure_ascii=False))
if __name__=="__main__":main()
