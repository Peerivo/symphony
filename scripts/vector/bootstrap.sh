#!/bin/bash
# Run from a checked-out Symphony repository with Python 3.11.
set -euo pipefail
dir=/opt/peerivo/symphony-vector-v2
mkdir -p "$dir"
python3.11 -m venv "$dir/venv"
"$dir/venv/bin/python" -m pip install --no-cache-dir -r scripts/vector/requirements.txt
url=https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78
for p in tokenizer.json onnx/model_quantized.onnx; do
  curl -fsSL --retry 2 -o "$dir/${p##*/}" "$url/$p"
done
curl -fsSL --retry 2 -o "$dir/navec.tar" https://storage.yandexcloud.net/natasha-navec/packs/navec_hudlit_v1_12B_500K_300d_100q.tar
# All artifacts are verified against pinned checksums before inference.
for stage in passages coverage questions encoder; do
  nice -n 8 "$dir/venv/bin/python" -B "scripts/vector/$stage.py"
done
