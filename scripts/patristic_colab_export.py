"""Single E5 model load for two historical works and question delta; run on Colab."""
import json,hashlib,sys,pathlib,numpy as np,torch,zipfile
from sentence_transformers import SentenceTransformer
from google.colab import files
ROOT=pathlib.Path('/content/symphony-patristic-20261215')
sys.path.insert(0,str(ROOT/'scripts'))
from prepare_patristic_corpus import prepare,MODEL,REV,sha
assert torch.cuda.is_available(), "Выберите GPU T4"
read=lambda rel:json.loads((ROOT/rel).read_text(encoding="utf-8"))
sections=[];grants=[]
for work in ["feofan-1863","feofan-1881"]:
    sections+=read("fixtures/patristic/"+work+"/sections.json")
    grants+=read("fixtures/patristic/"+work+"/grants.json")["grants"]
registry=read("experiments/results/patristic-corpus-registry-20261215.json")
refs={}
for x in registry["citations"]:refs.setdefault(x["sectionId"],set()).update(x["references"])
for s in sections:s["references"]=sorted(refs.get(s["id"],set()))
assert len(sections)==385
model=SentenceTransformer(MODEL,revision=REV,device="cuda",trust_remote_code=False,model_kwargs={"use_safetensors":True})
model.max_seq_length=512
model.float();model.eval()
assert model.tokenizer.is_fast
rows,blocked=prepare(sections,grants,model.tokenizer)
assert not blocked and len(rows)>=385
def encode(texts):
    v=model.encode(texts,batch_size=16,normalize_embeddings=True,convert_to_numpy=True,show_progress_bar=True).astype("<f4")
    assert v.shape==(len(texts),768) and np.isfinite(v).all() and np.allclose(np.linalg.norm(v,axis=1),1,atol=.0001)
    return v
dumps=lambda x:json.dumps(x,ensure_ascii=False,separators=(",",":"))
bsha=lambda b:hashlib.sha256(b).hexdigest()
raw=dumps(rows);parents=dumps(sections)
v=encode(["passage: "+r["text"] for r in rows])
manifest=dict(version=1,modelId=MODEL,revision=REV,dimensions=768,prefix="passage: ",maxTokens=384,overlapTokens=32,count=len(rows),sections=len(sections),rowsSha256=sha(raw),parentsSha256=sha(parents),reviewStatus="DRAFT",blocked=[],vectorsSha256=bsha(v.tobytes()),dtype="float32-le")
docs=[[c["id"],q] for c in read("fixtures/apologetics/practical-answers-extension-v1.json")["cases"] for q in [c["question"],*c["aliases"]]]
assert len(docs)==60
delta=encode(["passage: "+q for _,q in docs])
dm=dict(version=1,modelId=MODEL,revision=REV,dimensions=768,passagePrefix="passage: ",queryPrefix="query: ",maxSeqLength=512,normalization="l2",dtype="float32",catalogSha256=sha(dumps(docs)),count=len(docs),vectorsSha256=bsha(delta.tobytes()))

cases=read("fixtures/evaluation/patristic-retrieval-v1.json")["cases"]
qv=encode(["query: "+c["query"] for c in cases])
report=[]
for c,q in zip(cases,qv):
    scores=v@q;seen=set();top=[]
    for i in sorted(range(len(rows)),key=lambda i:(-float(scores[i]),rows[i]["id"])):
        parent=rows[i]["parent"]
        if parent in seen:continue
        seen.add(parent);top.append(dict(parent=parent,id=rows[i]["id"],score=float(scores[i])))
        if len(top)==5:break
    report.append(dict(**c,top=top))
positive=[r for r in report if r["expected"]]
summary=dict(positive=len(positive),hit1=sum(r["top"][0]["parent"] in r["expected"] for r in positive),hit5=sum(any(x["parent"] in r["expected"] for x in r["top"]) for r in positive))
out=pathlib.Path("/content/symphony-patristic-e5-bundle.zip")
data={"patristic/manifest.json":dumps(manifest),"patristic/fragments.json":raw,"patristic/sections.json":parents,"patristic/vectors.f32":v.tobytes(),"delta/manifest.json":dumps(dm),"delta/vectors.f32":delta.tobytes(),"evaluation/queries.f32":qv.tobytes(),"evaluation/report.json":dumps(dict(version=1,method="Authored development cases; not independent",queryVectorsSha256=bsha(qv.tobytes()),summary=summary,rows=report))}
with zipfile.ZipFile(out,"w",compression=zipfile.ZIP_DEFLATED) as z:
    for name,value in data.items():z.writestr(name,value)
print("Результат:",summary,"фрагментов:",len(rows),"байт:",out.stat().st_size)
files.download(str(out))
