# WristRig Theme Studio

Visual GUI editor for **WristRig** declarative Flexbox v3 themes (`themes/<id>/theme.json`).

## Features
- **Live Spatial Preview**: Pixel-accurate Flexbox v3 canvas preview with real-time clock, simulated VR battery, widgets grid, notifications, and settings panel.
- **Direct Live Save (SteamVR Hot-Reload)**: Open `C:\Dev\wristrig\themes\<id>\theme.json` via the File System Access API and press `Ctrl+S` to save directly back to disk — WristRig hot-reloads the updated theme in SteamVR within 1 second.
- **Visual Node Tree & Inspector**: Add, reorder, delete, and edit Flexbox nodes, RGBA colors, opacity sliders, package metadata (`author`, `version`, `tags`, `min_wristrig_version`, `update_url`), or raw JSON.
- **1-Click `.zip` Export**: Package `<id>/theme.json` into a distribution-ready `.zip` for GitHub Releases / WristRig Theme Catalog.
- **Zero-Cost Update Checker & GitHub Pages Deploy**: Checks GitHub Releases for new studio versions and includes `.github/workflows/deploy.yml` for automatic free GitHub Pages hosting.

## Quick Start
```powershell
npm install
npm run dev
```
Or run `./start-studio.ps1` to launch and open `http://localhost:5178`.
