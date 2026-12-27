"""Dense Russian word vectors with IDF weighting for Scripture and patristic texts."""
from encoder import *
from navec import Navec
from collections import Counter
import re,math,functools

NAVEC="0a89ec8198d0ae9ee3bbb31bbf2c0115bf033e56a337b74d6ca1fe5623165446"
STOP=set("как или где что это про мне тебя тебе моя мой нужно надо можно для чтобы почему если когда быть такой это есть так при они него него его каким кто чем чему перед потому значит делать может чтобы какой каких одни теперь было ли все чем тот только мое ним откуда очень еще том нее там себе будет этом кого которого ему какой нибудь вот меня нас нам вас вам ваш уже сих тебе сам самих сей ибо лучше это".split())

def words(text):
    return [w for w in re.findall("[а-я]{3,}",text.lower().replace("ё","е")) if w not in STOP]

def model():
    return Navec.load(verified(ROOT/"navec.tar",NAVEC))

def encode(text,lookup,idf):
    vectors=[lookup(w)*idf.get(w,5) for w in dict.fromkeys(words(text)) if lookup(w) is not None]
    if not vectors:return np.zeros(300,dtype="f")
    v=np.sum(vectors,axis=0)
    return v/max(1e-8,np.linalg.norm(v))

def passages():
    data=json.loads(Path(verified(Path("fixtures/sources/synodal/synodal.json"),BIBLE)).read_text())
    for b in data["books"]:
        for ch in b["chapters"]:
            for v in ch["verses"]:
                yield f"{b['book']}.{ch['chapter']}.{v['number']}",v["text"]
    base=Path('fixtures/patristic')
    for work in ("feofan-1863","feofan-1881"):
        grants={r["sectionId"]:r for r in json.loads((base/work/"grants.json").read_text())["grants"]}
        for s in json.loads((base/work/"sections.json").read_text()):
            g=grants.get(s["id"])
            if not g or g["status"]!="PUBLIC_DOMAIN" or not all(g[k] for k in ("store","index","display","model")):continue
            if any(g[k]!=s[k] for k in ("sha256","url","author","work","edition")) or sha(s["text"].encode())!=g["sha256"]:raise ValueError("patristic identity")
            # Sliding word windows point back to the original section; no generated quote.
            tokens=s["text"].split()
            for k in range(0,len(tokens),65):
                yield s["id"]," ".join(tokens[k:k+85])
                if k+85>=len(tokens):break

def build():
    rows=list(passages())
    freq=Counter(w for _,s in rows for w in set(words(s)))
    idf={w:round(math.log((len(rows)+1)/(n+1))**0.72,4) for w,n in freq.items()}
    nav=model()
    lookup=functools.lru_cache(maxsize=60000)(nav.get)
    matrix=np.stack([encode(t,lookup,idf) for _,t in rows]).astype("f")
    ids=[k for k,_ in rows]
    if len(set(ids[:31169]))!=31169 or len(set(ids[31169:]))!=385:raise ValueError("coverage")
    print("records",len(ids),"distinct",len(set(ids)),"zero",int((np.linalg.norm(matrix,axis=1)==0).sum()))
    header=dict(model=NAVEC,bible=BIBLE,sha=sha(matrix.tobytes()),ids=ids,idf=idf)
    with (ROOT/"passages.tmp").open("wb") as stream:
        np.savez(stream,v=matrix,data=json.dumps(header,ensure_ascii=False))
    (ROOT/"passages.tmp").replace(ROOT/"passages.npz")

def read():
    with np.load(ROOT/"passages.npz",allow_pickle=False) as data:
        meta=json.loads(str(data["data"]))
        m=data["v"]
    if (meta["model"]!=NAVEC or meta["bible"]!=BIBLE or meta["sha"]!=sha(m.tobytes())
        or m.shape!=(len(meta["ids"]),300) or not np.isfinite(m).all()):raise ValueError("passage vectors")
    return meta["ids"],meta["idf"],m

if __name__=="__main__":build()
