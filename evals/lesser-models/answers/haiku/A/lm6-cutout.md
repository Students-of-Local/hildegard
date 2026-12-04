## Plan

1. **Check the source**: orientation, size, and whether the mug has glossy glaze or thin handle gaps.
2. **Cut out** with `rembg` (free, runs locally, model downloads once). Alpha matting refines edges around the handle and rim.
3. **Trim** to the mug with a small transparent border. This is the transparent deliverable.
4. **Build the white version**: scale the cutout to fit a 2000×2000 canvas, add a soft drop shadow, and flatten onto pure white.
5. **Check edges** on three backgrounds before uploading.

I haven't run anything. Run these in the folder with `mug.jpg`. Originals are never overwritten.

## Setup (once)

```sh
# ImageMagick 7 (Arch/Omarchy; on Debian/Ubuntu use: sudo apt install imagemagick)
sudo pacman -S imagemagick
magick -version

# rembg in a virtualenv (avoids the system-Python restriction)
python3 -m venv ~/.venvs/mug
. ~/.venvs/mug/bin/activate
pip install "rembg[cpu]" pymatting
```

The first `rembg` run downloads a model of about 170 MB. After that it works offline.

## Step 1: Inspect

```sh
magick identify -verbose mug.jpg | grep -E "Geometry|Orientation|Colorspace"
```

## Step 2: Cut out

```sh
magick mug.jpg -auto-orient -strip mug_oriented.png
rembg i -m isnet-general-use -a -ae 15 -af 240 -ab 10 mug_oriented.png mug_raw.png
```

- `-a` turns on alpha matting, which keeps soft edges on handles and glaze.
- If matting is very slow on 4032 px, drop `-a`. Or cut from a 2016 px copy: `magick mug_oriented.png -resize 50% mug_half.png`.
- For hard edges, `-m birefnet-general` is more accurate but slower on CPU.

## Step 3: Transparent deliverable

```sh
magick mug_raw.png -trim +repage -bordercolor none -border 40 +repage \
  -define png:color-type=6 mug_transparent.png
```

## Step 4: Pure white 2000×2000 with shadow

```sh
magick mug_transparent.png -resize 1400x1400 -define png:color-type=6 mug_fit.png
magick mug_fit.png \( +clone -background black -shadow 50x14+0+18 \) +swap \
  -background none -layers merge +repage mug_shadow.png
magick -size 2000x2000 xc:white mug_shadow.png -gravity center -composite -strip mug_white_2000.png
```

- If the mug looks like it floats, use `-shadow 60x10+0+6` for a flatter contact shadow.
- If the shadow is too dark, lower the first number (50 is the opacity in percent).
- The shadow is generated, not photographed. That is what you asked for, but don't describe the image as a photo of the mug on that surface.
- For a platform that wants JPEG: `magick mug_white_2000.png -quality 92 mug_white_2000.jpg`.

## Step 5: Check the edges before upload

**a) Background test on three colours.** Magenta shows any leftover background colour. Black shows white halos. White shows dark fringes.

```sh
magick mug_transparent.png -background '#ff00ff' -flatten mug_check_magenta.png
magick mug_transparent.png -background black -flatten mug_check_black.png
magick mug_transparent.png -background white -flatten mug_check_white.png
```

Open all three at full size. Zoom in on the handle joins, rim, and base. To zoom on one spot:

```sh
magick mug_check_white.png -crop 800x800+X+Y +repage zoom_handle.png   # replace X,Y with the spot's pixel offset
```

**b) Look for these problems:**

- **Halo**: a light rim on black or a dark rim on white. Fix with a 1 px erode of the alpha channel, then recheck:
  ```sh
  magick mug_transparent.png -channel A -morphology Erode Disk:1 +channel mug_transparent_v2.png
  ```
- **Holes**: magenta showing inside the cup or between handle and body. These need a manual fix in GIMP (free) with fuzzy select, then delete, then export.
- **Clutter**: crumbs, a cutlery edge, or counter texture attached to the base.
- **Glaze**: glossy highlights should look like glaze, not a cut-out patch. A thin rim lip should not be missing.

**c) Confirm the files:**

```sh
magick identify -format "%wx%h %[channels]\n" mug_transparent.png     # expect alpha channel
magick mug_transparent.png -crop 1x1+0+0 -format "%[pixel:p{0,0}]\n" info:   # expect srgba(0,0,0,0)
magick identify -format "%wx%h\n" mug_white_2000.png                  # expect 2000x2000
magick mug_white_2000.png -crop 1x1+0+0 -format "%[pixel:p{0,0}]\n" info:   # expect srgb(255,255,255)
```

**d) Shadow check on the white version:** the shadow should touch the base, not hover, and should not be cut off at the canvas edge.

If the edges pass all three backgrounds and these checks, the files are ready to upload.
