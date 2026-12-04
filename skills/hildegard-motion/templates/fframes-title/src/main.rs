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
