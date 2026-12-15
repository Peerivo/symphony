"""Pinned public-domain Russian work; exclude editorial introduction and notes apparatus."""
import json,re,html,urllib.request,urllib.parse
from pathlib import Path
from import_feofan_1863 import sha
ROOT=Path(__file__).resolve().parents[1]
REV=5836161
URL="https://ru.wikisource.org/w/index.php?oldid="+str(REV)
WORK="Мысли на каждый день года по церковным чтениям из Слова Божия"
AUTHOR="Феофан Затворник"
EDITION="Русский оригинал, издание 1881; Викитека, редакция 5836161"
def plain(s):return html.unescape(re.sub(r"<[^>]*>","",s)).strip()
def main():
    u="https://ru.wikisource.org/w/api.php?"+urllib.parse.urlencode(dict(action="parse",oldid=REV,prop="text|revid|sections|wikitext",format="json",formatversion=2))
    with urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"SymphonyResearch/1.0 (bibliographic research; Peerivo/symphony)"}),timeout=20) as f:raw=f.read(5000001)
    if len(raw)>5000000:raise ValueError("source size")
    x=json.loads(raw)["parse"]
    assert x["revid"]==REV and re.search(r"ЛИЦЕНЗИЯ\s*=\s*PD-old",x["wikitext"]) and re.search(r"ДАТАПУБЛИКАЦИИ\s*=\s*1881",x["wikitext"])
    s=x["text"];heads=list(re.finditer(r'<h3 id="([^"]+)">(.*?)</h3>',s,re.S))
    assert len(heads)==676 and "От" in plain(heads[1][2]) and "редакции" in plain(heads[1][2])
    sections=[];grants=[];day="";empty=[]
    for i,h in enumerate(heads[4:],4):
        title=plain(h[2]);reading=title if title.startswith("(") else ""
        if not reading:day=title
        body=s[h.end():heads[i+1].start() if i+1<len(heads) else len(s)]
        paras=[p for p in (plain(t) for t in re.findall(r"<p(?:\s[^>]*)?>(.*?)</p>",body,re.S)) if p]
        if not paras:
            if reading:empty.append(title)
            continue
        text="\n\n".join(paras)
        row=dict(id="feofan1881-"+str(i+1).zfill(3),author=AUTHOR,work=WORK,edition=EDITION,url=URL+"#"+urllib.parse.quote(html.unescape(h[1])),locator=day+(" "+reading if reading else ""),text=text,sha256=sha(text),references=[],paragraphCount=len(paras),referenceStatus="PENDING_EXTRACTION",readingHeading=reading)
        sections.append(row)
        grants.append({k:row[k] for k in ["author","work","edition","url","sha256"]}|dict(sectionId=row["id"],status="PUBLIC_DOMAIN",store=True,index=True,display=True,model=True,evidenceUrl=URL,reviewNote="Original Russian historical text; explicit PD-old on pinned revision. Author died 1894. Editorial introduction excluded. Attribute Wikisource; protected editorial contributions CC BY-SA 4.0. Not scan-collated."))
    assert len(sections)==352 and len(empty)==1
    out=ROOT/"fixtures/patristic/feofan-1881";out.mkdir(parents=True,exist_ok=False)
    for name,obj in [("sections.json",sections),("grants.json",{"version":1,"grants":grants}),("source.json",dict(source=URL,revision=REV,work=WORK,author=AUTHOR,edition=EDITION,declaredLicense="PD-old",editorialContributionsLicense="CC BY-SA 4.0",historyUrl="https://ru.wikisource.org/w/index.php?title="+urllib.parse.quote(x["title"].replace(" ","_"))+"&action=history",sourceHtmlSha256=sha(s),wikitextSha256=sha(x["wikitext"]),sections=len(sections),paragraphs=sum(r["paragraphCount"] for r in sections),characters=sum(len(r["text"]) for r in sections),emptyReadingHeadings=empty,scope="All nonempty author body sections after introduction; headings kept; editorial introduction and notes apparatus excluded; inline note markers retained; not scan-collated."))]:
        (out/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("imported",len(sections),sum(r["paragraphCount"] for r in sections),sum(len(r["text"]) for r in sections),"empty reading",empty)
if __name__=="__main__":main()
