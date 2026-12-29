def square_crop(frame, x1, y1, x2, y2, pad=0.2):
    """Square box around the hand with some margin, clipped to the frame."""
    h, w = frame.shape[:2]
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    side = max(x2 - x1, y2 - y1) * (1 + pad)
    a, b = int(max(0, cx - side / 2)), int(max(0, cy - side / 2))
    c, d = int(min(w, cx + side / 2)), int(min(h, cy + side / 2))
    return frame[b:d, a:c], (a, b, c, d)
