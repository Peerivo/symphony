"""Index editorial questions and public headings with validated citations. No answer strings exported."""
from encoder import *
import re,sys
def key(q):
    return sha(" ".join(re.findall("[а-яa-z0-9]+",q.lower().replace("ё","е"))).encode())

def catalogue():
    base=Path("fixtures/apologetics")
    aliases=json.loads((base/"question-aliases-v1.json").read_text())
    for name in ("disputed-passages","practical-answers","practical-answers-extension","reviewed-question-drafts"):
        for x in json.loads((base/(name+"-v1.json")).read_text())["cases"]:
            if name=="reviewed-question-drafts" and x.get("reviewStatus")!="DRAFT":continue
            for q in [x["question"],*x.get("aliases",aliases.get(x["id"],[]))]:
                yield q,{"key":key(q),"editorial":x["id"]}
    state=Path(os.environ.get("SYMPHONY_WORKER_STATE","/var/lib/peerivo/symphony-worker"))
    for x in json.loads((state/"questions.json").read_text())["items"]:
        if x["status"]!="DRAFT" or not x.get("plan"):continue
        cited={c["id"][8:] for c in x.get("citations",[]) if c["id"].startswith("synodal:")}
        refs=list(dict.fromkeys(r for r in x["plan"]["references"] if r in cited))
        if refs:
            q=x["question"]
            yield q,{"key":key(q),"refs":refs[:6]}

def refresh():
    old={}
    if (ROOT/"questions.npz").exists():
        rows,matrix=load("questions")
        old={r["key"]:v for r,v in zip(rows,matrix)}
    rows={}
    texts={}
    for q,r in catalogue():
        rows.setdefault(r["key"],r)
        if r["key"] not in old:texts[r["key"]]="query: "+q
    if texts:
        encoder=Encoder()
        new=encoder.bulk(list(texts.values()))
        old.update(zip(texts,new))
    if not rows:raise ValueError("empty catalogue")
    save("questions",list(rows.values()),np.stack([old[k] for k in rows]))
    print("questions",len(rows),"new",len(texts))
if __name__=="__main__":refresh()
