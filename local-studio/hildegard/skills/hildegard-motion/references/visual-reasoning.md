# Let the viewer make a prediction

Pick the part people usually get wrong. What two plausible answers would look different on screen?
If you need to know what the audience already understands, ask one question that changes the demonstration.
Otherwise make a short, silent test of the hardest moment first. Skip the puzzle when a direct demonstration
would serve better, especially for urgent instructions.

## Find the shot that does the explaining

A bicycle wheel rolls past a chalk mark. Where does a dot on its rim go next? Draw the viewer's guess
on a separate layer. Lock the camera to the ground. For a wheel of radius R rolling right without slipping
from contact at the origin, use x = R(t − sin t), y = R(1 − cos t), with t in radians and y pointing up.
Invert y only when drawing to screen. At π the dot reaches height 2R. At 2π it touches down at x = 2πR.
Leave a trail, then ride along with the axle. The same dot now draws a circle. Keep the ground marks in view
until the camera change is clear. A slipping wheel needs a different model.

A software demo can use a very different rhythm. Type a typo into a search box. Let the viewer see the empty
result. Replay the same input with one correction rule enabled. Keep the query visible as the result appears.
Try a real, similarly spelled name the rule should leave alone. Show the failure if it changes that name.
Use fixture data and capture the actual output. A mock screen can explain a proposal if labeled as such.

For a longer piece, let a familiar object do a new job as the scale changes. A street drain becomes the
entrance to a cutaway, then a node in a map. Match its position and direction of flow across the cut.
Give the viewer time to locate it before adding labels. Use geometry, occlusion and parallax for a camera
move through depth. For a flat map, a clean cut may work better. Bring back the opening situation with
one unfamiliar constraint. Can someone predict what happens without the narrator?

## Direct the attention

- Use the audience's first guess to choose what to hide. Check captions, reflections, thumbnails and
  sound for spoilers. Leave room for a real answer. Shorten the pause if test viewers start looking away.
- Carry a sound across a cut only if its source still makes sense. Place a contact sound at contact.
  Compare against silence at matched dialogue level. Check on a small speaker and in mono. Supply a visual
  equivalent for a sound clue and a spoken or written explanation for a purely visual one.
- Check claims against primary records. Keep units, dates, uncertainties and boundaries visible where
  they affect the inference. Label simulated probabilities and projections. Never present a dramatized
  guess as a measurement. If the film claims changing a line changes an image, rerun that edit.
- Show a rough cut once without explanation. Ask what changed and why. Test another case with a different
  surface appearance. If people recall the spectacle but miss the mechanism, remove a competing movement
  or change the viewpoint and try again. Record which misunderstanding survived. Without a viewer, report
  the comprehension check as untested.

## Check the actual reveal

Render a short shot twice with identical camera, seed, exposure, fonts, frame times and grade. In the
control, hide only the clue and its intended effects. Use lossless RGB masters such as FFV1 with bgr0.
Keep shadows and reflections inside the declared area or plan a separate test for them. Avoid full-frame
regions that would hide collateral changes. Choose the smallest meaningful pixel count at delivery size.

For a dot that first appears on frame 24 and stays for at least 12 frames in a 320 by 180 shot, run
this from the skill folder with Python, PyAV and NumPy installed.

```sh
python3 -B <folder>/scripts/check_reveal.py shot.mkv hidden.mkv --first 24 --hold 12 --box 48 36 144 132 --pixels 20
```

Frame numbers start at zero. The box includes the left and top edges and excludes the right and bottom.
The check compares 8-bit RGB samples exactly. It accepts decoded rgb24, bgr24, bgr0 and rgb0.
It rejects higher precision, alpha and YUV. For those masters use a native sample comparison.
Converting to 8-bit first could hide a change. Before the cue the frames must match everywhere.
During the hold each frame must reach the pixel count. Afterward the cue may remain or disappear.
Outside the box the frames must always match. For a moving clue, split the test into shots or choose a
box covering its path. Align timestamps and cut lengths before comparing.

A pass only localizes differences. A nearly invisible change can pass. Watch the final encode at normal
speed and at phone size. Check contrast, direction, caption timing and the first frame where a person
can actually recognize the answer. A model without vision can supply the measurements and frame numbers
for inspection. It must leave any unseen visual judgment open.
