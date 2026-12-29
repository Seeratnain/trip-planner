#!/bin/sh
# Fetches the PaddleOCR browser kit and its models into vendor/, which is not kept in git.
set -e; cd "$(dirname "$0")"; mkdir -p vendor; T=$(mktemp -d)
(cd "$T" && echo '{"private":true}' > package.json && npm i --ignore-scripts --no-audit --no-fund @paddleocr/paddleocr-js@0.4.2 onnxruntime-web@1.31.1 esbuild@0.25.12 >/dev/null && ./node_modules/.bin/esbuild node_modules/@paddleocr/paddleocr-js/dist/index.mjs --bundle --format=esm --minify --outfile=paddle.js --external:fs --external:path --external:crypto)
cp "$T/paddle.js" "$T"/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.* vendor/
for m in PP-OCRv6_tiny_det PP-OCRv6_tiny_rec PP-OCRv6_small_det PP-OCRv6_small_rec devanagari_PP-OCRv5_mobile_rec; do mkdir -p "$T/$m"; for f in inference.onnx inference.yml; do curl -fsSL -o "$T/$m/$f" "https://huggingface.co/PaddlePaddle/${m}_onnx/resolve/main/$f"; done; COPYFILE_DISABLE=1 tar --format=ustar -C "$T" -cf "vendor/$m.tar" "$m/inference.onnx" "$m/inference.yml"; done
