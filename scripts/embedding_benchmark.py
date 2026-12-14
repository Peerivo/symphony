"""Offline external-GPU benchmark. No inference on REG.RU."""
import argparse
import hashlib
import json
import re
import time
from pathlib import Path

SOURCE_SHA = "553df7df63cff838fabac65b480aaf1a07ad59d536c14c140c93e1b29d801bb4"
BENCH_SHA = "24a00e48ee8afc96863543b1c8ffc7477ca125910b73eae9fd1aa311cb0cb84c"
MODELS = {
    "e5-small": ("intfloat/multilingual-e5-small", 384, "passage: ", "query: "),
    "e5-base": ("intfloat/multilingual-e5-base", 768, "passage: ", "query: "),
    "bge-m3": ("BAAI/bge-m3", 1024, "", ""),
}
# BAAI main has no safetensors weights. Pin the verified HF conversion commit.
SAFE_REVISIONS = {"bge-m3": "9a0624b896d81da7492a910ffa53731274b6cf3d"}
COUNT = 31169

def sha(data):
    return hashlib.sha256(data).hexdigest()

def verified_json(path, digest):
    raw = path.read_bytes()
    if sha(raw) != digest:
        raise ValueError(f"Checksum mismatch: {path.name}")
    return json.loads(raw)

def load_inputs(root):
    data = verified_json(root / "fixtures/sources/synodal/synodal.json", SOURCE_SHA)
    rows = [(f"{b['book']}.{c['chapter']}.{v['number']}", v["text"])
            for b in data["books"] for c in b["chapters"] for v in c["verses"]]
    addresses = {r[0] for r in rows}
    if len(rows) != COUNT or len(addresses) != COUNT:
        raise ValueError("Corpus size or duplicate address")
    bench = verified_json(root / "fixtures/evaluation/embedding-benchmark-v1.json", BENCH_SHA)
    if bench["sourceSha256"] != SOURCE_SHA or len(bench["cases"]) != 50:
        raise ValueError("Benchmark identity mismatch")
    for case in bench["cases"]:
        if not case["expected"] or not set(case["expected"]) <= addresses:
            raise ValueError("Invalid relevance label")
        if hybrid_rank(case, []) != case["baseline"]:
            raise ValueError("Baseline ranking differs from runtime: " + case["id"])
    return rows, bench

def unique(items):
    return list(dict.fromkeys(items))

def hybrid_rank(case, dense):
    if case["exact"]:
        return case["baseline"]
    scores = {}
    for items in (case["topicRefs"], case["bm25"], case["conceptRefs"],
                  dense[:12], case["sparse"], case["expanded"]):
        for i, address in enumerate(unique(items)):
            scores[address] = scores.get(address, 0) + 1 / (61 + i)
    ranked = sorted(scores, key=scores.get, reverse=True)[:12]
    preferred = case["quote"] or case["preferred"]
    return unique(([preferred] if preferred else []) + ranked + case["adjacent"])[:12]

def checked_zip(*items):
    if len({len(x) for x in items}) != 1:
        raise ValueError("Ranking length mismatch")
    return zip(*items)

def metrics(cases, rankings):
    ranks = [next((i + 1 for i, r in enumerate(result[:10])
                   if r in case["expected"]), 0)
             for case, result in checked_zip(cases, rankings)]
    return {"count": len(ranks), "hitAt1": sum(r == 1 for r in ranks),
            "hitAt5": sum(0 < r <= 5 for r in ranks),
            "hitAt10": sum(0 < r <= 10 for r in ranks),
            "mrrAt10": sum(1 / r for r in ranks if r) / len(ranks)}

def report(cases, rankings):
    return {split: metrics([c for c in cases if c["split"] == split],
                           [r for c, r in checked_zip(cases, rankings) if c["split"] == split])
            for split in ("development", "challenge")}
def encode(model, texts, batch_size):
    import numpy as np
    vectors = np.asarray(model.encode(texts, batch_size=batch_size,
                                    normalize_embeddings=True, convert_to_numpy=True,
                                    show_progress_bar=True), dtype="<f4")
    if vectors.ndim != 2 or not np.isfinite(vectors).all():
        raise ValueError("Invalid encoder output")
    norms = np.linalg.norm(vectors, axis=1)
    if np.max(np.abs(norms - 1)) > 1e-4:
        raise ValueError("Vectors not normalized")
    return vectors

