"""Prepare authorized historical text sections for E5-base; never fetch or publish text."""
import argparse,hashlib,json,re,bisect
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
MODEL="intfloat/multilingual-e5-base"
REV="d128750597153bb5987e10b1c3493a34e5a4502a"
def sha(s):return hashlib.sha256(s.encode("utf-8")).hexdigest()
def valid_url(s):
    try:
        u=urlsplit(s)
        return u.scheme=="https" and bool(u.hostname) and not u.username and not u.password
    except (ValueError,TypeError):return False
def authorized(section,grants):
    if not isinstance(section,dict):return False
    required=["id","author","work","edition","url","locator","text","sha256"]
    if any(not isinstance(section.get(k),str) or not section[k].strip() for k in required):return False
    if not valid_url(section["url"]) or sha(section["text"])!=section["sha256"]:return False
    return any(g.get("status") in ("PUBLIC_DOMAIN","LICENSED","PERMISSION_GRANTED") and g.get("store") is True and g.get("index") is True and g.get("sectionId")==section["id"] and g.get("author")==section["author"] and g.get("work")==section["work"] and g.get("edition")==section["edition"] and g.get("url")==section["url"] and g.get("sha256")==section["sha256"] and valid_url(g.get("evidenceUrl")) and isinstance(g.get("reviewNote"),str) and g["reviewNote"].strip() for g in grants)
def chunk(text,offsets,count,maximum=384,overlap=32):
    """Preserve exact character intervals, favor paragraph breaks, count actual model input."""
    starts=sorted(set(a for a,b in offsets if b>a))
    if not starts:raise ValueError("empty tokenization")
    boundaries=[0]+[s for s in starts if 0<s<len(text)]+[len(text)]
    paragraphs=[m.end() for m in re.finditer(r"\n[ \t]*\n+",text)]
    pos=0;rows=[]
    while pos<len(boundaries)-1:
        last=min(pos+maximum-4,len(boundaries)-1)
        if last<=pos:raise ValueError("invalid maximum")
        # Prefer paragraph boundaries near the end of the window.
        near=[bisect.bisect_left(boundaries,p) for p in paragraphs if boundaries[pos]<p<=boundaries[last]]
        near=[i for i in near if pos+maximum//2<=i<=last]
        if near:last=near[-1]
        while last>pos and count("passage: "+text[boundaries[pos]:boundaries[last]])>maximum:last-=1
        if last<=pos:raise ValueError("tokenization cannot fit")
        a,b=boundaries[pos],boundaries[last]
        fragment=text[a:b]
        if not fragment.strip():raise ValueError("empty fragment")
        rows.append(dict(start=a,end=b,text=fragment,sha256=sha(fragment),tokens=count("passage: "+fragment)))
        if last==len(boundaries)-1:break
        pos=max(pos+1,last-overlap)
    assert rows[0]["start"]==0 and rows[-1]["end"]==len(text)
    assert all(a["end"]>=b["start"] for a,b in zip(rows,rows[1:]))
    return rows
def prepare(sections,grants,tokenizer):
    if len({s["id"] for s in sections})!=len(sections):raise ValueError("duplicate section")
    rows=[];blocked=[]
    for s in sections:
        if not authorized(s,grants):blocked.append(s["id"]);continue
        text=s["text"]
        grant=next(g for g in grants if authorized(s,[g]))
        offsets=tokenizer(text,add_special_tokens=False,truncation=False,return_offsets_mapping=True)["offset_mapping"]
        def count(t):return len(tokenizer(t,add_special_tokens=True,truncation=False)["input_ids"])
        for c in chunk(text,offsets,count):
            rows.append({**c,"id":s["id"]+":"+str(c["start"])+":"+str(c["end"]),"parent":s["id"],"parentSha256":s["sha256"],"author":s["author"],"work":s["work"],"edition":s["edition"],"url":s["url"],"locator":s["locator"],"references":s.get("references",[]),"reviewStatus":"DRAFT","displayAllowed":grant.get("display") is True,"modelAllowed":grant.get("model") is True,"rightsEvidence":grant["evidenceUrl"]})
    return rows,blocked

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--sections",type=Path,required=True,help="Local JSON array of sourced, exact text sections")
    p.add_argument("--grants",type=Path,default=ROOT/"fixtures/sources/patristic-editions-v1.json")
    p.add_argument("--out",type=Path,help="New output directory; absent means plan only")
    a=p.parse_args()
    sections=json.loads(a.sections.read_text())
    grants=json.loads(a.grants.read_text())["grants"]
    if not isinstance(sections,list) or any(not isinstance(s,dict) or not isinstance(s.get("id"),str) for s in sections):raise ValueError("invalid sections")
    if len({s["id"] for s in sections})!=len(sections):raise ValueError("duplicate sections")
    accepted=[s for s in sections if authorized(s,grants)]
    blocked=[s["id"] for s in sections if not authorized(s,grants)]
    print(json.dumps({"sections":len(sections),"accepted":len(accepted),"blocked":blocked,"mode":"PREPARE" if a.out else "PLAN_ONLY"},ensure_ascii=False))
    if not a.out or not accepted:return
    if a.out.exists():raise ValueError("output must not exist")
    from transformers import AutoTokenizer
    tokenizer=AutoTokenizer.from_pretrained(MODEL,revision=REV,use_fast=True,trust_remote_code=False)
    if not tokenizer.is_fast:raise ValueError("fast tokenizer required for offsets")
    rows,rejected=prepare(sections,grants,tokenizer)
    assert rejected==blocked
    payload=json.dumps(rows,ensure_ascii=False,separators=(",",":"))
    parents=json.dumps(accepted,ensure_ascii=False,separators=(",",":"))
    manifest={"version":1,"modelId":MODEL,"revision":REV,"dimensions":768,"prefix":"passage: ","maxTokens":384,"overlapTokens":32,"count":len(rows),"sections":len(accepted),"rowsSha256":sha(payload),"parentsSha256":sha(parents),"reviewStatus":"DRAFT","blocked":blocked}
    a.out.mkdir()
    (a.out/"fragments.json").write_text(payload,encoding="utf-8")
    (a.out/"sections.json").write_text(parents,encoding="utf-8")
    (a.out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(manifest,ensure_ascii=False))
if __name__=="__main__":main()
