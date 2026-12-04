I drew a mark only, with no wordmark, so there is no live text to outline. Two things are unverified: I have no tool here to render the SVG or run `check_design.py --logo`, so I checked the geometry by hand against the skill's thresholds.

## Logo (mark)

The mark combines a kettle (the arched handle and the spout) with a hull (the boat body and the keel).

**Primary, for light surfaces:**

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <path fill="#1B2B3A" d="M10 30H44Q42 46 27 46Q12 46 10 30Z"/>
  <path fill="#1B2B3A" d="M44 32L51 25L53 27L46 36Z"/>
  <rect x="25" y="45" width="3" height="8" fill="#B5562E"/>
  <path fill="none" stroke="#B5562E" stroke-width="3" d="M16 30Q16 14 27 14Q38 14 38 30"/>
</svg>
```

**Dark sign:** same file, with the navy fill changed to cream: `fill="#F3E9D2"` on the hull and spout paths. Keep the copper parts as they are.

**Stitched hat, or any single-color use:** replace every `fill` and `stroke` with `currentColor`, or set one ink color throughout. Stitching is one color, so the copper parts drop to the same ink as the rest.

## Colors

- Navy `#1B2B3A`: hull and spout on light. About 14:1 against white.
- Copper `#B5562E`: keel and handle. About 4.9:1 against white and 3.9:1 against `#111111`.
- Cream `#F3E9D2`: hull and spout on dark. About 15:1 against `#111111`.

## Type

The mark has no type. If you want a wordmark with "Keel & Kettle", set it in Libre Caslon Display, with Libre Franklin for any small lines. Outline the glyphs to paths before you use it; live text will substitute on other machines.

## How I checked it

- **Clearspace:** every point falls between x 10 and 53 and y 12.5 and 53 on the 64 grid, inside the 15% to 85% drafting band, which is 9.6 to 54.4.
- **Feature size:** the thinnest parts are the 3-unit handle stroke and the 3-unit keel. The checker's floor is 2 units (64 / 32), so both pass.
- **Contrast:** the figures above were calculated by hand from the WCAG formula. They meet the 3.0:1 floor.
- **Favicon:** at 16 px the 3-unit features are about 0.75 px, so the mark will read as a blur. For favicon use, drop the handle to a solid filled arch or use a simplified version. I have not drawn that version.

Not done: no rendering, no PNG at 16, 32, 64, 256 or 1024 px, and no run of `check_design.py --logo`. Please render the file at those sizes and run the checker before you put it on the sign or the hat.
