"""Compare pretrained question encoders, calibrating on old questions only."""
import json, hashlib, time, gc
from pathlib import Path
from embedding_benchmark import MODELS, SAFE_REVISIONS, encode
REVISIONS = {**SAFE_REVISIONS, "e5-base":"d128750597153bb5987e10b1c3493a34e5a4502a"}
def load(root):
    paths=["fixtures/apologetics/disputed-passages-v1.json","fixtures/apologetics/practical-answers-v1.json","fixtures/apologetics/question-aliases-v1.json","fixtures/evaluation/known-answer-paraphrases-v1.json","fixtures/evaluation/known-question-challenge-v2.json"]
    raw=[(root/p).read_bytes() for p in paths]
    a,p,aliases,cal,test=map(json.loads,raw)
    cards=[(c["id"],[c["question"],*aliases[c["id"]]]) for c in a["cases"]]+[(c["id"],[c["question"],*c["aliases"]]) for c in p["cases"]]
    docs=[(i,q) for i,qs in cards for q in qs]
    assert len(cards)==38 and len(docs)==114 and len(test["cases"])==50
    ids={i for i,_ in cards}
    assert all(c["expected"] is None or c["expected"] in ids for c in cal["cases"]+test["cases"])
    assert not set(q for _,q in docs)&{c["query"] for c in test["cases"]}
    return docs,cal["cases"],test["cases"],dict(zip(paths,[hashlib.sha256(x).hexdigest() for x in raw]))
def evaluate(rows,threshold,margin):
    positives=sum(r["expected"] is not None for r in rows)
    negatives=len(rows)-positives
    accepted=[r for r in rows if r["score"]>=threshold and r["margin"]>=margin]
    correct=sum(r["expected"]==r["top"][0] for r in accepted)
    return dict(count=len(rows),positives=positives,negatives=negatives,hit1=sum(r["expected"]==r["top"][0] for r in rows),hit3=sum(r["expected"] in r["top"][:3] for r in rows),accepted=len(accepted),correct=correct,wrongAccepted=len(accepted)-correct,negativeAccepted=sum(r["expected"] is None for r in accepted),precision=correct/len(accepted) if accepted else None,positiveRecall=correct/positives if positives else None)
def calibrate(rows):
    options=[]
    for threshold in [0,.5,.6,.7,.75,.8,.85,.9,.95,1.01]:
        for margin in [0,.01,.02,.03,.05,.08,.1,.15]:
            m=evaluate(rows,threshold,margin)
            if not m["wrongAccepted"]:options.append((m["correct"],threshold,margin))
    _,t,m=max(options)
    return t,m

def run(root,output,device="cuda"):
    import numpy as np
    import torch
    from sentence_transformers import SentenceTransformer
    docs,cal,test,hashes=load(root)
    result={"version":1,"method":"38 known cards; 114 formulations. Previous authored calibration 31; fresh authored challenge 50. Dense similarity only; not independent assessment.","hashes":hashes,"models":{},"failures":{}}
    for key in ["e5-base","bge-m3"]:
        try:
            model_id,dim,dp,qp=MODELS[key]
            t=time.perf_counter()
            model=SentenceTransformer(model_id,revision=REVISIONS[key],device=device,trust_remote_code=False,model_kwargs={"use_safetensors":True})
            model.max_seq_length=512
            model.float();model.eval()
            load_sec=time.perf_counter()-t
            t=time.perf_counter()
            vec=encode(model,[dp+q for _,q in docs],16)
            qvec=encode(model,[qp+c["query"] for c in cal+test],16)
            seconds=time.perf_counter()-t
            assert vec.shape==(len(docs),dim)
            rows=[]
            for c,scores in zip(cal+test,qvec@vec.T):
                scores_by_card={}
                for (i,_),s in zip(docs,scores):scores_by_card[i]=max(scores_by_card.get(i,-2),float(s))
                rank=sorted(scores_by_card,key=lambda i:(-scores_by_card[i],i))
                rows.append(dict(query=c["query"],expected=c["expected"],top=rank[:5],score=scores_by_card[rank[0]],margin=scores_by_card[rank[0]]-scores_by_card[rank[1]]))
            calibration,challenge=rows[:len(cal)],rows[len(cal):]
            threshold,margin=calibrate(calibration)
            result["models"][key]=dict(revision=REVISIONS[key],dimensions=dim,loadSeconds=load_sec,encodeSeconds=seconds,threshold=threshold,margin=margin,calibration=evaluate(calibration,threshold,margin),challenge=evaluate(challenge,threshold,margin),rows=rows)
            print(key,result["models"][key]["challenge"],flush=True)
            del model,vec,qvec
        except Exception as e:
            result["failures"][key]=type(e).__name__+": "+str(e)[:500]
            print(key,result["failures"][key],flush=True)
        finally:
            gc.collect()
            if torch.cuda.is_available():torch.cuda.empty_cache()
    result["status"]="PARTIAL" if result["failures"] else "COMPLETE"
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2))
    return result
if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser();p.add_argument("--root",type=Path,required=True);p.add_argument("--out",type=Path,required=True)
    a=p.parse_args();run(a.root,a.out)
