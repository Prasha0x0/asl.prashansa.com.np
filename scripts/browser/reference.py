"""Generate native ONNX reference logits for a deterministic WASM smoke test."""

import json
import sys
from pathlib import Path

import numpy as np

from asl.export import CLASSIFIERS, session

reference = {}
for name in CLASSIFIERS:
    runtime = session(Path("models") / (name + ".onnx"))
    shape = runtime.get_inputs()[0].shape
    values = (
        ((np.arange(np.prod(shape)) % 251 - 125) / 64).astype(np.float32).reshape(shape)
    )
    (output,) = runtime.run(None, {"image": values})
    reference[name] = dict(side=shape[-1], logits=output[0].tolist())
Path(sys.argv[1]).write_text(json.dumps(reference))
