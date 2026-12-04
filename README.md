# BlockOut JS - Web Edition

A faithful, modern JavaScript & WebGL port of the classic 3D falling-blocks puzzle game **BlockOut**.

Built with pure ES6+ modules and Three.js, this game runs entirely client-side in any modern web browser—**zero installation, zero build tools required**.

![BlockOut Retro Icon](assets/icon_128.png)

---

## ✨ Features

* **Authentic 3D Gameplay**:
  * 3D wireframe pit tunnel with depth rings and floor grid.
  * **3 Classic Polycube Sets**: **Flat Fun** (8 pieces), **Basic 3D** (10 pieces), and **Extended 3D** (all 41 distinct 3D polycubes up to 5 cubes).
  * Screen-space 90° rotations along X, Y, and Z axes (Pitch, Yaw, Roll) with smooth 3D interpolation.
  * Wall-kick + block-collision nudging, lock delay grace period, soft drop, hard drop, and collision sparks.
  * Layer-clear flash effects, floating score popups, arcade banners, and subtle camera shake.
  * Authentic BlockOut scoring formula with drop distance bonus, level factors, piece-set scaling, and depth scaling.
* **Pure Static Web Architecture**:
  * **Zero Setup / Zero Build**: Three.js loads via ES module import map from jsDelivr CDN, with clear diagnostics if opened via `file://` or offline.
* **In-Page Settings & Full Theme Support**:
  * Customizable pit dimensions (Width: 3–7, Length: 3–7, Depth: 6–18).
  * 4 Difficulty levels: **Easy** (Level 0), **Normal** (Level 2), **Hard** (Level 4), and **Extreme** (Level 6).
  * Configurable initial step times per difficulty (0.1s to 20.0s, applied immediately).
  * Full-UI Themes: **Modern Default**, **Dark Theme**, and **Classic BlockOut 2 (DOS)**.
  * Color-by-layer depth toggle and **3D Isometric Next-Piece Preview** toggle.
  * Settings auto-persist to `localStorage`.
* **Per-Mode High Scores & Top-5 Leaderboard**:
  * Tracks top 5 runs per `(pit dimensions, piece set, difficulty)` combination in `localStorage`.
* **Web Audio Sound Effects**:
  * Prefetched retro audio suite (12 WAV effects including multi-layer clear, pit empty, level-up, and new high-score variants).
* **Visual Assistants**:
  * **Responsive Left-Side Layer Tower**: HiDPI depth meter with live falling-piece depth highlight.
  * **3D Isometric Next-Piece Preview**: Shaded 3D preview for both flat and 3D polycubes.
  * **Ghost Piece**: Semi-transparent landing projection.
  * **Responsive UI**: Desktop and mobile layouts with unified on-screen touch controls.

---

## 🎮 Controls

| Action | Keyboard | Touch / Mobile |
| :--- | :--- | :--- |
| **Move Left / Right** | `←` / `→` | On-screen `←` / `→` |
| **Move Up / Down** | `↑` / `↓` | On-screen `↑` / `↓` |
| **Pitch (X-Axis)** | `W` / `S` (or Numpad `8` / `2`) | `Pitch ↑` / `Pitch ↓` |
| **Yaw (Y-Axis)** | `A` / `D` (or Numpad `4` / `6`) | `Yaw ←` / `Yaw →` |
| **Roll (Z-Axis)** | `Q` / `E` (or Numpad `7` / `9`) | `Roll ↺` / `Roll ↻` |
| **Soft Drop (1 layer)** | `Shift` / `C` / `Enter` / Numpad `0` | `STEP` Button |
| **Hard Drop** | `Spacebar` | `DROP` Button |
| **Pause / Resume** | `P` or `Esc` | Pause Button |
| **Restart Game** | `R` | Restart Button |

---

## 🚀 Running Locally

Because ES modules are subject to browser CORS policies when opened directly via `file://`, serve the directory over HTTP:

```bash
# Start local server (PHP):
make serve
# Or with Python:
python3 -m http.server 8080
```

Then open your browser at:
```
http://localhost:8080
```

### Makefile Targets
* `make serve` - Starts local PHP HTTP server on port 8080.
* `make check` - Runs syntax verification across all JavaScript files.

---

## 📄 License & Credits

* **Source Code** (`index.html`, `style.css`, `js/`, `Makefile`): Licensed under the [MIT License](LICENSE).
* **Sound Effects** (`assets/sounds/*.wav`): Sourced from **BlockOut II** by Jean-Luc Pons and licensed under the [GNU General Public License v2.0 (GPLv2)](assets/sounds/LICENSE).
* **3D Rendering**: Powered by [Three.js](https://threejs.org/) (MIT License), loaded via jsDelivr CDN.
* **Inspiration**: Based on the classic 1989 3D puzzle game *BlockOut* and the open-source *BlockOut II* remake.
