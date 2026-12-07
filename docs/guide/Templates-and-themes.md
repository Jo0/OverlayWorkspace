# Templates and themes

A **template** is a whole layout: which elements, where, and their settings.
A **theme** is the look they share: named colors, fonts, panel shapes, and
text outline and shadow. Change the theme and every element follows.

## Templates

**New…** shows the bundled templates, drawn with your data:

- **Autocross**, **Track day**, **Rally / point-to-point stage** and **Blank**.
- **AiM inspired**, **Garmin Catalyst inspired**, **RaceChrono inspired**:
  layouts in the style of those products' videos. They are not affiliated
  with AiM, Garmin or RaceChrono.

**Save…** writes your layout as a `.template.json` file; **Open…** loads one.

With nothing selected, the right-hand panel edits the template itself: its
name and what deltas compare against, and under *Template details* the
canvas size and sections per lap.

### Elements without data

A template can show more than your file has: a tach, oil temperature or the
balance meter need the car's own data (CAN bus or OBD), which a GPS-only
lap timer doesn't record. Such an element is left out of the export and
drawn faint in the editor, with a note when you select it, so one template
suits both kinds of data. To keep every element anyway, untick **Leave out
elements without data** under *Template details*.

An element can **stand in** for another (*Position and size* → *Stand-in
for*): it's shown only while that one is left out. The Track day template
uses this for a plain speed number where the tach would be when there's no
RPM.

## Themes

With nothing selected, pick a theme and change its parts:

- **Colors:** named colors every element can use (`text`, `accent`, `good`,
  `bad`…). An element set to `accent` changes when you change accent.
  `good` and `bad` mean gaining and losing time.
- **Fonts:** three roles (display, number, label). **Choose…** opens a picker
  with Google Fonts and your installed fonts.
- **Panels:** the shape behind cards (rectangle, rounded, slanted, cut
  corners…), fill, border and shadow.
- **Text outline and shadow:** keeps text readable over bright footage.

These changes belong to the template. To reuse them, open **Save or open
theme files** and **Save as theme…**; the theme is then in the Theme list for
every template.

One element can differ from the theme: select it and open **Look (this
element only)**.