def write_index(out, vectors, identity):
    # Same canonical order and binary contract as dense-scripture-index.ts.
    out.mkdir(exist_ok=False)
    path = out / "vectors.f32"
    with path.open("xb") as f:
        f.write(vectors.astype("<f4", copy=False).tobytes(order="C"))
    manifest = {"version": 1, **identity, "sourceSha256": SOURCE_SHA,
                "count": len(vectors), "vectorsSha256": sha(path.read_bytes())}
    with (out / "manifest.json").open("x", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    return manifest

def run_model(key, rows, cases, out, batch_size, device, revision=None):
    import numpy as np
    import torch
    import sentence_transformers as st
    from huggingface_hub import HfApi
    import transformers
    model_id, dim, passage, query = MODELS[key]
    revision = revision or SAFE_REVISIONS.get(key) or HfApi().model_info(model_id).sha
    if not re.fullmatch(r"[a-f0-9]{40}", revision or ""):
        raise ValueError("Expected immutable Hugging Face model revision")
    print("MODEL", model_id, revision, flush=True)
    t = time.perf_counter()
    model = st.SentenceTransformer(model_id, revision=revision, device=device,
                                   trust_remote_code=False,
                                   model_kwargs={"use_safetensors": True})
    model.max_seq_length = 512
    model.float()
    model.eval()
    load_sec = time.perf_counter() - t
    settings = {"hfRevision": revision, "passagePrefix": passage, "queryPrefix": query,
                "maxSeqLength": 512, "normalization": "l2", "dtype": "float32",
                "sentenceTransformers": st.__version__, "transformers": transformers.__version__,
                "torch": torch.__version__}
    identity = {"modelId": model_id,
                "revision": revision + ":" + sha(json.dumps(settings, sort_keys=True).encode())[:24],
                "dimensions": dim}
    t = time.perf_counter()
    vectors = encode(model, [passage + text for _, text in rows], batch_size)
    build_sec = time.perf_counter() - t
    if vectors.shape != (COUNT, dim):
        raise ValueError("Corpus vector shape mismatch")
    t = time.perf_counter()
    query_vectors = encode(model, [query + c["query"] for c in cases], batch_size)
    query_sec = time.perf_counter() - t
    if query_vectors.shape != (len(cases), dim):
        raise ValueError("Query vector shape mismatch")
    t = time.perf_counter()
    scores = query_vectors @ vectors.T
    dense = [[rows[int(i)][0] for i in np.argsort(-s, kind="stable")[:12]] for s in scores]
    search_sec = time.perf_counter() - t
    hybrid = [hybrid_rank(c, d) for c, d in checked_zip(cases, dense)]
    directory = out / key
    manifest = write_index(directory, vectors, identity)
    (directory / "encoder-settings.json").write_text(json.dumps(settings, indent=2))
    (directory / "query-vectors.json").write_text(json.dumps([
        {"id": c["id"], "queryEmbedding": {**identity, "vector": v.tolist()}}
        for c, v in checked_zip(cases, query_vectors)
    ]))
    result = {"model": key, "manifest": manifest, "settings": settings, "device": str(model.device),
              "seconds": {"load": load_sec, "corpus": build_sec, "queryBatch": query_sec, "searchBatch": search_sec},
              "dense": report(cases, dense), "hybrid": report(cases, hybrid),
              "rows": [{"id": c["id"], "dense": d, "hybrid": h}
                       for c, d, h in checked_zip(cases, dense, hybrid)]}
    (directory / "results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2))
    print(json.dumps({k:v for k,v in result.items() if k != "rows"}, ensure_ascii=False, indent=2), flush=True)
    del model, vectors, query_vectors, scores
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    return result

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--out", type=Path, default=Path("embedding-results"))
    parser.add_argument("--models", nargs="+", choices=list(MODELS), default=list(MODELS))
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--device", choices=["cuda", "cpu"], default="cuda")
    parser.add_argument("--validate-only", action="store_true")
    parser.add_argument("--revisions", type=Path, help="JSON object of model keys to immutable HF revisions")
    args = parser.parse_args()
    rows, bench = load_inputs(args.root)
    cases = bench["cases"]
    baseline = report(cases, [c["baseline"] for c in cases])
    print("Validated", len(rows), "verses; baseline", json.dumps(baseline), flush=True)
    if args.validate_only:
        return
    if not 1 <= args.batch_size <= 256:
        parser.error("batch-size must be between 1 and 256")
    import torch
    if args.device == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("CUDA unavailable; enable GPU or explicitly use --device cpu")
    revisions = json.loads(args.revisions.read_text()) if args.revisions else {}
    args.out.mkdir(exist_ok=False, parents=True)
    result = {"version": 1, "sourceSha256": SOURCE_SHA, "benchmarkSha256": BENCH_SHA,
              "baseline": baseline, "models": {}, "failures": {}, "status": "RUNNING"}
    for key in unique(args.models):
        try:
            result["models"][key] = run_model(key, rows, cases, args.out, args.batch_size, args.device, revisions.get(key))
        except Exception as e:
            result["failures"][key] = type(e).__name__ + ": " + str(e)[:500]
            print("FAILED", key, result["failures"][key], flush=True)
        finally:
            import gc
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
    result["status"] = "COMPLETE" if not result["failures"] else "PARTIAL"
    (args.out / "benchmark-results.json").write_text(json.dumps(result, ensure_ascii=False, indent=2))
    (args.out / "revisions.json").write_text(json.dumps({k:v["settings"]["hfRevision"] for k,v in result["models"].items()}, indent=2))
    if result["failures"]:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
