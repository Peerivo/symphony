"""Validate a Colab export against pinned local texts, without weights or NumPy."""
import argparse,hashlib,json,math,struct,tempfile,zipfile
from pathlib import Path
from patristic_vector_index import read_prepared
ROOT=Path(__file__).resolve().parents[1]
NAMES={"patristic/manifest.json","patristic/fragments.json","patristic/sections.json","patristic/vectors.f32","delta/manifest.json","delta/vectors.f32","evaluation/queries.f32","evaluation/report.json"}
def sha(b):return hashlib.sha256(b).hexdigest()
def vectors(raw,count,digest):
    if len(raw)!=count*768*4 or sha(raw)!=digest:raise ValueError("vector size/hash")
    result=list(struct.iter_unpack("<768f",raw))
    for v in result:
        if not all(map(math.isfinite,v)) or abs(math.fsum(x*x for x in v)-1)>.0002:raise ValueError("vector norm")
    return result
def load(rel):return json.loads((ROOT/rel).read_text(encoding="utf-8"))
def validate(file):
    with zipfile.ZipFile(file) as z:
        infos=z.infolist()
        if len(infos)!=len(NAMES) or {i.filename for i in infos}!=NAMES or sum(i.file_size for i in infos)>50_000_000:raise ValueError("unexpected archive")
        data={i.filename:z.read(i) for i in infos}
    sections=[];grants=[]
    for work in ["feofan-1863","feofan-1881"]:
        sections+=load("fixtures/patristic/"+work+"/sections.json")
        grants+=load("fixtures/patristic/"+work+"/grants.json")["grants"]
    refs={}
    for x in load("experiments/results/patristic-corpus-registry-20261215.json")["citations"]:refs.setdefault(x["sectionId"],set()).update(x["references"])
    for s in sections:s["references"]=sorted(refs.get(s["id"],set()))
    if json.loads(data["patristic/sections.json"])!=sections:raise ValueError("source text/order mismatch")
    with tempfile.TemporaryDirectory() as t:
        p=Path(t)
        for f in ["manifest.json","fragments.json","sections.json"]:(p/f).write_bytes(data["patristic/"+f])
        m,rows=read_prepared(p,grants)
    if m["count"]>10000 or m["dtype"]!="float32-le" or m["maxTokens"]!=384 or m["overlapTokens"]!=32 or m["prefix"]!="passage: ":raise ValueError("index configuration")
    spans={}
    for r in rows:spans.setdefault(r["parent"],[]).append((r["start"],r["end"]))
    for s in sections:
        a=sorted(spans.get(s["id"],[]))
        if not a or a[0][0]!=0 or a[-1][1]!=len(s["text"]) or any(x[1]<y[0] for x,y in zip(a,a[1:])):raise ValueError("incomplete text coverage")
    vs=vectors(data["patristic/vectors.f32"],len(rows),m["vectorsSha256"])
    docs=[[c["id"],q] for c in load("fixtures/apologetics/practical-answers-extension-v1.json")["cases"] for q in [c["question"],*c["aliases"]]]
    dm=json.loads(data["delta/manifest.json"])
    if dm["modelId"]!=m["modelId"] or dm["revision"]!=m["revision"] or dm["dimensions"]!=768 or dm["count"]!=len(docs) or dm["catalogSha256"]!=sha(json.dumps(docs,ensure_ascii=False,separators=(",",":")).encode()) or dm["passagePrefix"]!="passage: " or dm["queryPrefix"]!="query: " or dm["maxSeqLength"]!=512 or dm["normalization"]!="l2" or dm["dtype"]!="float32":raise ValueError("delta mismatch")
    vectors(data["delta/vectors.f32"],len(docs),dm["vectorsSha256"])

    cases=load("fixtures/evaluation/patristic-retrieval-v1.json")["cases"]
    report=json.loads(data["evaluation/report.json"])
    qs=vectors(data["evaluation/queries.f32"],len(cases),report["queryVectorsSha256"])
    if len(report["rows"])!=len(cases):raise ValueError("evaluation count")
    replay=[]
    for c,q,claimed in zip(cases,qs,report["rows"]):
        if any(claimed[k]!=c[k] for k in ["id","query","expected"]):raise ValueError("evaluation identity")
        scores=[math.fsum(a*b for a,b in zip(v,q)) for v in vs]
        seen=set();top=[]
        for i in sorted(range(len(rows)),key=lambda i:(-scores[i],rows[i]["id"])):
            parent=rows[i]["parent"]
            if parent in seen:continue
            seen.add(parent);top.append(dict(parent=parent,id=rows[i]["id"],score=scores[i]))
            if len(top)==5:break
        # Float32 GPU dot products may differ slightly; do not silently equate different ranks.
        exact_order=[x["id"] for x in top]==[x["id"] for x in claimed["top"]]
        for x in claimed["top"]:
            matches=[i for i,r in enumerate(rows) if r["id"]==x["id"] and r["parent"]==x["parent"]]
            if len(matches)!=1 or not math.isfinite(x["score"]) or abs(scores[matches[0]]-x["score"])>0.0001:raise ValueError("evaluation score mismatch")
        if not exact_order:raise ValueError("ranking mismatch; review floating point ties")
        replay.append(dict(**c,top=top))
    positives=[r for r in replay if r["expected"]]
    summary=dict(positive=len(positives),hit1=sum(r["top"][0]["parent"] in r["expected"] for r in positives),hit5=sum(any(x["parent"] in r["expected"] for x in r["top"]) for r in positives))
    if summary!=report["summary"]:raise ValueError("evaluation summary mismatch")
    return {"status":"VERIFIED","sections":len(sections),"fragments":len(rows),"deltaFormulations":len(docs),"summary":summary,"rows":replay},data
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("file",type=Path);p.add_argument("--out",type=Path)
    a=p.parse_args()
    result,data=validate(a.file)
    if a.out:
        a.out.mkdir(exist_ok=False)
        for name,value in data.items():
            dest=a.out/name;dest.parent.mkdir(exist_ok=True,parents=True);dest.write_bytes(value)
    print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=="__main__":main()
