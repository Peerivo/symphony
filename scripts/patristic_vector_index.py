"""Offline E5-base index. Preserve exact edition/section identity; no automatic publication."""
import argparse,hashlib,json
from pathlib import Path
from prepare_patristic_corpus import MODEL,REV,sha,authorized
ROOT=Path(__file__).resolve().parents[1]
def file_sha(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""):h.update(block)
    return h.hexdigest()
def read_prepared(directory,grants):
    m=json.loads((directory/"manifest.json").read_text())
    raw=(directory/"fragments.json").read_text(encoding="utf-8")
    parents_raw=(directory/"sections.json").read_text(encoding="utf-8")
    if m["modelId"]!=MODEL or m["revision"]!=REV or m["dimensions"]!=768 or m["rowsSha256"]!=sha(raw) or m["parentsSha256"]!=sha(parents_raw):raise ValueError("manifest mismatch")
    rows=json.loads(raw);parents=json.loads(parents_raw);by={s["id"]:s for s in parents}
    if len(by)!=len(parents) or len(rows)!=m["count"] or len(parents)!=m["sections"] or len({r["id"] for r in rows})!=len(rows):raise ValueError("row mismatch")
    for s in parents:
        if not authorized(s,grants):raise ValueError("rights not granted")
    for r in rows:
        s=by[r["parent"]]
        a,b=r["start"],r["end"]
        g=next(g for g in grants if authorized(s,[g]))
        if not 0<=a<b<=len(s["text"]) or r["text"]!=s["text"][a:b] or r["sha256"]!=sha(r["text"]) or r["parentSha256"]!=s["sha256"] or any(r[k]!=s[k] for k in ["author","work","edition","url","locator"]) or r["references"]!=s.get("references",[]) or r["tokens"]>384 or r["reviewStatus"]!="DRAFT" or r["displayAllowed"]!=(g.get("display") is True) or r["modelAllowed"]!=(g.get("model") is True) or r["rightsEvidence"]!=g["evidenceUrl"]:raise ValueError("fragment mismatch")
    return m,rows
def rank(rows,vectors,query,limit=12):
    import numpy as np
    if vectors.shape!=(len(rows),768) or query.shape!=(768,) or not np.isfinite(query).all() or abs(float(np.linalg.norm(query))-1)>.0001:raise ValueError("invalid vectors")
    scores=[]
    for i in range(0,len(rows),4096):
        block=vectors[i:i+4096]
        if not np.isfinite(block).all() or not np.allclose(np.linalg.norm(block,axis=1),1,atol=.0001):raise ValueError("invalid index norm")
        scores.extend(float(x) for x in block@query)
    out=[];seen=set()
    for i in sorted(range(len(rows)),key=lambda i:(-scores[i],rows[i]["id"])):
        r=rows[i]
        # One strongest hit per section; exact parent retained for expansion.
        if r["parent"] in seen:continue
        seen.add(r["parent"])
        out.append({k:r[k] for k in ["id","parent","author","work","edition","url","locator","references","start","end","sha256","reviewStatus"]}|{"score":scores[i],"text":r["text"] if r["displayAllowed"] else None,"modelEligible":r["modelAllowed"],"mode":"DRAFT_CANDIDATE"})
        if len(out)>=limit:break
    return out

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--prepared",type=Path,required=True)
    p.add_argument("--grants",type=Path,default=ROOT/"fixtures/sources/patristic-editions-v1.json")
    p.add_argument("--encode",type=Path,help="New vector index directory; run on approved CPU/GPU")
    p.add_argument("--index",type=Path)
    p.add_argument("--query",type=Path,help="JSON normalized E5-base query embedding")
    p.add_argument("--device",choices=["cpu","cuda"],default="cpu")
    a=p.parse_args()
    grants=json.loads(a.grants.read_text())["grants"]
    m,rows=read_prepared(a.prepared,grants)
    if a.encode:
        if a.encode.exists() or not rows:raise ValueError("new nonempty index required")
        import numpy as np
        from sentence_transformers import SentenceTransformer
        model=SentenceTransformer(MODEL,revision=REV,device=a.device,trust_remote_code=False,model_kwargs={"use_safetensors":True})
        model.max_seq_length=512
        model.float();model.eval()
        # Explicitly bounded batches; never load the whole vector matrix on GPU.
        a.encode.mkdir()
        path=a.encode/"vectors.f32"
        with path.open("xb") as f:
            for i in range(0,len(rows),128):
                texts=["passage: "+r["text"] for r in rows[i:i+128]]
                if any(len(model.tokenizer(t,add_special_tokens=True,truncation=False)["input_ids"])>384 for t in texts):raise ValueError("token budget")
                v=model.encode(texts,batch_size=16,normalize_embeddings=True,convert_to_numpy=True,show_progress_bar=False).astype("<f4")
                if v.shape!=(len(texts),768) or not np.isfinite(v).all() or not np.allclose(np.linalg.norm(v,axis=1),1,atol=.0001):raise ValueError("embedding output")
                f.write(v.tobytes())
        digest=file_sha(path)
        manifest={**m,"vectorsSha256":digest,"dtype":"float32-le"}
        (a.encode/"manifest.json").write_text(json.dumps(manifest,indent=2))
        print(json.dumps(manifest));return
    if a.index or a.query:
        if not a.index or not a.query:raise ValueError("index and query required")
        import numpy as np
        v=json.loads((a.index/"manifest.json").read_text())
        if any(v[k]!=m[k] for k in ["rowsSha256","parentsSha256","modelId","revision","dimensions","count"]) or v["dtype"]!="float32-le":raise ValueError("index mismatch")
        path=a.index/"vectors.f32"
        if path.stat().st_size!=len(rows)*768*4:raise ValueError("index size")
        if file_sha(path)!=v["vectorsSha256"]:raise ValueError("index checksum")
        q=json.loads(a.query.read_text())
        if q["modelId"]!=MODEL or q["revision"]!=REV or q["queryPrefix"]!="query: ":raise ValueError("query encoder mismatch")
        print(json.dumps(rank(rows,np.memmap(path,dtype="<f4",mode="r",shape=(len(rows),768)),np.array(q["vector"],dtype=np.float32)),ensure_ascii=False,indent=2));return
    print(json.dumps({"validatedFragments":len(rows),"mode":"PLAN_ONLY","reviewStatus":"DRAFT"}))
if __name__=="__main__":main()
