"""Combine the corrected BGE scripture run with the two-model question test."""
import json,base64,gzip,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
n=json.loads((ROOT/"experiments/symphony-bge-m3-benchmark.ipynb").read_text())
def set_source(c,s):c["source"]=s.splitlines(keepends=True)
def cell(kind,s,ident):
    c=dict(cell_type=kind,id=ident,metadata={},source=s.splitlines(keepends=True))
    if kind=="code":c.update(execution_count=None,outputs=[])
    return c
set_source(n["cells"][0],"""# Симфония — финальное сравнение BGE-M3 и E5-base
Включите GPU (T4, если доступна) и нажмите «Выполнить все».
1. BGE-M3: исправленная загрузка safetensors, 31 169 стихов и исходные 50 вопросов.
2. Обе модели: 38 известных карточек, 114 формулировок, 31 вопрос калибровки и 50 новых проверочных вопросов (30 известных, 20 неподходящих).
3. Один JSON с обоими отчётами. E5-base не пересчитывает стихи, E5-small не запускается.
Не используются платные API или сервер REG.RU. Это диагностические тесты, не независимая богословская экспертиза.
""")
setup=n["cells"][3]
s="".join(setup["source"])
for relative in ("scripts/question_embedding_benchmark.py","fixtures/apologetics/disputed-passages-v1.json","fixtures/apologetics/practical-answers-v1.json","fixtures/apologetics/question-aliases-v1.json","fixtures/evaluation/known-answer-paraphrases-v1.json","fixtures/evaluation/known-question-challenge-v2.json"):
    raw=(ROOT/relative).read_bytes()
    s+=f"unpack({relative!r}, {base64.b64encode(gzip.compress(raw,mtime=0)).decode()!r}, {hashlib.sha256(raw).hexdigest()!r})\n"
set_source(setup,s)
# Preserve BGE-only report and optional index export, but download a single combined JSON by default.
report_cell=n["cells"][6]
set_source(report_cell,"".join(report_cell["source"]).replace("files.download(str(report_file))","print('BGE report saved:', report_file)"))
extra=[
 cell("markdown","## Сравнение моделей на известных вопросах\nПорог и отрыв первого места от второго калибруются только на старой выборке. Новая выборка не используется для подбора порога. Сравниваем точность, полноту и ложные срабатывания.","questions-heading"),
 cell("code", """question_file=OUT / "question-embedding-results.json"
subprocess.check_call([sys.executable,str(ROOT / "scripts/question_embedding_benchmark.py"),"--root",str(ROOT),"--out",str(question_file)])
questions=json.loads(question_file.read_text())
combined={"version":1,"scripture":report,"knownQuestions":questions,"status":"COMPLETE" if report["status"]==questions["status"]=="COMPLETE" else "PARTIAL"}
combined_file=OUT / "symphony-final-model-comparison.json"
combined_file.write_text(json.dumps(combined,ensure_ascii=False,indent=2))
print("Overall:",combined["status"])
print("Question failures:",questions["failures"])
for name,r in questions["models"].items():print(name,r["challenge"])
files.download(str(combined_file))
""","question-run")]
n["cells"][7:7]=extra
for c in n["cells"]:
    if c["cell_type"]=="code":compile("".join(c["source"]),c["id"],"exec")
out=ROOT/"experiments/symphony-final-model-comparison.ipynb"
out.write_text(json.dumps(n,ensure_ascii=False,indent=1)+"\n")
print(out.relative_to(ROOT))
