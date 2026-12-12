#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Draw or check a flat, open palm in a 1000 x 1000 frame. No image inference."""
import argparse
import json
import math
from pathlib import Path

DIGITS = ("thumb", "index", "middle", "ring", "little")
WIDTHS = (92, 84, 76, 76, 68)
WRIST_DEPTH = 55
# Wrist, then four landmarks from base to tip for each digit. Palm faces the viewer.
LEFT = [
    [504, 904],
    [313, 695], [213, 614], [141, 525], [81, 441],
    [305, 434], [274, 264], [260, 165], [251, 87],
    [447, 397], [438, 217], [434, 115], [430, 50],
    [586, 419], [607, 262], [622, 163], [636, 92],
    [706, 474], [765, 357], [799, 283], [826, 224],
]


def clearance(point, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    dot = (point[0] - a[0]) * dx + (point[1] - a[1]) * dy
    t = max(0, min(1, dot / (dx * dx + dy * dy)))
    return math.dist(point, [a[0] + t * dx, a[1] + t * dy])


def outline(points, fingers, sign):
    wrist, thumb = points[0], fingers[0][0]

    x, y = wrist
    return [thumb, *(f[0] for f in fingers[1:]), [fingers[4][0][0], thumb[1]],
            [x + sign * 110, y - WRIST_DEPTH], [x + sign * 110, y], [x - sign * 110, y],
            [x - sign * 110, y - WRIST_DEPTH]]


def turn(a, b, p):
    return (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0])


def crosses(a, b, c, d):
    if any(max(a[i], b[i]) < min(c[i], d[i]) or max(c[i], d[i]) < min(a[i], b[i]) for i in (0, 1)):
        return False
    return turn(a,b,c)*turn(a,b,d) <= 0 and turn(c,d,a)*turn(c,d,b) <= 0


def validate(points, side):
    if not isinstance(points, list) or len(points) != 21:
        raise ValueError("Supply 21 points, wrist first and thumb through little finger.")
    for i, p in enumerate(points):
        if not isinstance(p, list) or len(p) != 2 or not all(
            type(v) in (int, float) and 0 <= v <= 1000 for v in p
        ):
            raise ValueError(f"Point {i} needs two finite coordinates in 0..1000.")
    sign = 1 if side == "left" else -1
    fingers = [points[i:i + 4] for i in range(1, 21, 4)]
    if not all(points[0][1] - WRIST_DEPTH > finger[0][1] for finger in fingers):
        raise ValueError("Put the wrist below all five finger bases.")
    if not fingers[0][0][1] > max(f[0][1] for f in fingers[1:]):
        raise ValueError("Start the thumb lower on the palm than the knuckles.")
    wrist, thumb, index = points[0], fingers[0], fingers[1][0]
    # The base must be on the outer side of the index-to-wrist edge.
    ratio = (thumb[0][1] - index[1]) / (wrist[1] - WRIST_DEPTH - index[1])
    edge = index[0] + ratio * (wrist[0] - sign * 110 - index[0])
    if sign * (thumb[0][0] - edge) > 0 or any(
        sign * (b[0] - a[0]) >= 0 for a, b in zip(thumb, thumb[1:])
    ):
        raise ValueError("Start the thumb at the side of the palm and extend it outward.")
    for name, finger, width in zip(DIGITS, fingers, WIDTHS):
        for a, b in zip(finger, finger[1:]):
            if b[1] >= a[1] or not 35 <= math.dist(a, b) <= 225:
                raise ValueError(f"Check {name} joint spacing and extension.")
        steps = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(finger, finger[1:])]
        if any(u*x + v*y <= 0 for (u,v), (x,y) in zip(steps, steps[1:])) or (
            finger[0][1] - finger[-1][1] < width
        ):
            raise ValueError(f"Extend the {name} without folding it back.")
        first, last = finger[:2], finger[2:]
        if min(clearance(p, *seg) for pair, seg in ((first, last), (last, first))
               for p in pair) <= width:
            raise ValueError(f"Leave space between the outer segments of the {name}.")

    def x_at(finger, y):
        for (x1, y1), (x2, y2) in zip(finger, finger[1:]):
            if y1 >= y >= y2:
                return x1 + (x2 - x1) * (y - y1) / (y2 - y1)
        return None

    for i, a in enumerate(fingers):
        for j in range(i + 1, len(fingers)):
            b = fingers[j]
            if sign * (b[-1][0] - a[-1][0]) < 80:
                raise ValueError(f"Check the side and order of {DIGITS[i]} and {DIGITS[j]}.")
            # Between successive joint heights the horizontal gap is linear.
            for _, y in a + b:
                left, right = x_at(a, y), x_at(b, y)
                if left is not None and right is not None and sign * (right - left) < 80:
                    raise ValueError(f"Separate {DIGITS[i]} and {DIGITS[j]}.")
            # For noncrossing segments the minimum distance occurs at an endpoint.
            gap = min(clearance(p, u, v) for first, second in ((a, b), (b, a))
                      for p in first for u, v in zip(second, second[1:]))
            if 2 * gap <= WIDTHS[i] + WIDTHS[j]:
                raise ValueError(f"The outlines of {DIGITS[i]} and {DIGITS[j]} touch.")
    if any(not 48 <= x <= 952 or not 48 <= y <= 952 for x, y in points):
        raise ValueError("Leave 48 units of space around the joints for the silhouette.")
    if not 175 <= points[0][0] <= 825:
        raise ValueError("Move the wrist away from the frame edge.")
    palm = outline(points, fingers, sign)
    edges = list(zip(palm, palm[1:] + palm[:1]))
    # Ordered rays from the wrist must form a fan inside the actual outline.
    for a, b in edges:
        if a[1] == b[1] == wrist[1]:
            continue
        if sign * turn(a, b, wrist) <= 0:
            raise ValueError("Check the palm fan from wrist to knuckles.")
    if any(sign * turn(thumb[0], index, p) >= 0 for p in thumb[1:]):
        raise ValueError("Extend the thumb outside the palm edge.")
    for i, digit in enumerate(fingers):
        for a, b in zip(digit, digit[1:]):
            if any(a not in (u, v) and crosses(a, b, u, v) for u, v in edges):
                raise ValueError("A digit crosses the palm outline.")
            for j, other in enumerate(fingers):
                if j != i and crosses(a, b, wrist, other[0]):
                    raise ValueError("A digit crosses another knuckle line.")
    return fingers, palm


