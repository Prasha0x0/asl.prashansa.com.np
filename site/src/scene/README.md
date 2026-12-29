# The shape of a letter

Use Node 26 in the site directory. Run `npm ci` and `npm run dev`. The range control seeks to any point in the 24-second loop. Run `npm test` for timeline and release checks.
## Where the picture comes from

The A, S and L photographs are the first diffuse-light crops of hand 2 from Ayush Thakur’s CC0 [American Sign Language Dataset](https://www.kaggle.com/datasets/ayuraj/asl-dataset). Each photograph supplies 16,384 positions and colours. The exporter pairs spatial partitions between poses. Distance to the edge of the silhouette supplies a shallow illustrated relief.

Run `uv run python site/src/scene/export_film.py PATH_TO_KAGGLE` to regenerate the assets. The exporter uses the repository preprocessing and exposes the four ReLU outputs of the fine-tuned MyArch ONNX graph in memory. Each atlas stores every channel just before pooling, scaled from zero to that channel’s maximum for display. The enlarged channel has the greatest standardized mean difference between the hand and the background. The surrounding wall includes every other channel. The depth and camera path illustrate the change of block.

The manifest records the crop and model hashes, per-channel maxima, unscaled pooled values and softmax probabilities in class order. The L crop was part of fine-tuning. Its probability describes this one input.
