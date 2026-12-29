#!/usr/bin/env bash
set -eu
dest="$1"
mkdir -p "$dest"
deps=scripts/browser/node_modules
cp "$deps"/@mediapipe/tasks-vision/{vision_bundle.mjs,wasm/*} "$dest/"
cp "$deps"/onnxruntime-web/dist/{ort.wasm.min.mjs,ort-wasm-simd-threaded.mjs,ort-wasm-simd-threaded.wasm} "$dest/"
cp models/{hand-detector.onnx,hand_landmarker.task} scripts/browser/compare.mjs "$dest/"
