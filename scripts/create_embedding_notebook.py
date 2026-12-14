"""Generate the portable Colab notebook from checked-in experiment inputs."""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--model", choices=["all", "e5-base", "bge-m3"], default="all")
args = parser.parse_args()
target = args.model
selected = ["e5-small", "e5-base", "bge-m3"] if target == "all" else [target]
cells = []
def add(kind, text):
    c = {"cell_type": kind, "id": f"step-{len(cells)+1}", "metadata": {}, "source": text.splitlines(keepends=True)}
    if kind == "code":
        c.update(execution_count=None, outputs=[])
    cells.append(c)

add("markdown", """# Симфония — сравнение эмбеддингов
31 169 стихов, 66 книг, зафиксированная редакция. 30 вопросов разработки + 20 сложных вопросов.
В Colab выберите **Среда выполнения → Сменить среду выполнения → GPU**, затем **Выполнить все**.
Платные API и REG.RU не используются. Модели скачиваются с Hugging Face и выполняются в выделенной среде Colab.
Бесплатная GPU доступна не всегда. В случае ошибки уменьшите размер батча. Никаких результатов заранее не подставлено.
""" + ("\nОтдельный запуск: **" + target + "**. E5-small уже измерен 8 декабря 2026 года; повторно не рассчитывается.\n" if target != "all" else ""))
if target != "all":
    add("code", """import torch, subprocess
if not torch.cuda.is_available():
    raise RuntimeError("Выберите GPU: Среда выполнения → Сменить среду выполнения. CPU здесь намеренно не используется.")
print("GPU:", torch.cuda.get_device_name(0))
subprocess.run(["nvidia-smi"], check=True)
""")
add("code", """import subprocess, sys
subprocess.check_call([sys.executable, "-m", "pip", "install", "-q",
    "sentence-transformers==5.1.2", "transformers==4.57.1", "huggingface-hub==0.35.3"])
""")
setup = """import base64, gzip, hashlib, json, pathlib, tempfile, urllib.request, subprocess, sys
ROOT = pathlib.Path(tempfile.mkdtemp(prefix="symphony-embedding-", dir="/content"))
def unpack(relative, encoded, digest):
    data = gzip.decompress(base64.b64decode(encoded))
    assert hashlib.sha256(data).hexdigest() == digest
    path = ROOT / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
"""
for relative in ("scripts/embedding_benchmark.py", "scripts/encode_scripture_query.py",
                 "fixtures/evaluation/embedding-benchmark-v1.json"):
    raw = (ROOT / relative).read_bytes()
    encoded = base64.b64encode(gzip.compress(raw, mtime=0)).decode()
    setup += f"unpack({relative!r}, {encoded!r}, {hashlib.sha256(raw).hexdigest()!r})\n"
setup += """url = "https://raw.githubusercontent.com/Peerivo/symphony/0b0d9f30b6f25bc1161f1d9fc737ec1405d87094/fixtures/sources/synodal/synodal.json"
with urllib.request.urlopen(url, timeout=120) as response:
    raw = response.read(16 * 1024 * 1024 + 1)
assert len(raw) <= 16 * 1024 * 1024
assert hashlib.sha256(raw).hexdigest() == "553df7df63cff838fabac65b480aaf1a07ad59d536c14c140c93e1b29d801bb4"
p = ROOT / "fixtures/sources/synodal/synodal.json"
p.parent.mkdir(parents=True, exist_ok=True)
p.write_bytes(raw)
subprocess.check_call([sys.executable, str(ROOT / "scripts/embedding_benchmark.py"), "--validate-only"])
"""
add("code", setup)
add("markdown", """## Расчёт
BGE-M3 использует зафиксированный safetensors-коммит Hugging Face (9a0624b), а не main. Выбранные модели рассчитываются последовательно; E5 использует рекомендованные префиксы query / passage, BGE-M3 — плотный режим без префиксов. Все модели ограничены 512 токенами, выход float32, L2-нормирование. Точные ссылки сохраняют приоритет в гибридном поиске. Сравнение не является независимой богословской экспертизой.
""")
add("code", f"""BATCH_SIZE = {16 if target == "bge-m3" else 32}\nMODELS = {selected!r}
import uuid
OUT = ROOT / ("results-" + uuid.uuid4().hex[:8])
run = subprocess.run([sys.executable, str(ROOT / "scripts/embedding_benchmark.py"),
    "--out", str(OUT), "--batch-size", str(BATCH_SIZE), "--device", "cuda", "--models", *MODELS])
print("Process exit code:", run.returncode)
if not (OUT / "benchmark-results.json").exists():
    raise RuntimeError("Experiment did not produce a report. Check GPU and preceding error.")
""")
add("code", """import json
report = json.loads((OUT / "benchmark-results.json").read_text())
print("Status:", report["status"], "Failures:", report["failures"])
print("model | mode | development Hit@5 | challenge Hit@5 | challenge MRR@10")
def show(name, mode, r):
    d, c = r["development"], r["challenge"]
    print(f"{name} | {mode} | {d['hitAt5']}/{d['count']} | {c['hitAt5']}/{c['count']} | {c['mrrAt10']:.3f}")
show("current", "baseline", report["baseline"])
for name, r in report["models"].items():
    for mode in ("dense", "hybrid"):
        show(name, mode, r[mode])
from google.colab import files
report_file = OUT / (MODELS[0] + "-benchmark-results.json") if len(MODELS) == 1 else OUT / "benchmark-results.json"
if report_file.name != "benchmark-results.json":
    report_file.write_bytes((OUT / "benchmark-results.json").read_bytes())
files.download(str(report_file))
""")
add("markdown", """## Экспорт выбранной базы
Сначала сравните метрики и промахи. Выберите имя модели вручную, затем выполните следующую ячейку. 20 сложных вопросов недостаточно для окончательного выбора: необходима расширенная независимая оценка. Файл результата можно передать обратно в чат.
""")
add("code", """MODEL_TO_EXPORT = None  # "e5-small", "e5-base" или "bge-m3"
if MODEL_TO_EXPORT is not None:
    assert MODEL_TO_EXPORT in report["models"]
    import zipfile
    archive = ROOT / (MODEL_TO_EXPORT + "-symphony.zip")
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=3) as z:
        for path in (OUT / MODEL_TO_EXPORT).iterdir():
            z.write(path, MODEL_TO_EXPORT + "/" + path.name)
        z.write(OUT / "benchmark-results.json", "benchmark-results.json")
        z.write(OUT / "revisions.json", "revisions.json")
        z.write(ROOT / "scripts/encode_scripture_query.py", "scripts/encode_scripture_query.py")
        z.write(ROOT / "scripts/embedding_benchmark.py", "scripts/embedding_benchmark.py")
    files.download(str(archive))
else:
    print("Выберите модель только после просмотра измерений.")
""")
for c in cells:
    if c["cell_type"] == "code":
        compile("".join(c["source"]), c["id"], "exec")
notebook = {"cells": cells, "metadata": {"accelerator": "GPU", "colab": {"provenance": []},
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python"}}, "nbformat": 4, "nbformat_minor": 5}
out = ROOT / "experiments" / ("symphony-embedding-benchmark.ipynb" if target == "all" else f"symphony-{target}-benchmark.ipynb")
out.parent.mkdir(exist_ok=True)
out.write_text(json.dumps(notebook, ensure_ascii=False, indent=1) + "\n")
print(out.relative_to(ROOT))
