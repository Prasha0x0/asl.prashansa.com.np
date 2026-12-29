"""Local webcam or video inference with the exported models."""

import argparse
from collections import deque
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from .crop import square_crop
from .data import preprocessing
from .export import CLASSIFIERS, session
from .models import CLASSES


def best_box(frame, detector):
    h, w = frame.shape[:2]
    scale = min(640 / w, 640 / h)
    rw, rh = round(w * scale), round(h * scale)
    dx, dy = (640 - rw) // 2, (640 - rh) // 2
    canvas = np.full((640, 640, 3), 114, dtype=np.uint8)
    canvas[dy : dy + rh, dx : dx + rw] = cv2.resize(frame, (rw, rh))[:, :, ::-1]
    tensor = canvas.transpose(2, 0, 1)[None].astype(np.float32) / 255
    boxes = detector.run(None, {"image": tensor})[0][0]
    x, y, bw, bh, score = boxes[:, boxes[4].argmax()]
    if score < 0.5:
        return None
    return (
        (x - bw / 2 - dx) / scale,
        (y - bh / 2 - dy) / scale,
        (x + bw / 2 - dx) / scale,
        (y + bh / 2 - dy) / scale,
    )


def smoothed(logits, history):
    p = np.exp(logits - logits.max())
    history.append(p / p.sum())
    avg = np.mean(history, axis=0)
    return CLASSES[avg.argmax()].upper() if avg.max() >= 0.5 else "?"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", default="0")
    parser.add_argument("--models", type=Path, default=Path("models"))
    parser.add_argument("--classifier", choices=CLASSIFIERS, default="MyArch_finetuned")
    parser.add_argument(
        "--no-show", action="store_true", help="Print predictions without a window"
    )
    args = parser.parse_args()
    detector = session(args.models / "hand-detector.onnx")
    reader = session(args.models / (args.classifier + ".onnx"))
    prep = preprocessing(reader.get_inputs()[0].shape[-1])
    capture = cv2.VideoCapture(
        int(args.source) if args.source.isdecimal() else args.source
    )
    if not capture.isOpened():
        raise SystemExit("Could not open the selected camera or video")
    history = deque(maxlen=8)
    try:
        while True:
            ok, frame = capture.read()
            if not ok:
                break
            box = best_box(frame, detector)
            label = "No hand"
            if box is None:
                history.clear()
            else:
                h, w = frame.shape[:2]
                crop, (x, y, r, b) = square_crop(frame, *box)
                if (
                    (box[2] - box[0]) / w > 0.45
                    or (box[3] - box[1]) / h > 0.62
                    or not crop.size
                ):
                    history.clear()
                    label = "Move back"
                else:
                    tensor = prep(Image.fromarray(crop[:, :, ::-1])).unsqueeze(0)
                    logits = reader.run(None, {"image": tensor.numpy()})[0][0]
                    label = smoothed(logits, history)
                    cv2.rectangle(frame, (x, y), (r, b), (40, 180, 50), 2)
            if args.no_show:
                print(label)
                continue
            cv2.putText(
                frame, label, (15, 40), cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2
            )
            cv2.imshow("ASL letters", frame)
            if cv2.waitKey(1) & 255 == ord("q"):
                break
    finally:
        capture.release()
        if not args.no_show:
            cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
