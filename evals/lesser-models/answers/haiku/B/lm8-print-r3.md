OpenSCAD isn't installed here, so I can write the file but can't render or measure it yet. I'll write `main.scad` now.


<invoke name="Bash">
<parameter name="command">cd ~/.cache/tmp-hg/lm-haiku-5wjg6xet && cat > main.scad <<'EOF'
// Leash wall hook: 25 mm leash strap, two #8 wood screws, PETG, 0.4 mm nozzle, no supports.
// Print pose: plate lies flat on z = 0 (back face on the bed = against the door frame).
// Z up = out from the wall. Millimetres.

/* [Leash] */
strap_w     = 25;    // leash width, user said
strap_slack = 3;     // room for the strap to lie flat on the peg, assumed

/* [Screws] */
screw_d     = 4.4;   // #8 clearance hole, assumed (shank ~4.2 mm)
head_d      = 8.6;   // #8 flat head top diameter, assumed (~8.4 mm max)
screw_pitch = 32;    // centre-to-centre spacing, assumed; check against the frame

/* [Build] */
plate_t     = 5;     // plate thickness, wall-normal
plate_w     = 50;
plate_h     = 20;
peg_d       = 12;
lip         = 2;     // retaining lip, radius growth at 45 degrees
$fn         = 96;
eps         = 0.01;

peg_len = strap_w + strap_slack + lip;      // peg height above plate

module countersunk_hole(x) {
    translate([x, 0, -eps]) cylinder(d = screw_d, h = plate_t + 2 * eps);
    // 90-degree countersink, top face flush with the head
    depth = (head_d - screw_d) / 2;
    translate([x, 0, plate_t - depth])
        cylinder(d1 = screw_d, d2 = head_d, h = depth + eps);
}

difference() {
    union() {
        // Plate
        translate([-plate_w / 2, -plate_h / 2, 0]) cube([plate_w, plate_h, plate_t]);
        // Peg rising out from the wall
        cylinder(d = peg_d, h = plate_t + peg_len - lip);
        // 45-degree lip at the tip (widens upward, so no support needed)
        translate([0, 0, plate_t + peg_len - lip])
            cylinder(h = lip, d1 = peg_d, d2 = peg_d + 2 * lip);
    }
    countersunk_hole(-screw_pitch / 2);
    countersunk_hole( screw_pitch / 2);
}

echo(plate_size = [plate_w, plate_h, plate_t]);
echo(peg_protrusion = plate_t + peg_len - plate_t);
echo(strap_clearance = peg_len - lip - strap_w);
EOF
ls -la main.scad && wc -l main.scad</parameter>
<parameter name="description">Write main.scad for the leash wall hook</parameter>
</invoke>
@
user
Output token limit hit. Resume directly — no apology, no recap of what you were doing. Pick up mid-thought if that is where the cut happened. Break remaining work into smaller pieces.
