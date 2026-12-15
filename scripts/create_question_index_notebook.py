"""Deterministic one-time E5-base question index export, without Bible encoding."""
import json,sys,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from export_known_question_index import ENCODER,catalogue,digest
def cell(kind,source,ident):
    c=dict(cell_type=kind,id=ident,metadata={},source=source.splitlines(keepends=True))
    if kind=="code":c.update(execution_count=None,outputs=[])
    return c
docs=catalogue(ROOT)
challenge=json.loads((ROOT/"fixtures/evaluation/known-question-challenge-v2.json").read_text())["cases"]
cells=[
cell("markdown","# Симфония — экспорт индекса вопросов E5-base\nЭто не повторный benchmark. Только экспорт 114 формулировок и 50 контрольных запросов. Выберите GPU T4 (при наличии) и «Выполнить все». Загрузите полученный JSON в чат.","intro"),
cell("code","%pip -q install sentence-transformers==5.1.2 transformers==4.57.1 huggingface-hub==0.35.3","install"),
cell("code","import json, hashlib, base64, numpy as np, torch\nfrom pathlib import Path\nfrom sentence_transformers import SentenceTransformer\nfrom google.colab import files\nENCODER="+repr(ENCODER)+"\nDOCS="+repr(docs)+"\nTEST="+repr([c["query"] for c in challenge])+"\nCATALOG_HASH="+repr(digest(docs))+"\nassert hashlib.sha256(json.dumps(DOCS,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()==CATALOG_HASH\nassert torch.cuda.is_available(), 'Выберите GPU в настройках Colab'\nmodel=SentenceTransformer(ENCODER['modelId'],revision=ENCODER['revision'],device='cuda',trust_remote_code=False,model_kwargs={'use_safetensors':True})\nmodel.max_seq_length=512\nmodel.float(); model.eval()\ndef encode(texts):\n    v=model.encode(texts,batch_size=16,normalize_embeddings=True,convert_to_numpy=True,show_progress_bar=True).astype('<f4')\n    assert np.isfinite(v).all() and np.allclose(np.linalg.norm(v,axis=1),1,atol=1e-5)\n    return v\nvec=encode([ENCODER['passagePrefix']+q for _,q in DOCS])\nqvec=encode([ENCODER['queryPrefix']+q for q in TEST])\nassert vec.shape==(len(DOCS),768) and qvec.shape==(len(TEST),768)\nraw=vec.tobytes(); qr=qvec.tobytes()\nsha=lambda b:hashlib.sha256(b).hexdigest()\nmanifest=dict(version=1,**ENCODER,catalogSha256=CATALOG_HASH,count=len(DOCS),vectorsSha256=sha(raw))\nresult=dict(version=1,manifest=manifest,vectorsBase64=base64.b64encode(raw).decode(),challenge=dict(queries=TEST,vectorsBase64=base64.b64encode(qr).decode(),vectorsSha256=sha(qr)))\np=Path('/content/symphony-e5-question-index.json')\np.write_text(json.dumps(result,ensure_ascii=False))\nprint('Готово:',len(DOCS),'формулировок;',len(TEST),'контрольных запросов;',len(raw),'байт индекса')\nfiles.download(str(p))","export")]
n=dict(nbformat=4,nbformat_minor=5,metadata=dict(accelerator="GPU",kernelspec=dict(display_name="Python 3",language="python",name="python3"),colab=dict(provenance=[])),cells=cells)
compile("".join(cells[2]["source"]),"export","exec")
out=ROOT/"experiments/symphony-e5-question-index.ipynb"
out.write_text(json.dumps(n,ensure_ascii=False,indent=1)+"\n")
print(out.relative_to(ROOT))
