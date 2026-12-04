## Plan

1. **Normalise:** apply EXIF rotation and strip metadata, including GPS, into a PNG so the cutout starts from clean pixels.
2. **Cut out:** run rembg with the BiRefNet model, which runs locally and is free.
3. **Trim:** crop to the mug's bounds to get the transparent PNG for the listing.
4. **White version:** resize to fit 1600 px, add a soft shadow derived from the mug's own alpha, and centre it on a 2000x2000 white canvas.
5. **Check edges:** view the cutout on black, white and magenta at 200%, then check the white version at 100%.

Run everything from the folder containing `mug.jpg`. Outputs go in `mug-out/`, and the original is never touched.

## 1. Install (once)

```sh
# Arch (omarchy): sudo pacman -S imagemagick
# Debian/Ubuntu:  sudo apt install imagemagick
python3 -m venv ~/venvs/cutout
~/venvs/cutout/bin/pip install "rembg[cpu,cli]"
~/venvs/cutout/bin/rembg i --help     # confirm the flags used below
```

A venv avoids the "externally managed environment" error on Arch. The first cutout downloads the BiRefNet model, which is a few hundred MB, so you need internet access once.

## 2. Normalise and cut out

```sh
mkdir -p mug-out
magick mug.jpg -auto-orient -strip mug-out/mug-oriented.png
magick identify mug-out/mug-oriented.png            # expect 4032x3024 (or 3024x4032 if it was rotated)

~/venvs/cutout/bin/rembg i -m birefnet-general mug-out/mug-oriented.png mug-out/mug-raw.png
```

If the handle or rim looks ragged after the edge check, rerun the last line with alpha matting (`-x`, confirm it in `rembg i --help`).

## 3. Transparent PNG for the listing

```sh
magick mug-out/mug-raw.png -trim +repage mug-out/mug-cut.png
```

## 4. Pure white 2000x2000 with a soft shadow

The shadow is made from the mug's own alpha. Nothing is drawn in.

```sh
magick mug-out/mug-cut.png -resize 1600x1600 mug-out/mug-1600.png
magick mug-out/mug-1600.png -colorspace sRGB \
  \( +clone -background black -shadow 40x18+0+24 \) +swap -background none -layers merge +repage \
  -gravity center -background white -extent 2000x2000 -flatten -strip -quality 92 \
  mug-out/mug-white.jpg
magick identify mug-out/mug-white.jpg               # must read 2000x2000
```

## 5. Check the edges before upload

Cutout on three backdrops, centre region at 200%:

```sh
cd mug-out
for c in black white magenta; do
  magick mug-cut.png -background $c -flatten -gravity center -crop 50%x50%+0+0 +repage \
    -filter point -resize 200% edge-$c.png
done
magick mug-cut.png -background magenta -flatten full-magenta.png   # whole mug, to check the handle
```

Open each `edge-*.png` and `full-magenta.png`. Look for these problems:

- **Pale rim on black, or dark rim on white:** a halo. Rerun step 2 with alpha matting, or shrink the matte by one pixel:
  `magick mug-cut.png -channel A -morphology Erode Disk:1 +channel mug-cut-eroded.png`
- **Magenta fringe along soft edges:** counter colour left in the edge. Same fix as above.
- **Gaps that should be see-through** (under the handle): they must show the backdrop in all three sheets, never the counter.

Then open `mug-white.jpg` at 100%. Check that the shadow is soft and sits under the base rather than forming a hard outline, and that the glaze colour matches the original photo. Don't boost saturation; a product should keep its true colour and shape.

## Notes

- I haven't run these commands. If `mug.jpg` is in the working directory and you want me to run them and check the output, say so.
- Confirm the `-dc` flag from the skill's notes with `rembg i --help` before using it. I haven't verified that flag.
- The deliverables are `mug-out/mug-cut.png` (transparent) and `mug-out/mug-white.jpg` (2000x2000, no metadata).
