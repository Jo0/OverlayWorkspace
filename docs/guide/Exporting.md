# Exporting

**Export overlay…** renders the overlay only, never the video with the overlay
burned in. For each range you get three files:

- `name.mp4`: the overlay on black;
- `name_alpha.mp4`: the matte (white = visible);
- `name.overlay.json`: when the overlay starts, in the data and in the clip, and the run it shows (GPS time and any official result you entered), for the run's title card.

## What to export

| Range | You get | Typical use |
|---|---|---|
| Whole video clip | One overlay as long as the loaded clip, placed by the sync | Autocross: one clip per run |
| Every lap | One overlay per lap, with lead-in and run-out | A batch, no video needed |
| Lap N | One lap | A single run or lap |
| Fragment N | One continuous recording | A track session |
| Whole session | Everything | Rarely needed |

Export at your footage's size (3840×2160 for 4K). 59.94 fps is plenty for
gauges. In Chrome or Edge, *Choose folder & export* writes straight into a
folder; other browsers download the files.

## Putting it on the video

In an editor, use `name_alpha.mp4` as the overlay's alpha matte (DaVinci
Resolve: Color page, drag the matte into the node graph, *Add Alpha Output*).

With ffmpeg, where `START` is `video.overlayStartsAt` from the JSON:

```
ffmpeg -i clip.mp4 -itsoffset START -i name.mp4 -itsoffset START -i name_alpha.mp4 -filter_complex "[2]scale=in_range=tv:out_range=pc,format=gray[a];[1][a]alphamerge[ov];[0][ov]overlay=eof_action=pass" -c:a copy out.mp4
```

The matte is limited-range video: the `scale=in_range=tv:out_range=pc` step
makes black fully transparent and white fully opaque.
