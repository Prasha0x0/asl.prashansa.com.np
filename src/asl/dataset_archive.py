"""Verify both public archive trees and extract one deduplicated corpus."""

import argparse
import hashlib
import json
import re
import zipfile
from collections import Counter
from pathlib import Path

MEMBER = re.compile(r"(?:asl_dataset/)+([0-9a-z]/hand[1-5]_\w+\.jpeg)")


def verify(archive, local=None, extract=None):
    digests = {}
    members = 0
    with zipfile.ZipFile(archive) as z:
        for entry in z.infolist():
            match = MEMBER.fullmatch(entry.filename)
            if not match:
                raise ValueError("Unexpected member in dataset archive")
            name = match[1]
            data = z.read(entry)
            digest = hashlib.sha256(data).hexdigest()
            if name in digests and digests[name] != digest:
                raise ValueError("Conflicting duplicate")
            if extract and name not in digests:
                path = extract / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
            digests[name] = digest
            members += 1
    if len(digests) != 2515:
        raise ValueError("Wrong number of unique public samples")
    if local:
        observed = {
            p.relative_to(local).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in local.glob("*/*.jpeg")
        }
        if observed != digests:
            raise ValueError("Public dataset checksum mismatch")
    manifest = "".join(f"{v}  {k}\n" for k, v in sorted(digests.items()))
    return dict(
        jpeg_members=members,
        unique=len(digests),
        matched_local=bool(local),
        sorted_manifest_sha256=hashlib.sha256(manifest.encode()).hexdigest(),
        images_per_hand=dict(
            sorted(Counter(Path(k).name.split("_")[0] for k in digests).items())
        ),
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive", type=Path)
    p.add_argument("--local", type=Path)
    p.add_argument("--extract", type=Path)
    print(json.dumps(verify(**vars(p.parse_args())), indent=2))
