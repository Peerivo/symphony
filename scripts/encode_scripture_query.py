"""Encode one query outside REG.RU with the selected benchmark encoder."""
import argparse
import json
import sys
from pathlib import Path
from embedding_benchmark import MODELS, SOURCE_SHA, sha, encode

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--index", type=Path, required=True)
    parser.add_argument("--device", choices=["cpu", "cuda"], default="cuda")
    args = parser.parse_args()
    raw = sys.stdin.buffer.read(4097)
    if len(raw) > 4096:
        raise ValueError("Query too large")
    query = raw.decode("utf-8").strip()
    if not query or len(query) > 300:
        raise ValueError("Query must contain 1–300 characters")
    manifest = json.loads((args.index / "manifest.json").read_text())
    settings = json.loads((args.index / "encoder-settings.json").read_text())
    expected = settings["hfRevision"] + ":" + sha(json.dumps(settings, sort_keys=True).encode())[:24]
    if manifest["version"] != 1 or manifest["sourceSha256"] != SOURCE_SHA or manifest["revision"] != expected:
        raise ValueError("Encoder settings mismatch")
    config = next((v for v in MODELS.values() if v[0] == manifest["modelId"]), None)
    if not config or config[1] != manifest["dimensions"] or config[2] != settings["passagePrefix"] or config[3] != settings["queryPrefix"]:
        raise ValueError("Unknown encoder configuration")
    import torch
    import sentence_transformers as st
    import transformers
    for name, actual in (("torch", torch.__version__), ("sentenceTransformers", st.__version__),
                         ("transformers", transformers.__version__)):
        if settings[name] != actual:
            raise ValueError("Library version mismatch: " + name)
    if args.device == "cuda" and not torch.cuda.is_available():
        raise ValueError("CUDA unavailable")
    model = st.SentenceTransformer(config[0], revision=settings["hfRevision"], device=args.device,
                                   trust_remote_code=False, model_kwargs={"use_safetensors": True})
    model.max_seq_length = settings["maxSeqLength"]
    model.float()
    model.eval()
    vector = encode(model, [settings["queryPrefix"] + query], 1)
    if vector.shape != (1, manifest["dimensions"]):
        raise ValueError("Encoder returned an unexpected shape")
    print(json.dumps({"query": query, "queryEmbedding": {
        "modelId": manifest["modelId"], "revision": manifest["revision"],
        "dimensions": manifest["dimensions"], "vector": vector[0].tolist()
    }}, ensure_ascii=False))

if __name__ == "__main__":
    main()
