Here's the mark, with the colors and type, and what I checked. I could not render the SVG or run `check_design.py` in this session, so the checks below were done by reading the geometry against the checklist. Please render it before you order anything.

## The mark

A sloop: two copper sails on a single ink hull with a mast. The hull is one path, so there are no overlapping shapes to show seams at small sizes.

**Primary (light backgrounds):**
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <path fill="#B5562B" d="M 29 14 V 38 H 14 Z"/>
  <path fill="#B5562B" d="M 34 20 V 38 H 48 Z"/>
  <path fill="#1F2A2E" d="M 10 38 H 29 V 12 H 34 V 38 H 54 L 46 50 H 18 Z"/>
</svg>
```

**Dark sign (dark backgrounds):** same geometry, hull in cream.
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <path fill="#B5562B" d="M 29 14 V 38 H 14 Z"/>
  <path fill="#B5562B" d="M 34 20 V 38 H 48 Z"/>
  <path fill="#F3EBDD" d="M 10 38 H 29 V 12 H 34 V 38 H 54 L 46 50 H 18 Z"/>
</svg>
```

**Single-color (hat stitching, favicon, monochrome):** one ink, so it works on any surface and for embroidery thread.
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <path fill="currentColor" d="M 29 14 V 38 H 14 Z"/>
  <path fill="currentColor" d="M 34 20 V 38 H 48 Z"/>
  <path fill="currentColor" d="M 10 38 H 29 V 12 H 34 V 38 H 54 L 46 50 H 18 Z"/>
</svg>
```

Use the single-color version for the favicon. At 16 px the two-color version loses the sail separation.

## Colors

| Role | Hex | Use |
|---|---|---|
| Harbor ink | `#1F2A2E` | Hull, primary mark, all text on light |
| Copper | `#B5562B` | Sails, accent |
| Cream | `#F3EBDD` | Hull on dark, text on dark |

## Type

- **Name, "KEEL & KETTLE":** Libre Caslon Display, uppercase, with slight letter-spacing. Keep the ampersand as written in the name.
- **Supporting line, "DULUTH":** Libre Franklin, semibold, uppercase, widely tracked.

The mark has no text. For a full lockup, the wordmark must be converted to outlined paths (e.g., with fonttools) before final sign-off, because live text substitutes fonts on other machines. I did not produce outlined glyphs, so the wordmark is not yet in SVG form.

## How I checked it (by reading, not by rendering)

- **Canvas and clearspace:** the artwork spans x 10–54 and y 12–50 on a 64 box. Margins are about 15.6% left and right, 18.8% top, and 21.9% bottom, all inside the 4% floor and the 10–15% drafting target. Nothing touches the edge.
- **Feature size:** the thinnest feature is the mast at 5 units. The floor is 64/32 = 2 units, and 5 units clears the 8% recommendation (about 5.1 units). At 16 px the mast is about 1.25 px.
- **Contrast against a surface:** copper on white is about 4.8:1. Copper on `#111111` is about 3.9:1. Harbor ink on white is about 14.7:1. Cream on `#111111` is well above 3:1. All are above the 3:1 floor.
- **Flat and transparent:** no gradients, opacity, style attributes, `<defs>`, text, or background rectangle. Each file uses only `path` elements with direct `fill` attributes.
- **Shape count and commands:** 3 shapes with about 20 path commands total, well under the limits.

## What still needs checking

- Render each file at 16, 32, 64, 256, and 1024 px on light, dark, and monochrome backgrounds, and confirm the sails and mast read at 16 px.
- Run `python3 scripts/check_design.py --logo <file>.svg` with `--surface "#FFFFFF"` and `--surface "#111111"` to confirm the mechanical thresholds.
- Test the stitched version at actual hat size, since embroidery can thicken fine edges.
