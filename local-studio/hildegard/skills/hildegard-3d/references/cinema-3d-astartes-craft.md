# Solo 3D Cinema & Heavy-Impact Animation Craft (Astartes / Fortiche / Blender Studio Bar)

Production blueprint for hard-surface 3D cinema, heavy armored combat, sci-fi/historical shorts, and visceral computer-generated sound design using Blender 5+ (with optional warm Baku `ba` sessions), **hildegard-sound** (5-layer procedural SFX and 4-layer cinema mix), **hildegard-film** video checks, and deterministic contact-sheet verification.

---

## 1. Weight, Momentum, and Contact Physics (Killing Floaty 3D Slop)

Most AI-scripted 3D animations fail in the first second because keyframes use symmetric `ease-in-out` curves and weightless timing. Real cinema weight obeys four physical rules:

1. **Asymmetric impact curves (Snap -> Absorb -> Settle):**
   - **Recoil & strikes:** Peak displacement happens in **2 to 3 frames** at 24 fps (`80-125 ms`), followed by heavy overdamped return over **8 to 14 frames** with a tiny secondary counter-settle. Never use symmetric sine waves for weapons or blows.
   - **Heavy footsteps:** Plant foot cleanly with **zero ground slip**, drop hip/torso `2-4 cm` over 2 frames on contact, trigger a subtle **1.5-3 px damped camera impulse** on mass >150 kg, and emit ground dust/sparks at the exact contact frame.
2. **Micro-hold & silhouette beats:**
   - Before a violent burst of speed (breach, lunge, shot), hold a crisp coiled silhouette for **6 to 12 frames** (0.25-0.5 s) so the viewer's eye locks onto the mass before it explodes into motion.
3. **Secondary physical follow-through:**
   - Seals, straps, cables, smoke trails, ejected brass casings, and debris lag behind primary torso/weapon impulses by **2 to 5 frames** and carry angular momentum.
4. **Show, never explain:**
   - Let body posture, weapon discipline, framing, and diegetic sound carry the story. Cut exposition dialogue ruthlessly.

---

## 2. Anamorphic Framing, Lens Grammar, and Action Cuts

- **Frame:** `2.39:1` CinemaScope (`1920x804` or `3840x1608`) at **24 fps** with authentic `180 deg` shutter motion blur (`0.5` frame shutter in Cycles/EEVEE).
- **Lens discipline:**
  - **Towering mass (`24mm-32mm` low angle):** Place camera below waist height looking slightly up so armored figures and corridors loom overhead.
  - **Lethal precision (`75mm-135mm` telephoto):** Compress corridor depth, isolate visors, weapon sights, fingers on triggers, and sparks in shallow depth of field (`f/2.0-f/2.8`).
- **Camera motivation:** Never add random continuous handheld wiggle. Use locked tripod, slow measured dolly/track (`1-3%` drift), or physics-driven impulse shake triggered ONLY by real impacts/explosions.
- **Cut on peak kinetic energy:** Cut 1-2 frames before or directly on impact (breach charge ignition, muzzle flash, armor collision) into the reaction angle so the edit feels physical and relentless.

---

## 3. PBR Micro-Surface Storytelling & Chiaroscuro Lighting

Plastic-looking 3D renders happen when albedo is uniform and ambient light floods every corner:

1. **Layered PBR roughness (never flat values):**
   - Drive `Roughness` (`0.18-0.72`) and `Bump` with layered procedural noise + ambient occlusion cavity darkening + **bevel/pointiness edge wear** exposing scuffed bare metal along sharp armor seams, gun receivers, and bulkhead doors.
   - Add directional soot/carbon streaks around vents, muzzle brakes, and exhaust ports.
2. **Chiaroscuro corridor lighting (90% shadow, 10% razor light):**
   - Keep world ambient near zero (`strength <= 0.03`). Carve silhouettes with practical overhead fixtures, narrow backlit rim lights along visors/pauldrons, and subtle volumetric haze (`Principled Volume`, anisotropy `0.55-0.72`, density `0.008-0.025`).
3. **1-2 Frame Practical Flashes (Muzzle / Arc / Breach):**
   - Keyframe intense warm/cyan point lights directly at the muzzle or spark origin: `0 W` (frame N-1) -> `60,000-120,000 W` (frame N, sharp specular flash across surrounding walls and visors) -> `18,000 W` (frame N+1) -> `0 W` (frame N+2).
   - Never paste flat 2D lens flares over dark scenes without lighting the 3D geometry around them.

---

## 4. Five-Layer Procedural Cinema SFX Stack (**hildegard-sound**)

Visceral computer-generated SFX (heavy footsteps, heavy weapon cracks, plasma wind-ups, hull breaches, ricochets, servo locks) require **five stacked physical layers**, never a single flat beep or stock noise burst:

1. **Sub-bass chest punch (`30-75 Hz`):** Pitch-swept sine/triangle impulse (`95 Hz -> 34 Hz` over `120-260 ms`) giving physical mass.
2. **Mechanical transient snap (`2-7 kHz`):** Razor-sharp `4-18 ms` metallic latch, bolt strike, or armor crack driving immediate perceived loudness.
3. **Modal metallic body (`180-950 Hz`):** Inharmonic bank of damped resonators (steel plate, gun receiver, armored bulkhead) plus band-passed blast noise.
4. **Physical corridor reflection (`120-600 ms`):** Early slapback echoes + decaying metallic corridor tail anchoring the sound in the room on screen.
5. **Dynamic headroom & pre-impact dip:** Keep corridor drone quiet (`-28` to `-34 dBFS`) and leave a brief `30-80 ms` hush before major breaches/detonations so peaks strike cleanly at `-1.0 dBTP` without brickwall squashing.

```sh
# Generate 48 kHz 24-bit layered procedural cinema SFX stems (zero API keys, offline)
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --list
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset hull_breach --out breach.wav --seed 7
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset weapon_crack --out shot.wav --intensity 0.95
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset heavy_footstep --out step.wav --room-size 0.7
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset plasma_charge --out plasma.wav --duration 2.2
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset corridor_drone --out room.wav --duration 12
```

---

## 5. Blender + Baku (`ba`) Verification Gate Before Full Render

1. Block silhouettes and camera framing first in one warm Baku session (`ba --session <job>`) or headless Blender script (`blender --background --python scene.py`).
2. Render a **4-view clay + lit look-dev sheet** and a **contact-frame strip** (`frame N-2, N-1, N, N+1, N+2` around every footstep, muzzle flash, and impact cut) at 16-32 samples before committing to final high-sample renders.
3. Inspect the rendered frame strip for foot sliding, floating props, unlit muzzle flashes, crushed blacks, and clipping geometry.
4. Verify rendered film motion, sync, and audio peaks with **hildegard-film**'s documentary, sync, and media checkers.
