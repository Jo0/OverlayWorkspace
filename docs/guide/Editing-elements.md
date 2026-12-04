# Editing elements

Every gauge, number, map and text on the overlay is an *element*. Click one on
the canvas (or in Layers, bottom left) and the right-hand panel shows its
settings.

## Settings

- The main settings are shown first: what the element shows (its *channel*,
  such as `@speed` or `@throttle`), its label and unit.
- **Show as** turns a number into a bar or a dial gauge and back. The channel,
  label, unit and position stay; a sensible range is picked for the channel.
- **More settings** holds the rest: colors, sizes, smoothing, fine-tuning.
- **Position and size** has exact coordinates in design pixels (the canvas is
  4K by default) and buttons to align it to the canvas. Dragging on the
  canvas does the same.
- **Look (this element only)** changes the panel behind this one element
  (shape, corners, fill) without touching the theme.

## Channels

Elements ask for channels by role (`@speed`, `@rpm`, `@coolant_temp`…), so a
layout works with any data that has them. **Browse** next to a channel lists
everything in your file, grouped by device, with each channel's value and
range.

## Selecting several

- Shift-click, drag a box over empty canvas, or Ctrl+A for all.
- Drag any of them to move them all; the handles resize them together.
- The right-hand panel then aligns them and spaces them evenly.
- **Ctrl+G** groups them, **Ctrl+Shift+G** ungroups. A click takes the whole
  group; Ctrl-click or double-click picks one element in it.

## Keys

| Key | Does |
|---|---|
| Arrow keys | Nudge 1 px (Shift: 10 px) |
| Alt while dragging | Turn snapping off |
| Shift while resizing | Keep proportions |
| Ctrl+D | Duplicate |
| Delete | Delete |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Esc | Select nothing |
