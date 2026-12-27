"""Local E5 inference. No provider, query log or remote model loader."""
import os
os.environ.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", TOKENIZERS_PARALLELISM="false")
import hashlib, json, time
from pathlib import Path
import numpy as np
import onnxruntime as rt
from tokenizers import Tokenizer

ROOT=Path(os.environ.get("SYMPHONY_VECTOR_ROOT","/opt/peerivo/symphony-vector-v2"))
MODEL="Xenova/multilingual-e5-small@761b726dd34fb83930e26aab4e9ac3899aa1fa78"
BIBLE="553df7df63cff838fabac65b480aaf1a07ad59d536c14c140c93e1b29d801bb4"
DIM=384

def sha(data):
    return hashlib.sha256(data).hexdigest()

def verified(path,digest):
    if sha(path.read_bytes())!=digest:raise ValueError("checksum: "+path.name)
    return str(path)

class Encoder:
    def __init__(self):
        self.t=Tokenizer.from_file(verified(ROOT/"tokenizer.json","0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39"))
        self.t.enable_padding(pad_id=1,pad_token="<pad>")
        self.t.enable_truncation(max_length=512)
        opt=rt.SessionOptions()
        opt.intra_op_num_threads=1
        opt.inter_op_num_threads=1
        opt.enable_cpu_mem_arena=False
        self.s=rt.InferenceSession(verified(ROOT/"model_quantized.onnx","f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"),opt,providers=["CPUExecutionProvider"])
    def encode(self,texts):
        batch=self.t.encode_batch(texts)
        if any(b.overflowing for b in batch):raise ValueError("text too long")
        ids=np.asarray([b.ids for b in batch],dtype=np.int64)
        mask=np.asarray([b.attention_mask for b in batch],dtype=np.int64)
        inputs={"input_ids":ids,"attention_mask":mask,"token_type_ids":np.zeros_like(ids)}
        out=self.s.run(None,{k.name:inputs[k.name] for k in self.s.get_inputs()})[0]
        pooled=np.einsum("ijk,ij->ik",out,mask.astype(np.float32))
        return pooled/np.linalg.norm(pooled,axis=1,keepdims=True)
    def bulk(self,texts):
        start=time.monotonic()
        order=sorted(range(len(texts)),key=lambda i:len(texts[i]))
        matrix=np.empty((len(texts),DIM),dtype=np.float32)
        i=0
        while i<len(order):
            batch=order[i:i+(16 if len(texts[order[i]])<300 else 3)]
            matrix[batch]=self.encode([texts[j] for j in batch])
            i+=len(batch)
            if i%1024==0 or i==len(texts):print(i,len(texts),round(time.monotonic()-start,1),flush=True)
        return matrix

def save(name,meta,matrix):
    if not np.allclose(np.linalg.norm(matrix,axis=1),1,atol=1e-4):raise ValueError("bad vectors")
    path=ROOT/(name+".npz")
    temp=path.with_suffix(".tmp")
    with temp.open("wb") as stream:
        np.savez(stream,v=matrix,data=json.dumps(dict(model=MODEL,bible=BIBLE,rows=meta,digest=sha(matrix.tobytes())),ensure_ascii=False))
    temp.replace(path)

def load(name):
    with np.load(ROOT/(name+".npz"),allow_pickle=False) as data:
        meta=json.loads(str(data["data"]))
        m=data["v"]
    if (meta["model"]!=MODEL or meta["bible"]!=BIBLE or meta["digest"]!=sha(m.tobytes())
        or m.shape!=(len(meta["rows"]),DIM) or m.dtype!=np.float32 or not np.isfinite(m).all()):
        raise ValueError("invalid vector index")
    return meta["rows"],m

if __name__=="__main__":
    book=json.loads(Path(verified(Path("fixtures/sources/synodal/synodal.json"),BIBLE)).read_text())
    rows=[(f"{b['book']}.{c['chapter']}.{v['number']}",v["text"]) for b in book["books"] for c in b["chapters"] for v in c["verses"]]
    if len(rows)!=31169:raise ValueError("unexpected canon")
    save("scripture",[r for r,t in rows],Encoder().bulk(["passage: "+t for r,t in rows]))
