"""Supply exact multilingual embeddings for verses with no in-vocabulary Navec tokens."""
from encoder import *
from passages import read,passages
if __name__=="__main__":
    ids,_,matrix=read()
    missing=set(np.flatnonzero(~matrix[:31169].any(axis=1)))
    rows=[(k,t) for i,(k,t) in enumerate(passages()) if i in missing]
    if rows:
        save("rare",[k for k,t in rows],Encoder().bulk(["passage: "+t for k,t in rows]))
    print("missing",len(missing),"encoded",len(rows))
