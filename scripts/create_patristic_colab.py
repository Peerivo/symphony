"""Deterministic self-contained notebook: no private GitHub credentials needed."""
import json,gzip,base64
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
paths=["scripts/prepare_patristic_corpus.py","fixtures/apologetics/practical-answers-extension-v1.json","fixtures/evaluation/patristic-retrieval-v1.json","experiments/results/patristic-corpus-registry-20261215.json"]+[f"fixtures/patristic/{work}/{name}.json" for work in ["feofan-1863","feofan-1881"] for name in ["sections","grants","source"]]
payload={p:(ROOT/p).read_text(encoding="utf-8") for p in paths}
packed=base64.b64encode(gzip.compress(json.dumps(payload,ensure_ascii=False,separators=(",",":")).encode(),mtime=0)).decode()
def cell(kind,source,ident):
    c=dict(cell_type=kind,id=ident,metadata={},source=source.splitlines(keepends=True))
    if kind=="code":c.update(execution_count=None,outputs=[])
    return c
intro="# Симфония — единый экспорт E5-base\n385 разделов двух произведений Феофана Затворника + 60 новых формулировок вопросов. Старые векторы Писания и вопросов не пересчитываются. Выберите GPU T4, затем «Выполнить все». В конце загрузите symphony-patristic-e5-bundle.zip в чат. Проверочные вопросы авторские, не независимый тест."
setup="PACKED="+repr(packed)+"\n"+"""import json,gzip,base64,pathlib
ROOT=pathlib.Path('/content/symphony-patristic-20261215')
ROOT.mkdir(exist_ok=True)
payload=json.loads(gzip.decompress(base64.b64decode(PACKED)))
for rel,content in payload.items():
    p=ROOT/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(content,encoding='utf-8')
"""
export=(ROOT/"scripts/patristic_colab_export.py").read_text(encoding="utf-8")
cells=[cell("markdown",intro,"intro"),cell("code","%pip -q install sentence-transformers==5.1.2 transformers==4.57.1 huggingface-hub==0.35.3","install"),cell("code",setup,"prepare"),cell("code",export,"export")]
for c in cells[2:]:compile("".join(c["source"]),c["id"],"exec")
n=dict(nbformat=4,nbformat_minor=5,metadata=dict(accelerator="GPU",kernelspec=dict(display_name="Python 3",language="python",name="python3"),colab=dict(provenance=[])),cells=cells)
p=ROOT/"experiments/symphony-patristic-e5-export.ipynb"
p.write_text(json.dumps(n,ensure_ascii=False,indent=1)+"\n")
print(p.relative_to(ROOT),p.stat().st_size)