def draw(points, fingers, palm):
    def coords(seq):
        return " ".join(f"{x},{y}" for x, y in seq)

    wrist = points[0]
    lines = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">',
             '<title>Open palm construction guide</title>',
             f'<polygon points="{coords(palm)}" fill="#e6a777" stroke="#e6a777" stroke-width="74" stroke-linejoin="round"/>']
    for name, finger, width in zip(DIGITS, fingers, WIDTHS):
        lines.append(f'<polyline id="{name}" points="{coords(finger)}" stroke="#e6a777" stroke-width="{width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
    for finger in fingers:
        lines.append(f'<polyline points="{coords([wrist] + finger)}" stroke="#794133" stroke-width="4" fill="none"/>')
    lines.extend(f'<circle cx="{x}" cy="{y}" r="9" fill="#50251e"/>' for x, y in points)
    return "\n".join([*lines, "</svg>", ""])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--side", choices=("left", "right"), required=True)
    parser.add_argument("--check", type=Path, help='JSON object with a "points" array')
    parser.add_argument("--svg", type=Path, help="write a guide only after checks pass")
    args = parser.parse_args()
    try:
        points = LEFT if args.side == "left" else [[1000 - x, y] for x, y in LEFT]
        if args.check:
            data = json.loads(args.check.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("side", args.side) != args.side:
                raise ValueError("The saved side disagrees with --side.")
            points = data.get("points") if isinstance(data, dict) else None
        fingers, palm = validate(points, args.side)
        if args.svg:
            if args.svg.suffix.lower() != ".svg":
                raise ValueError("Use an .svg path for the guide.")
            args.svg.write_text(draw(points, fingers, palm), encoding="utf-8")
    except (ValueError, OSError) as error:
        print(json.dumps({"ok": False, "fix": str(error)}))
        return 1
    print(json.dumps({"ok": True, "side": args.side, "points": points, "scope": "open palm guide only"}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
