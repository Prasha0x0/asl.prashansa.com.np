![A public dataset example of the letter L, against black](docs/letter-l.jpeg)

# ASL letters across five hands

[Live site](https://asl.prashansa.com.np) · [Letter lab](https://asl.prashansa.com.np/lab/) · [All projects](https://wia.prashansa.com.np) · [Portfolio](https://prashansa.com.np)

The original small classifier read **318 of 378** public test pictures correctly. On **51 letter crops from my own photos it missed every letter** and chose a digit 39 times. Fine-tuning brought the same architecture to 46 of 51. Those two tests ask different questions. The public set contains bursts of almost identical pictures from just five hands. The random split puts examples of the same hands on both sides. [Random split](results/random-split.json) · [Owner crop measurements](results/own-crops.json)

## Try it

On Linux x86-64 with uv, set up Python 3.12 and run the CPU checks. The first example uses FFmpeg to make a short video from the public hand crop bundled above. It runs offline after setup and prints predictions in the terminal.

```sh
uv sync --locked --python 3.12
uv run pytest -q
node --test tests/hand-crop.test.mjs
ffmpeg -y -loop 1 -framerate 8 -i docs/letter-l.jpeg -t 2 \
  -vf 'scale=220:220:force_original_aspect_ratio=decrease,pad=640:640:(ow-iw)/2:(oh-ih)/2' \
  -pix_fmt yuv420p example.mp4
uv run python -m asl.live --source example.mp4 --no-show
```

With a webcam and a display, run `uv run python -m asl.live`. Press Q to close the window.

The live example runs locally. YOLOv8n selects the strongest box above 0.5, with width and height limits of 45% and 62% of the frame. The crop is squared, enlarged by 20% and clipped at the edges. MyArch receives 128 × 128 RGB pixels, ResNet18 receives 224 × 224. Both use ImageNet normalization. The displayed letter averages eight probability vectors and becomes a question mark below 0.5. The default is the fine-tuned MyArch used in the original live script.

## Classifying a hand crop

Each model can choose any of 36 answers, the digits followed by the lowercase alphabet. Each of these 51 crop targets is a letter. A digit counts as an error. The intervals below are 95% Wilson intervals for top-one accuracy. The JSON also includes intervals for top three, target counts and every confusion as an aggregate.

| Checkpoint | Top one | 95% interval | Top three | Digit errors | Letters missed at least once |
|---|---:|---:|---:|---:|---|
| MyArch | 0/51 | 0.0–7.0% | 9/51 | 39 | All 26 |
| MyArch fine-tuned | 46/51 | 79.0–95.7% | 50/51 | 0 | J, M, N, P, X |
| MyArch v2 | 49/51 | 86.8–98.9% | 51/51 | 0 | J, N |
| ResNet18 v2, full and half precision | 51/51 | 93.0–100% | 51/51 | 0 | None |

The training scripts keep these photos out. The fine-tuning logs are unavailable. The photos come from one person, mostly in one room. The interval describes uncertainty at this sample size. It cannot establish performance across signers. O and 0, V and 2, and W and 6 can look similar. J and Z involve movement. A still classifier captures just one instant of a manual alphabet. It cannot translate a signed conversation.

Only the original MyArch has a held-out Kaggle split. Its top-three score was 375/378. The adapted models trained with all of those public images. Historical notebook comparisons of VGG16, ResNet18, AlexNet and MyArch used the same five hands. Those runs and their batch-one CPU timings have their own [historical record](results/notebook-history.json). The old 26-letter crop model scored 96.15% on 52 crops. Its weights were lost.

## Train on public data

The [standalone notebook](notebooks/asl_colab.ipynb) downloads the public archive without a login, trains six fresh models, and reports the random split, all five held-hand results, their equal-hand mean and their pooled accuracy. Open it in Colab and choose Run all on a CPU runtime. The notebook runs up to three independent CPU fits at once. To run a single fit from the checkout, use the following commands.

```sh
mkdir -p data
curl -fL https://www.kaggle.com/api/v1/datasets/download/ayuraj/asl-dataset -o data/letters.zip
uv run python -m asl.dataset_archive data/letters.zip --extract data/letters
uv run python -m asl.train data/letters --workers 0 --threads 1 --result data/random.json
uv run python -m asl.train data/letters --hand 1 --workers 0 --threads 1 --result data/hand-1.json
```

A fresh CPU run of every notebook cell scored **331/378 (87.57%)** on the random split and reproduced all five held-hand counts below. This is a newly trained MyArch. The 318/378 result above uses the saved checkpoint. [Notebook run](results/notebook-run.json)

Each held-hand fit reserves every picture of that hand for testing. Within the remaining pool the validation set is a seed-zero stratified sample (15/85 of that pool). Training uses 10 epochs, batches of 16, geometric and color augmentation, Adam and a one-cycle schedule peaking at 0.003. The checkpoint with greatest validation accuracy wins, with the first epoch retained on ties. The measured folds use one compute thread, channels-last storage and in-process loading for CPU efficiency.

## Testing on a new hand

Each column below comes from a new fit. A hand with 180 images has the same weight as one with 900 in the equal-hand mean. The pooled score counts each image once.

| Held-out hand | Correct | Accuracy |
|---|---:|---:|
| [Hand 1](results/hand-1.json) | 703/900 | 78.11% |
| [Hand 2](results/hand-2.json) | 702/895 | 78.44% |
| [Hand 3](results/hand-3.json) | 135/180 | 75.00% |
| [Hand 4](results/hand-4.json) | 151/180 | 83.89% |
| [Hand 5](results/hand-5.json) | 271/360 | 75.28% |

The equal-hand mean was **78.14%**. Pooled accuracy was **1962/2515 (78.01%)**. Five hands from one dataset give little evidence about the range of signers and camera conditions beyond it. [Held-hand summary](results/held-hands.json)

## Browser detector comparison

The browser ran both detectors on the same 640 × 640 synthetic scenes. Twelve hand scenes calibrated a uniform expansion of the landmark extent to the known pasted silhouette. The best factor was **1.2**. The live crop then squares that extent and applies the ordinary 20% padding. The reference boxes come from the synthetic foreground masks. Calibration against original room-photo annotations remains unverified.

Among 24 separate hand scenes, MediaPipe overlapped the reference by at least 0.5 IoU on **22**, YOLOv8n on **16**. Both were silent on 24 hand-free scenes, including 12 with a drawn face. A drawing is a limited control. The original detector sometimes boxed a real face in live use. Use MediaPipe as the browser default and offer YOLOv8n as the project's own detector. [Browser measurements](results/detectors.json) · [Reproduce the comparison](scripts/browser/README.md)

## Model files

The three MyArch graphs produce 36 logits, the raw scores before they are converted to probabilities. The compressed ResNet18 uses float16 weights and float32 input and output. The detector produces a 1 × 5 × 8400 array of center coordinates, dimensions in input pixels and a single hand probability. All graphs accept a batch of one in channels-first order. All files fit below 25 MiB.

CPU ONNX Runtime agreed with PyTorch on the top answer for each classifier on 48 evenly spaced public images and on the detector's highest-scoring anchor on the same 48. The compressed ResNet18 also retained all 51 correct answers on the separate crop evaluation. Sizes, file hashes, maximum numerical differences and full-precision comparison figures are in the [parity record](results/parity.json).

With your own compatible checkpoints available locally, run `python -m asl.export WEIGHTS PUBLIC_LETTERS models results/parity.json` inside the environment. The owner-crop results come from `asl.evaluate`; the private evaluation set is unavailable for redistribution. The two fine-tuning modules document how to train with your own annotated photos.

## Credits

I took and labeled the owner photos, trained the original networks and wrote the report. Participated in [WIA Nepal](https://www.wianepal.org/).

Project code uses the [MIT license](LICENSE). Dataset and third-party model credits are in [DATA.md](DATA.md). Please cite the project using [CITATION.cff](CITATION.cff).

All four classifiers also loaded and ran in single-threaded Chromium WebAssembly. The [browser classifier check](results/browser-classifiers.json) compares a fixed numeric input with native ONNX Runtime, including the half-precision ResNet.
