# fframes: video from Rust code

[fframes](https://github.com/dmtrKovalenko/fframes) (MIT, crate and `cargo-fframes` 1.4.2) renders video from Rust.
Every frame is an SVG tree that `render_frame` returns through the `svgr!` macro; ffmpeg encodes the result. Each
project gets a command line for rendering and for checking frames, contact sheets and loudness without watching.

## When to use it

| Tool | Choose it when | Skip it when |
| --- | --- | --- |
| `scripts/motion.py` (this skill) | A title card, quote card, slideshow or promo fits a JSON spec: no code, fastest path | You need custom shapes, physics or per-frame logic |
| fframes | Custom motion graphics, data or audio driven visuals, batches of videos from data, fast renders on a laptop CPU, a single binary (add `fframes-three-d` when mixing hardware-accelerated 3D scenes into a Rust timeline) | Nobody can build Rust on the machine, or the job is cutting existing footage |
| Remotion | The team writes React and wants web components, CSS and npm packages in the video | Companies over 3 people need a paid Remotion license; heavy renders are slow |
| Motion Canvas | TypeScript, voiceover-synced vector explainers, MIT | You need batch rendering from data on a server |
| ffmpeg alone | Trims, concatenation, overlays, captions burned in, format changes | Anything that animates beyond fades and pans |
| Blender | Real 3D: lighting, cameras, physics, characters | 2D titles and graphics: slower and harder to script |

## Install

Needs Rust 1.85 or newer (edition 2024), a C compiler, `pkg-config`, and on Linux and macOS the x264 library
(`brew install pkg-config x264` on macOS; `sudo pacman -S x264` on Arch; `sudo apt-get install -y libx264-dev
pkg-config` on Debian and Ubuntu). The first build downloads prebuilt Skia and FFmpeg libraries and takes about a
minute; later builds take seconds.

```sh
cargo install --locked cargo-fframes                     # the project generator, 1.4.2
export CARGO_TARGET_DIR="$HOME/.cache/fframes-target"   # one build cache for every video project
```

Two ways to start:

- Copy the fframes-title template (`templates/fframes-title/Cargo.toml`, `templates/fframes-title/src/main.rs`,
  `templates/fframes-title/README.md`, shown below): one file of code, runs on the CPU, no binary files in the template.
- `cargo fframes new my-video --format portrait --fps 30 --backend cpu --yes` makes the upstream starter
  (`src/lib.rs`, `src/main.rs`, a font in `media/`). `--backend skia-vulkan` (Linux) or `skia-metal` (macOS) adds
  the GPU renderer and a live `preview` window. `--format` is `landscape`, `portrait`, `square` or `uhd`.

## Render and check

Every project's binary takes the same commands. Run them from the project folder.

```sh
cargo run --release -- render                     # the whole video to out.mp4
cargo run --release -- render -o final.mp4        # another file name
cargo run --release -- render 1s..3s --draft      # a range at half resolution, fastest preset
cargo run --release -- inspect                    # missing media and fonts, clipped text, panics
cargo run --release -- strip -n 12                # strip.png, a contact sheet of 12 frames
cargo run --release -- frame 1s,50%,end           # full-size PNGs in frames/
cargo run --release -- timeline                   # duration, scenes, audio tracks with gains and fades
cargo run --release -- audio analyze              # integrated LUFS, true peak, silent ranges
cargo run --release -- --help                     # the rest (onion, svg, preview)
```

Times take frames (`120`), seconds (`3.2s`), `m:ss`, percentages (`50%`) and scene names. Add `--json` for machine
output. Look at the `strip` and `frame` images before you call a video done.

## A complete project: 5 s portrait title card

The fframes-title template holds these files and `templates/fframes-title/README.md`. It renders a 1080x1920,
30 fps, 5.00 s H.264 video with AAC audio in about 6 s on a laptop CPU. It reads `media/bed.wav` and `media/voice.wav` at run time. `HG` is the
Hildegard skills folder:

```sh
mkdir -p media
node "$HG/hildegard-sound/scripts/voice.mjs" --text "Hildegard. Free voice, sound and motion." --out media/voice.wav
ffmpeg -f lavfi -i "sine=frequency=220:duration=5" -f lavfi -i "sine=frequency=277.18:duration=5" \
  -f lavfi -i "sine=frequency=329.63:duration=5" -filter_complex "amix=inputs=3,volume=0.6" -ac 2 -ar 48000 media/bed.wav
cargo run --release -- render
```

`Cargo.toml`:

```toml
[package]
name = "fframes-title"
version = "0.1.0"
edition = "2024"
publish = false

# fframes 1.4.2 is the release cargo-fframes 1.4.2 scaffolds. Keep the two in step.
[dependencies]
fframes = { version = "=1.4.2", features = ["compile-time-svgtree", "cli"] }

# H.264 through libx264 (GPL). Windows links a prebuilt FFmpeg instead: leave codec features off there.
[target.'cfg(not(windows))'.dependencies]
fframes = { version = "=1.4.2", features = ["h264", "libav-agree-gpl"] }

[[bin]]
name = "fframes-title"
path = "src/main.rs"

# A standalone project, not a member of a parent workspace.
[workspace]

[profile.dev]
opt-level = 1

[profile.dev.package."*"]
opt-level = 3

[profile.release]
incremental = true
codegen-units = 16
```

`src/main.rs`:

```rust
//! A 5 second 1080x1920 title card: a glow drifts, a ring springs open, the title rises in, an
//! underline grows, the subtitle follows, a progress bar fills, and everything fades out. The
//! sound comes from `media/` at run time: `bed.wav` (music or ambience) ducks under `voice.wav`.
//!
//! `cargo run --release -- render` writes out.mp4. `-- --help` lists the other commands
//! (frame, strip, inspect, timeline, audio analyze).
use fframes::cli::{self, clap};
use fframes::{
    AudioMap, AudioTimestamp::*, AudioTrack, Color, Duration, EncoderOptions, FFramesContext, Frame,
    MediaDirectory, RenderOptions, Svgr, Transform, Video, animation::Easing,
};
use std::f32::consts::TAU;
use std::process::ExitCode;

const WIDTH: usize = 1080;
const HEIGHT: usize = 1920;
const SECONDS: f32 = 5.0;
/// System fonts, first one installed wins. Put a .ttf in `media/` and name it here to pin one.
const FONT: &str = "Inter, Noto Sans, DejaVu Sans, Liberation Sans, Arial, sans-serif";
const INK: &str = "#f8fafc";
const MUTED: &str = "#cbd5e1";
const ACCENT: &str = "#f59e0b";

/// Flags of this video next to the standard ones of `fframes::cli`.
#[derive(Debug, clap::Args)]
struct Args {
    #[arg(long, default_value = "Hildegard", global = true)]
    title: String,
    #[arg(long, default_value = "Free voice, sound and motion", global = true)]
    subtitle: String,
}

#[derive(Debug)]
struct TitleCard {
    title: String,
    subtitle: String,
}

impl Video for TitleCard {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;
    const BACKGROUND_COLOR: Color = Color::BLACK;

    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(SECONDS)
    }

    fn audio(&self) -> AudioMap<'_> {
        AudioMap::from([
            AudioTrack::new("bed.wav", Second(0.)..Eof)
                .gain_db(-12.)
                .fade_in(0.4)
                .fade_out(1.0)
                .duck_under_voice(),
            AudioTrack::new("voice.wav", Second(0.8)..Eof).normalize_lufs(-14.).voice(),
        ])
    }

    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let spring = Easing::Spring { mass: 1.0, stiffness: 160.0, damping: 18.0 };
        let t = frame.seconds();

        let rise = frame.animate(&fframes::timeline!(at 0.3, animate 140.0_f32 => 0.0, spring));
        let fade_in = frame.animate(&fframes::timeline!(at 0.3 => 0.8, animate 0.0_f32 => 1.0, Easing::EaseOut));
        let fade_out = frame.animate(&fframes::timeline!(at 4.4 => 4.9, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let ring = frame.animate(&fframes::timeline!(at 0.0 => 1.2, animate 0.0_f32 => 1.0, Easing::EaseOut));
        // SVG skips zero-sized rects, so the underline grows from a hairline.
        let underline = frame.animate(&fframes::timeline!(at 0.8 => 1.5, animate 1.0_f32 => 520.0, Easing::EaseInOut));
        let subtitle = frame.animate(&fframes::timeline!(at 1.3 => 1.9, animate 0.0_f32 => 1.0, Easing::EaseOut));
        let drift = frame.animate(&fframes::timeline!(at 0.0 => 5.0, animate 0.0_f32 => 420.0, Easing::EaseInOut));

        let (cx, cy) = (WIDTH as f32 / 2., HEIGHT as f32 / 2.);
        // A dot orbits the ring once every 3 seconds.
        let angle = t / 3.0 * TAU;
        let radius = 400. * ring;
        let (dot_x, dot_y) = (cx + radius * angle.cos(), cy - 60. + radius * angle.sin());
        let progress = (t / SECONDS).clamp(0., 1.) * WIDTH as f32;

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <defs>
                    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stop-color="#0b1020" />
                        <stop offset="1" stop-color="#1e1b4b" />
                    </linearGradient>
                    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
                        <stop offset="0" stop-color="#f59e0b" stop-opacity="0.45" />
                        <stop offset="1" stop-color="#f59e0b" stop-opacity="0" />
                    </radialGradient>
                </defs>
                <rect width={WIDTH} height={HEIGHT} fill="url(#bg)" />
                <circle cx={WIDTH as f32 * 0.2 + drift} cy={HEIGHT as f32 * 0.22 + drift * 0.6} r="520" fill="url(#glow)" />

                <g opacity={fade_out}>
                    <circle cx={cx} cy={cy - 60.} r={radius.max(1.)} fill="none" stroke={ACCENT} stroke-width="6" stroke-opacity="0.6" />
                    <circle cx={dot_x} cy={dot_y} r="18" fill={ACCENT} />

                    <g opacity={fade_in} transform={Transform::translate(0, rise)}>
                        <text x={cx} y={cy} font-family={FONT} font-size="132" font-weight="700" fill={INK} text-anchor="middle">
                            {self.title.as_str()}
                        </text>
                        <rect x={cx - underline / 2.} y={cy + 44.} width={underline} height="12" rx="6" fill={ACCENT} />
                    </g>
                    <text x={cx} y={cy + 150.} font-family={FONT} font-size="52" fill={MUTED} text-anchor="middle" opacity={subtitle * fade_in}>
                        {self.subtitle.as_str()}
                    </text>
                </g>

                <rect x="0" y={HEIGHT as f32 - 14.} width={progress.max(1.)} height="14" fill={ACCENT} />
            </svg>
        )
    }
}

fn main() -> ExitCode {
    let args = cli::parse::<Args>();
    let folder = MediaDirectory::read_folder("media")
        .expect("a media/ folder with bed.wav and voice.wav next to Cargo.toml (see the README)");
    let media = folder.process_media_source().expect("decode the files in media/");
    let video = TitleCard {
        title: args.app.title.clone(),
        subtitle: args.app.subtitle.clone(),
    };

    cli::new(
        &video,
        RenderOptions {
            media: Some(&media),
            load_system_fonts: true,
            video_encoder_options: EncoderOptions {
                preferred_encoder: Some("libx264"),
                codec_params: Some(&[("crf", "20"), ("preset", "medium"), ("tune", "animation")]),
                ..Default::default()
            },
            ..Default::default()
        },
    )
    .args(args)
    .run()
}
```

What to change first:

- Words: `--title` and `--subtitle` on the command line, or the `default_value`s.
- Timing: each `timeline!(at START => END, animate FROM => TO, EASING)` sets one move in seconds. `at T, animate
  A => B, spring` springs from T with no fixed end.
- Length: `SECONDS`. Colors: `INK`, `MUTED`, `ACCENT`. Size: `WIDTH`, `HEIGHT` (1920x1080 for landscape).
- Sound: `audio()` places files from `media/`. `Second(0.8)..Eof` starts at 0.8 s and plays to the file's end;
  `.voice()` marks the voice that `.duck_under_voice()` ducks under; `.normalize_lufs(-14.)` sets a track's loudness.

## Pitfalls

- **`undefined reference: x264_encoder_open_163` when linking.** The prebuilt FFmpeg was built against libx264
  build 163 (Ubuntu 22.04); Arch has 165, and other distributions differ. Two fixes, neither needs root:
  1. Build x264 163 as a static library and link it first:
     ```sh
     git clone https://code.videolan.org/videolan/x264.git ~/.cache/x264-src && cd ~/.cache/x264-src
     git checkout ae03d92b~1          # the last commit with X264_BUILD 163
     ./configure --prefix="$HOME/.cache/x264-163" --enable-static --enable-pic --disable-cli --disable-asm
     make -j4 && make install
     export RUSTFLAGS="-L native=$HOME/.cache/x264-163/lib"   # then cargo build again
     ```
     `--disable-asm` avoids needing nasm; x264 runs slower but a title card still encodes in seconds.
  2. Compile FFmpeg from source against the system x264: `FFMPEG_FORCE_BUILD=1 cargo build --release`. It needs
     `nasm` (a system package) and takes up to 20 minutes.
- **Changing `RUSTFLAGS` or features rebuilds everything.** Keep them the same between builds and share one
  `CARGO_TARGET_DIR`.
- **Skills hold text only.** That is why the template reads `media/` at run time and uses system fonts. For a
  project you hand off, put the font file (`.ttf`) in `media/`, name it first in `FONT`, and run `inspect`.
- **System fonts need `load_system_fonts: true`** in `RenderOptions`. `inspect` reports a font it cannot find.
- **Long titles overflow.** At 132 px the template fits about 14 characters across 1080 px. Shorten the title or
  lower `font-size`.
- **SVG drops zero-size shapes.** Grow a bar from 1 px, not 0, or it pops in.
- **Run from the project folder.** `media/` is a relative path; from anywhere else the binary stops with the
  "media/ folder" message.
- **A bed shorter than the video leaves silence.** `audio analyze` lists `silent` ranges; make the bed at least as
  long as `SECONDS`, and do not fade it in the file when `audio()` already fades it.
- **The GPU backends need Vulkan (Linux, Windows) or Metal (macOS).** On a server or a machine without a GPU, use
  the CPU backend, as the template does. It has no `preview` window; use `strip` and `frame`.
- **License.** fframes is MIT. The `h264` feature with `libav-agree-gpl` links GPL x264 into the binary: fine for
  making videos, but a binary you distribute falls under the GPL.
