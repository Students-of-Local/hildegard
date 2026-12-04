I wrote this without rendering it, so treat the first render as the real check.

```openscad
// Leash hook: 25 mm flat leash, two #8 wood screws, PETG on a 0.4 mm nozzle, no supports.
// Millimetres. Z points out of the wall; the plate's back face is on z = 0.

/* [Leash] */
strap_w  = 25;     // given: leash width
clr      = 2.5;    // slack per side so the strap slides freely, assumed
hook_w   = strap_w + 2 * clr;   // 30: width of the hook along the strap

/* [Plate and screws] */
plate_w  = 48;     // assumed
plate_h  = 28;     // assumed
plate_t  = 5;      // assumed, enough to seat a flat head
screw_x  = 16;     // screws 32 mm apart, assumed
screw_y  = 14;     // centred on the plate
shank_d  = 4.3;    // #8 clearance hole, assumed (check the screw's sheet)
head_d   = 8.6;    // #8 flat head, 90 degree countersink, assumed

/* [Arm] */
arm_l    = 28;     // wall to tip, assumed: clears door trim
arm_t    = 8;      // thickness of the arm
lip_out  = 6;      // how far the lip reaches back toward the plate
lip_drop = 8;      // lip underside slopes at about 53 degrees, so it prints unsupported

eps = 0.01;
$fn = $preview ? 32 : 96;

// The hook's profile, drawn in (Y, Z). The arm rises in Z; the lip sits at the top.
module profile() {
    y0 = screw_y - arm_t / 2;
    y1 = screw_y + arm_t / 2;
    ztop = plate_t + arm_l;
    polygon([
        [y0, plate_t - eps],
        [y1, plate_t - eps],
        [y1, ztop],
        [y0 - lip_out, ztop],
        [y0, ztop - lip_drop]
    ]);
}

// Extrude the profile across the strap's width (X).
module hook() rotate([90, 0, 90]) linear_extrude(height = hook_w, center = true) profile();

module plate() translate([-plate_w / 2, 0, 0]) cube([plate_w, plate_h, plate_t]);

// Clearance hole plus a 90 degree countersink opening outward.
module countersink(x) {
    hc = (head_d - shank_d) / 2;
    translate([x, screw_y, -1]) cylinder(d = shank_d, h = plate_t + 2);
    translate([x, screw_y, plate_t - hc]) cylinder(h = hc + 0.5, d1 = shank_d, d2 = head_d + 1);
}

// Cut the holes from the plate before adding the hook, so the hook root stays solid.
union() {
    difference() {
        plate();
        countersink(-screw_x);
        countersink(screw_x);
    }
    hook();
}

echo(size = [plate_w, plate_h, plate_t + arm_l], hook_w = hook_w, tip_z = plate_t + arm_l);
```

## How to print it

- **Orientation:** export as-is and print with the plate's back face on the bed. The arm points straight up. Nothing overhangs except the lip's underside, which slopes at about 53°, so no supports are needed.
- **PETG settings (typical, check your filament sheet):** nozzle 240–250 °C, bed 80–85 °C, part-cooling fan 30–50 %, 0.2 mm layers, 4–5 perimeters, 40–60 % gyroid infill.
- **Why 5 perimeters:** the arm carries the leash's bending load at its root, and that stress runs across the layers, which is the weak direction. Extra walls and infill help.
- **Brim:** add a 5 mm brim or use a stick, since the footprint is small relative to the 33 mm height.

## How to check it before you print

1. **Render and read the output.** Run:
   ```sh
   openscad --hardwarnings -o hook.stl hook.scad
   ```
   It should print no ERROR or WARNING lines and write `hook.stl`. The echo should show `size = [48, 28, 33]`. If you have the Hildegard tools, you can submit the file instead.
2. **Check the plate-only print.** Print just the plate (comment out `hook()`) and fit a #8 screw into both countersinks. The head should sit flush or just below the surface.
3. **Test in scrap wood first.** Drill pilot holes into a scrap piece of the same species as your door frame, then screw the plate in. Its back face should sit flat, with no rocking.
4. **Mount into solid wood.** Use the jamb or a stud, not thin casing trim or hollow spots. Two #8 screws in softwood hold a moderate load, but a large dog pulling hard can overload them.
5. **Load test.** Hang a load equal to your heaviest realistic pull (a bag or a weight on the leash) and check for visible flex or movement of the plate. If the arm bends visibly, print it again with more walls or a longer plate.

## What's measured and what's assumed

- **Given:** 25 mm strap width.
- **Assumed:** the #8 clearance hole (4.3 mm), the flat-head countersink (8.6 mm), the plate and arm dimensions, and the 2.5 mm slack per side. Check each against your screws, your leash, and the actual door trim.
