"""Export E5-base question catalogue; no Scripture corpus or training required."""
import argparse,hashlib,json,sys
from pathlib import Path
from embedding_benchmark import encode
ENCODER=dict(modelId="intfloat/multilingual-e5-base",revision="d128750597153bb5987e10b1c3493a34e5a4502a",dimensions=768,passagePrefix="passage: ",queryPrefix="query: ",maxSeqLength=512,normalization="l2",dtype="float32")
def sha(b):return hashlib.sha256(b).hexdigest()
def catalogue(root,delta=False):
    base=root/"fixtures/apologetics"
    if delta:
        p=json.loads((base/"practical-answers-extension-v1.json").read_text())
        return [[c["id"],q] for c in p["cases"] for q in [c["question"],*c["aliases"]]]
    a=json.loads((base/"disputed-passages-v1.json").read_text())
    p=json.loads((base/"practical-answers-v1.json").read_text())
    aliases=json.loads((base/"question-aliases-v1.json").read_text())
    return [[c["id"],q] for c in a["cases"] for q in [c["question"],*aliases[c["id"]]]]+[[c["id"],q] for c in p["cases"] for q in [c["question"],*c["aliases"]]]
def digest(docs):return sha(json.dumps(docs,ensure_ascii=False,separators=(",",":")).encode())
def load_model(device):
    from sentence_transformers import SentenceTransformer
    m=SentenceTransformer(ENCODER["modelId"],revision=ENCODER["revision"],device=device,trust_remote_code=False,model_kwargs={"use_safetensors":True})
    m.max_seq_length=512
    m.float();m.eval()
    return m
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path(__file__).resolve().parents[1])
    p.add_argument("--out",type=Path)
    p.add_argument("--device",choices=["cpu","cuda"],default="cpu")
    p.add_argument("--query",action="store_true",help="Read one query from stdin; emit JSON embedding")
    p.add_argument("--catalogue-only",action="store_true")
    p.add_argument("--delta",action="store_true",help="Encode only additional cards, preserve original base index")
    a=p.parse_args()
    docs=catalogue(a.root,a.delta)
    if a.catalogue_only:
        print(json.dumps({"count":len(docs),"catalogSha256":digest(docs)}));return
    if a.query:
        raw=sys.stdin.buffer.read(4097)
        if len(raw)>4096:raise ValueError("query too long")
        query=raw.decode().strip()
        if not query or len(query)>300:raise ValueError("invalid query")
        import contextlib
        with contextlib.redirect_stdout(sys.stderr):
            vec=encode(load_model(a.device),[ENCODER["queryPrefix"]+query],1)
        print(json.dumps({**ENCODER,"vector":vec[0].tolist()}));return
    if not a.out or a.out.exists():p.error("new --out directory required")
    model=load_model(a.device)
    vectors=encode(model,[ENCODER["passagePrefix"]+q for _,q in docs],16)
    if vectors.shape!=(len(docs),ENCODER["dimensions"]):raise ValueError("shape mismatch")
    raw=vectors.astype("<f4",copy=False).tobytes()
    manifest=dict(version=1,**ENCODER,catalogSha256=digest(docs),count=len(docs),vectorsSha256=sha(raw))
    a.out.mkdir()
    (a.out/"vectors.f32").write_bytes(raw)
    (a.out/"manifest.json").write_text(json.dumps(manifest,indent=2))
    print(json.dumps(manifest))
if __name__=="__main__":main()
