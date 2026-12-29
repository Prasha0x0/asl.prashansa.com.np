# Data and model sources

Ayush Thakur published the *American Sign Language Dataset* under CC0. It contains 2,515 JPEGs in 36 classes. Five hands appear on a black background. Burst photos of one pose are very similar. The public download contains two copies of the tree. We matched every unique class-relative filename and SHA-256 digest against the data used here. The counts and sorted manifest digest are in [the dataset record](results/public-data.json). [Dataset and license](https://www.kaggle.com/datasets/ayuraj/asl-dataset)

The README picture shows L from the first hand in that public dataset. The synthetic detector scenes combine these public hands with generated backgrounds and a drawn face. They contain no camera frames.

I took and labeled the separate set of photos used for detector training and the crop evaluation. The crop evaluation includes 51 letter examples from one person, mostly in one room. It covers 26 letters and has no digit targets. Only aggregate counts are distributed. Full photos, labels that identify individual examples, private crops, room backgrounds, raw checkpoints and fine-tuning logs are absent. The training scripts keep these photos out of the training sets. The fine-tuning runs have no surviving logs to verify their execution.

The gallery contains 18 approved owner crops. No per-image training manifest links those gallery crops to the separate evaluation. Their training status is unverified.

The base MyArch used the training portion of the random split. The three adapted models used all the Kaggle hands. The composite training script places a public hand on a patch sampled from an owner's training photo. Accuracy on the public set would mix training and test examples for those models.

## Licenses

Project source code carries the MIT license. The project's hand detector uses Ultralytics YOLOv8n, AGPL-3.0. Its ONNX graph retains the detector's license. [Ultralytics licensing](https://www.ultralytics.com/license)

MediaPipe Tasks Vision is Apache-2.0. The distributed Hand Landmarker bundle is Google's version 1 float16 model. The detector benchmark serves its JavaScript, WASM and models locally. [MediaPipe](https://github.com/google-ai-edge/mediapipe) · [Model bundle](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)

ONNX Runtime Web uses the MIT license. Browser package versions are in the benchmark's npm lockfile. [ONNX Runtime](https://github.com/microsoft/onnxruntime)
