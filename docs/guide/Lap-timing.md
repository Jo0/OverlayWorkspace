# Lap timing

The Data panel lists the laps (runs, at autocross) found in your file. Its
settings change what the gauges *show*; they don't choose what gets exported.

- **Skip** leaves a lap out of "best" and out of the comparison, e.g. a lap
  that wasn't a run. It still has its own timer and still exports.
- **Official results** holds what the timing sheet says: the official time,
  cones, and off course / DNF / DSQ / rerun. Type them in or paste your row
  from the results page. Best and the comparison then go by the time as it
  counts, so a clean run beats a faster one with cones.
- **Cmp** picks the lap that deltas compare against. By default it's the
  session's best.
- **Compare to theoretical** compares against your theoretical best: the
  fastest time through each part of the lap, from any lap. Each lap is cut
  into equal parts (*Sections per lap* in the template details).
- **Start/finish lines…** places the lines yourself when the file has no laps,
  or the wrong ones.

## Deltas

- The **Delta** element shows time gained or lost against a comparison.
- The **Delta pane** shows up to three: against the session best (Δ SESSION),
  the best lap before this one (Δ BEST, what a live lap timer would show) and
  the theoretical best (Δ THEO).
- The **track map** can color the driven part green where you gained and red
  where you lost.
- The **lap timer** can turn green while you're ahead and red while behind.

Skip ticks and official results are kept in this browser for that file.
