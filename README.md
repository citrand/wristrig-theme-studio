# WristRig Theme Studio

Visual editor for **WristRig** themes (`themes/<id>/theme.json`), built for people who do not write JSON.
You place parts on a stage, choose what each button does from a list, and watch the screens connect in a map.

## What you work with
- **Screens** — the wrist panel, each floating window, and each popup. Every screen has its own canvas.
- **Parts** — drag them from the palette onto the stage. Free-placed parts can go anywhere, overlap, and be resized
  with handles; alignment guides appear while dragging. Existing auto-arranged (Flexbox) themes open as they are,
  and any container can be switched between "free", "side by side" and "stacked" without the layout jumping.
- **Frames** — a screen's states, shown as thumbnails along the bottom like a timeline. Parts either belong to one
  frame or are shared by all frames.
- **Actions** — "when pressed": switch frame, open / close a window, open a popup, open an app, and so on. No command
  strings to type.
- **Transition map** — every screen and frame as a box, with a line for each button or swipe that leads to another.
- **Test play** — click through the theme in the browser to check the navigation.
- **Load meter** — a rough indication of how heavy the theme is in VR (canvas size, part count, live video).

## Saving
- **Save** writes straight into the theme folder (Chromium browsers). A running WristRig with `hot_reload` picks the
  change up in about a second. The first save of a new theme asks for WristRig's `themes` folder.
- **Export** produces a catalog-ready `<id>-v<version>.zip` including the images the theme uses.
- A theme that uses free placement is saved with `min_wristrig_version` set to the first engine release that
  supports it.

## Development
```powershell
npm install
npm run dev
```
Or run `./start-studio.ps1` to launch and open `http://localhost:5178`.

| Path | Role |
|---|---|
| `src/model.ts` | Document model: screens, frames, addressing, commands, load estimate |
| `src/ops.ts` | Editing operations on the part tree |
| `src/catalog.ts` | Part catalog: defaults and editable fields per part type |
| `src/render/ScreenView.tsx` | DOM approximation of the engine's layout and drawing |
| `src/components/Stage.tsx` | Direct manipulation: select, move, resize, reorder, drop |
| `src/components/Properties.tsx`, `fields.tsx` | Part / screen / theme settings |
| `src/components/Filmstrip.tsx`, `FlowMap.tsx` | Frames strip and transition map |
| `src/io.ts` | Open / save / export |
| `src/locales/ja.ts` | All UI text |