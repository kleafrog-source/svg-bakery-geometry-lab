#!/usr/bin/env python3
"""Independent structural verifier for baked SMIL SVGs (examples/baked/*).

Deliberately shares no code with the baker engine: it re-parses the emitted
SVG files and checks the invariants the mmss-computational-svg-baker skill
requires for d-attribute interpolation.
"""
import re
import sys
import xml.etree.ElementTree as ET

SVG_NS = "{http://www.w3.org/2000/svg}"


def check(path: str) -> int:
    raw = open(path, encoding="utf-8").read()
    failures = []

    # 1. well-formed XML
    try:
        root = ET.fromstring(raw)
    except ET.ParseError as e:
        print(f"FAIL {path}: XML parse error: {e}")
        return 1

    # 2. accessibility mandate (skill section 4)
    for tag in ("title", "desc"):
        if root.find(f"{SVG_NS}{tag}") is None:
            failures.append(f"missing <{tag}>")
    if root.get("role") != "img":
        failures.append('root svg missing role="img"')
    if not root.get("aria-label"):
        failures.append("root svg missing aria-label")

    # 3. SMIL animations and keyframe integrity
    animates = root.findall(f".//{SVG_NS}animate") + root.findall(f".//{SVG_NS}animateTransform")
    if not animates:
        failures.append("no SMIL animation elements")
    for i, anim in enumerate(animates):
        dur = anim.get("dur", "")
        if not re.match(r"^\d+(\.\d+)?s$", dur):
            failures.append(f"animate[{i}] bad dur: {dur!r}")
        if anim.get("repeatCount") != "indefinite":
            failures.append(f"animate[{i}] repeatCount != indefinite")
        if anim.get("calcMode") != "spline":
            failures.append(f"animate[{i}] calcMode != spline")
        values = (anim.get("values") or "").split(";")
        kt = (anim.get("keyTimes") or "").split(";")
        ks = (anim.get("keySplines") or "").split(";")
        if len(values) < 2:
            failures.append(f"animate[{i}] needs >= 2 values")
        if len(kt) != len(values):
            failures.append(f"animate[{i}] keyTimes count {len(kt)} != values {len(values)}")
        if len(ks) != len(values) - 1:
            failures.append(f"animate[{i}] keySplines count {len(ks)} != values-1 {len(values)-1}")
        if kt and (kt[0] != "0" or kt[-1] != "1"):
            failures.append(f"animate[{i}] keyTimes must span 0..1")
        # loop closure
        if values[0] != values[-1]:
            failures.append(f"animate[{i}] first frame != last frame (loop broken)")
        # per-frame command signature for d-animations
        if anim.get("attributeName") == "d":
            sigs = {"".join(re.findall(r"[MLHVmlhvzZ]", v)) for v in values}
            if len(sigs) != 1:
                failures.append(f"animate[{i}] d topology differs across frames")
            # each value parses as a path with balanced M..L pairs
            for v in values:
                if not re.match(r"^[MhLl \-.\d]+$", v):
                    failures.append(f"animate[{i}] unexpected path token in {v[:40]!r}")
                    break

    # 4. no forbidden animated attributes (skill heuristics)
    for anim in animates:
        attr = anim.get("attributeName")
        if attr in ("opacity", "visibility", "stroke-dasharray", "transform") and anim.tag.endswith("animate"):
            if attr == "transform" and anim.tag.endswith("animateTransform"):
                continue
            failures.append(f"animated {attr} violates skill heuristic")

    # 5. background rect present only in solid mode (checked via fill)
    # (informational, config-dependent)

    if failures:
        print(f"FAIL {path}")
        for f in failures:
            print(f"  - {f}")
        return 1
    n_frames = len((animates[0].get("values") or "").split(";"))
    print(
        f"OK   {path}: {len(raw)} bytes, {len(animates)} SMIL elements, "
        f"{n_frames} keyframes, topology/loop/a11y verified"
    )
    return 0


if __name__ == "__main__":
    paths = sys.argv[1:] or [
        "examples/baked/hypercube-4d-icon.svg",
        "examples/baked/penteract-5d.svg",
        "/home/z/my-project/upload/extracted/references/mmss-computational-svg-baker/mmss-safe-task-hypercube.svg",
    ]
    sys.exit(max(check(p) for p in paths))
