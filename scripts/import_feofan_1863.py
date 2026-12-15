"""Import the explicitly PD-old Wikisource edition, pinned to its actual revision."""
import json,re,html,hashlib,urllib.request,urllib.parse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
REV=5661984
BASE="https://ru.wikisource.org"
URL=BASE+"/w/index.php?oldid="+str(REV)
WORK="Сборник слов и проповедей о православии с предостережениями от погрешений против него"
AUTHOR="Феофан Затворник"
EDITION="Русский оригинал, 1863; Викитека, редакция 5661984"
def sha(s):return hashlib.sha256(s.encode("utf-8")).hexdigest()
def plain(s):
    return html.unescape(re.sub(r"<[^>]*>","",s)).strip()
def fetch():
    url=BASE+"/w/api.php?"+urllib.parse.urlencode(dict(action="parse",oldid=REV,prop="text|revid|sections|wikitext",format="json",formatversion=2))
    req=urllib.request.Request(url,headers={"User-Agent":"SymphonyResearch/1.0 (bibliographic research; Peerivo/symphony)"})
    with urllib.request.urlopen(req,timeout=20) as f:
        raw=f.read(3000001)
    if len(raw)>3000000:raise ValueError("response too large")
    x=json.loads(raw)["parse"]
    if x["revid"]!=REV or not re.search(r"ЛИЦЕНЗИЯ\s*=\s*PD-old",x["wikitext"]) or not re.search(r"ДАТАПУБЛИКАЦИИ\s*=\s*1863",x["wikitext"]):raise ValueError("edition/license mismatch")
    return x
def extract(x):
    s=x["text"]
    heads=list(re.finditer(r'<h3 id="([^"]+)">(.*?)</h3>',s,re.S))
    if len(heads)!=34 or len(x["sections"])!=34:raise ValueError("unexpected headings")
    sections=[];grants=[]
    for i,h in enumerate(heads[1:],1):
        title=plain(h.group(2))
        if not re.match(str(i)+r"\s*\.",title):raise ValueError("section numbering")
        end=heads[i+1].start() if i+1<len(heads) else len(s)
        body=s[h.end():end]
        paras=[plain(p) for p in re.findall(r"<p(?:\s[^>]*)?>(.*?)</p>",body,re.S)]
        paras=[p for p in paras if p]
        if len(paras)<2:raise ValueError("missing paragraph")
        text="\n\n".join(paras)
        anchor=html.unescape(h.group(1))
        url=URL+"#"+urllib.parse.quote(anchor)
        row=dict(id="feofan1863-"+str(i).zfill(2),author=AUTHOR,work=WORK,edition=EDITION,url=url,locator=title,text=text,sha256=sha(text),references=[],paragraphCount=len(paras),referenceStatus="PENDING_EXTRACTION")
        sections.append(row)
        grants.append({k:row[k] for k in ["author","work","edition","url","sha256"]}|dict(sectionId=row["id"],status="PUBLIC_DOMAIN",store=True,index=True,display=True,model=True,evidenceUrl=URL,reviewNote="Original Russian work dated 1863, author died 1894; explicit PD-old on pinned Wikisource revision. Preserve attribution to Wikisource contributors and CC BY-SA 4.0 for any protected editorial contributions. No claim of scan collation."))
    return sections,grants
def main():
    x=fetch();sections,grants=extract(x)
    out=ROOT/"fixtures/patristic/feofan-1863"
    out.mkdir(parents=True,exist_ok=False)
    for name,value in [("sections.json",sections),("grants.json",{"version":1,"grants":grants}),("source.json",{"source":URL,"revision":REV,"work":WORK,"author":AUTHOR,"edition":EDITION,"declaredLicense":"PD-old","editorialContributionsLicense":"CC BY-SA 4.0","historyUrl":BASE+"/w/index.php?title="+urllib.parse.quote(x["title"].replace(" ","_"))+"&action=history","sourceHtmlSha256":sha(x["text"]),"wikitextSha256":sha(x["wikitext"]),"sections":len(sections),"paragraphs":sum(r["paragraphCount"] for r in sections),"characters":sum(len(r["text"]) for r in sections),"scope":"All 33 numbered sermons; headings stored as locators; table of contents and site navigation excluded. Plain-text transcription, not verified against original scan."})]:
        (out/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("imported",len(sections),"sermons",sum(r["paragraphCount"] for r in sections),"paragraphs",sum(len(r["text"]) for r in sections),"chars")
if __name__=="__main__":main()
