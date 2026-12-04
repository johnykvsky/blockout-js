/**
 * BlockOut JS - UI Manager: HUD, 3D Isometric Preview, Responsive Layer Tower,
 *               Themes, Start Screen, Leaderboard, Score Popups & Settings Modal
 */

import { DIFFICULTY_NAMES, PIECE_SET_SHORT_NAMES, THEMES } from './types.js';
import { StorageManager } from './storage.js';
import { GameState } from './game.js';

function shadeHex(hex, factor) {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
    const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
    return `rgb(${r}, ${g}, ${b})`;
}

export class UIManager {
    constructor(game, renderer, audio, onConfigChanged) {
        this.game = game;
        this.renderer = renderer;
        this.audio = audio;
        this.onConfigChanged = onConfigChanged;

        // DOM elements
        this.scoreEl = document.getElementById('hud-score');
        this.highScoreEl = document.getElementById('hud-highscore');
        this.highScoreLabelEl = document.getElementById('hud-highscore-label');
        this.levelEl = document.getElementById('hud-level');
        this.linesEl = document.getElementById('hud-lines');
        this.cubesEl = document.getElementById('hud-cubes');
        this.pitInfoEl = document.getElementById('hud-pit-info');
        this.difficultyEl = document.getElementById('hud-difficulty');

        this.fxLayer = document.getElementById('fx-layer');
        this.startOverlay = document.getElementById('start-overlay');
        this.pauseOverlay = document.getElementById('pause-overlay');
        this.gameOverOverlay = document.getElementById('gameover-overlay');
        this.gameOverScoreEl = document.getElementById('gameover-score');
        this.gameOverHighEl = document.getElementById('gameover-highscore');
        this.gameOverNewRecordEl = document.getElementById('gameover-new-record');
        this.leaderboardWrapEl = document.getElementById('gameover-leaderboard-wrap');
        this.leaderboardEl = document.getElementById('gameover-leaderboard');

        // Canvases
        this.previewCanvas = document.getElementById('preview-canvas');
        this.previewCtx = this.previewCanvas ? this.previewCanvas.getContext('2d') : null;
        this.previewContainer = document.getElementById('preview-container');
        this.previewNameEl = document.getElementById('preview-name');

        this.towerWrap = document.getElementById('tower-canvas-wrap');
        this.towerCanvas = document.getElementById('tower-canvas');
        this.towerCtx = this.towerCanvas ? this.towerCanvas.getContext('2d') : null;

        // Modals & Buttons
        this.settingsModal = document.getElementById('settings-modal');
        this.btnSettings = document.getElementById('btn-settings');
        this.btnPause = document.getElementById('btn-pause');
        this.btnRestart = document.getElementById('btn-restart');
        this.btnResume = document.getElementById('btn-resume');
        this.btnPlayAgain = document.getElementById('btn-play-again');
        this.btnStartGame = document.getElementById('btn-start-game');

        this.volumeInput = document.getElementById('cfg-sound-volume');
        this.volumeValEl = document.getElementById('cfg-sound-volume-val');

        this.wasPlayingBeforeSettings = false;

        // Dirty tracking so we don't thrash DOM or redraw 2D canvases 60x/sec
        this.lastHudSignature = '';
        this.lastPreviewKey = '';
        this.lastTowerKey = '';

        this.setupEventListeners();
        this.applyTheme(this.game.config.theme);
        this.syncStartPills();

        if (typeof ResizeObserver !== 'undefined' && this.towerWrap) {
            this.towerObserver = new ResizeObserver(() => {
                this.lastTowerKey = '';
                this.renderLayerTower();
            });
            this.towerObserver.observe(this.towerWrap);
        }
    }

    isSettingsOpen() {
        return !!(this.settingsModal && this.settingsModal.style.display === 'flex');
    }

    applyTheme(themeName) {
        const theme = THEMES[themeName] || THEMES.default;
        const root = document.documentElement.style;
        root.setProperty('--bg-dark', theme.hud_bg_dark || theme.background);
        root.setProperty('--sidebar-bg', theme.hud_background);
        root.setProperty('--border-color', theme.hud_border);
        root.setProperty('--accent-blue', theme.hud_title);
        root.setProperty('--accent-teal', theme.hud_teal || theme.pit_opening);
        root.setProperty('--accent-gold', theme.hud_score);
        root.setProperty('--text-muted', theme.hud_label);
        root.setProperty('--text-main', theme.hud_text || '#f0f4f8');

        // Force 2D panels to redraw in new theme colors
        this.lastPreviewKey = '';
        this.lastTowerKey = '';
    }

    static showBootError(title, message, hint = '') {
        const overlay = document.getElementById('boot-error-overlay');
        if (!overlay) return;
        const titleEl = document.getElementById('boot-error-title');
        const msgEl = document.getElementById('boot-error-message');
        const hintEl = document.getElementById('boot-error-hint');
        if (titleEl) titleEl.textContent = title;
        if (msgEl) msgEl.textContent = message;
        if (hintEl) hintEl.innerHTML = hint;
        overlay.style.display = 'flex';
    }

    setupEventListeners() {
        const blurAnd = (fn) => (e) => {
            if (e && e.currentTarget && typeof e.currentTarget.blur === 'function') {
                e.currentTarget.blur();
            }
            fn(e);
        };

        if (this.btnSettings) {
            this.btnSettings.addEventListener('click', blurAnd(() => this.openSettings()));
        }
        if (this.btnPause) {
            this.btnPause.addEventListener('click', blurAnd(() => {
                this.audio.resume();
                this.game.toggle_pause();
            }));
        }
        if (this.btnResume) {
            this.btnResume.addEventListener('click', blurAnd(() => {
                this.audio.resume();
                this.game.toggle_pause();
            }));
        }
        if (this.btnRestart) {
            this.btnRestart.addEventListener('click', blurAnd(() => {
                this.audio.resume();
                this.game.reset(true);
            }));
        }
        if (this.btnPlayAgain) {
            this.btnPlayAgain.addEventListener('click', blurAnd(() => {
                this.audio.resume();
                this.game.reset(true);
            }));
        }
        if (this.btnStartGame) {
            this.btnStartGame.addEventListener('click', blurAnd(() => {
                this.audio.resume();
                this.game.start();
            }));
        }

        // Start screen quick-select pills
        const setPills = document.getElementById('start-set-pills');
        if (setPills) {
            setPills.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-set]');
                if (!btn) return;
                btn.blur();
                const newCfg = { ...this.game.config, piece_set: btn.dataset.set };
                StorageManager.saveConfig(newCfg);
                if (this.onConfigChanged) this.onConfigChanged(newCfg, false);
                this.syncStartPills();
            });
        }

        const diffPills = document.getElementById('start-diff-pills');
        if (diffPills) {
            diffPills.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-diff]');
                if (!btn) return;
                btn.blur();
                const newCfg = { ...this.game.config, difficulty: btn.dataset.diff };
                StorageManager.saveConfig(newCfg);
                if (this.onConfigChanged) this.onConfigChanged(newCfg, false);
                this.syncStartPills();
            });
        }

        // Settings modal controls
        const btnClose = document.getElementById('modal-close');
        const btnCancel = document.getElementById('btn-cancel-settings');
        const btnSave = document.getElementById('btn-save-settings');
        const btnResetConfig = document.getElementById('btn-reset-defaults');
        const btnResetScores = document.getElementById('btn-reset-highscores');

        if (btnClose) btnClose.addEventListener('click', blurAnd(() => this.closeSettings(true)));
        if (btnCancel) btnCancel.addEventListener('click', blurAnd(() => this.closeSettings(true)));
        if (btnSave) btnSave.addEventListener('click', blurAnd(() => this.saveSettings()));
        if (btnResetConfig) btnResetConfig.addEventListener('click', blurAnd(() => this.resetDefaultSettings()));
        if (btnResetScores) btnResetScores.addEventListener('click', blurAnd(() => this.resetHighScores()));

        // Close settings when clicking backdrop
        if (this.settingsModal) {
            this.settingsModal.addEventListener('click', (e) => {
                if (e.target === this.settingsModal) {
                    this.closeSettings(true);
                }
            });
        }

        // Live volume readout in settings
        if (this.volumeInput && this.volumeValEl) {
            this.volumeInput.addEventListener('input', () => {
                this.volumeValEl.textContent = `${Math.round(parseFloat(this.volumeInput.value) * 100)}%`;
            });
        }
    }

    syncStartPills() {
        const cfg = this.game.config;
        document.querySelectorAll('#start-set-pills [data-set]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.set === cfg.piece_set);
        });
        document.querySelectorAll('#start-diff-pills [data-diff]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.diff === cfg.difficulty);
        });
    }

    handleGameEvents(events) {
        if (!events || events.length === 0) return;

        for (const ev of events) {
            if (ev.type === 'shake') {
                this.renderer.addShake(ev.intensity || 0.15);
            } else if (ev.type === 'score_popup' && ev.points > 0) {
                this.spawnPopup(`+${ev.points}`, !!ev.big);
            } else if (ev.type === 'banner' && ev.text) {
                this.spawnBanner(ev.text, ev.style || 'blue');
            }
        }
    }

    spawnPopup(text, big = false) {
        if (!this.fxLayer) return;
        const el = document.createElement('div');
        el.className = big ? 'fx-popup fx-big' : 'fx-popup';
        el.textContent = text;
        this.fxLayer.appendChild(el);
        el.addEventListener('animationend', () => el.remove(), { once: true });
    }

    spawnBanner(text, style = 'blue') {
        if (!this.fxLayer) return;
        const el = document.createElement('div');
        el.className = `fx-banner fx-style-${style}`;
        el.textContent = text;
        this.fxLayer.appendChild(el);
        el.addEventListener('animationend', () => el.remove(), { once: true });
    }

    updateHUD(force = false) {
        if (!this.game) return;

        const sig = [
            this.game.hud_version,
            this.game.state,
            this.game.score,
            this.game.get_high_score(),
            this.game.level,
            this.game.lines_cleared,
            this.game.cubes_placed,
            this.game.step_time.toFixed(2),
            this.game.config.preview_next_piece,
            this.game.config.theme
        ].join('|');

        if (force || sig !== this.lastHudSignature) {
            this.lastHudSignature = sig;

            const scoreStr = String(this.game.score).padStart(8, '0');
            const highStr = String(this.game.get_high_score()).padStart(8, '0');

            if (this.scoreEl) this.scoreEl.textContent = scoreStr;
            if (this.highScoreEl) this.highScoreEl.textContent = highStr;
            if (this.highScoreLabelEl) {
                this.highScoreLabelEl.textContent = `HIGH SCORE (${DIFFICULTY_NAMES[this.game.difficulty]})`;
            }

            if (this.levelEl) this.levelEl.textContent = this.game.level;
            if (this.linesEl) this.linesEl.textContent = this.game.lines_cleared;
            if (this.cubesEl) this.cubesEl.textContent = this.game.cubes_placed;

            if (this.pitInfoEl) {
                const setLabel = PIECE_SET_SHORT_NAMES[this.game.piece_set] || 'Basic';
                this.pitInfoEl.textContent = `PIT: ${this.game.pit.w}x${this.game.pit.h}x${this.game.pit.d} · ${setLabel}`;
            }

            if (this.difficultyEl) {
                const diffName = DIFFICULTY_NAMES[this.game.difficulty];
                const stepStr = this.game.step_time.toFixed(2);
                this.difficultyEl.textContent = `DIFFICULTY: ${diffName} (${stepStr}s)`;
                this.difficultyEl.className = `difficulty-badge diff-${this.game.difficulty}`;
            }

            if (this.btnPause) {
                this.btnPause.textContent = (this.game.state === GameState.Paused) ? 'Resume' : 'Pause';
            }

            // Overlays
            if (this.startOverlay) {
                this.startOverlay.style.display = (this.game.state === GameState.Ready) ? 'flex' : 'none';
                if (this.game.state === GameState.Ready) {
                    this.syncStartPills();
                }
            }
            if (this.pauseOverlay) {
                this.pauseOverlay.style.display = (this.game.state === GameState.Paused) ? 'flex' : 'none';
            }
            if (this.gameOverOverlay) {
                const isGameOver = (this.game.state === GameState.GameOver);
                this.gameOverOverlay.style.display = isGameOver ? 'flex' : 'none';
                if (isGameOver) {
                    if (this.gameOverScoreEl) this.gameOverScoreEl.textContent = this.game.score.toLocaleString();
                    if (this.gameOverHighEl) this.gameOverHighEl.textContent = this.game.get_high_score().toLocaleString();
                    if (this.gameOverNewRecordEl) {
                        this.gameOverNewRecordEl.style.display = this.game.new_record_achieved ? 'inline-block' : 'none';
                    }
                    this.renderLeaderboard();
                }
            }
        }

        // Left sidebar 2D panels (internally dirty-checked)
        this.renderPreviewPanel();
        this.renderLayerTower();
    }

    renderLeaderboard() {
        if (!this.leaderboardWrapEl || !this.leaderboardEl) return;
        const list = this.game.leaderboard || [];
        if (list.length === 0) {
            this.leaderboardWrapEl.style.display = 'none';
            return;
        }

        this.leaderboardWrapEl.style.display = 'block';
        this.leaderboardEl.innerHTML = '';

        list.forEach((entry, idx) => {
            const li = document.createElement('li');
            li.className = 'leaderboard-item' + (idx === this.game.last_record_rank ? ' highlight' : '');
            const left = document.createElement('span');
            left.textContent = `#${idx + 1}  LVL ${entry.level} · ${entry.lines}L`;
            const right = document.createElement('span');
            right.className = 'lb-score';
            right.textContent = Number(entry.score).toLocaleString();
            li.appendChild(left);
            li.appendChild(right);
            this.leaderboardEl.appendChild(li);
        });
    }

    /**
     * Render next piece in shaded 3D isometric projection (works cleanly for 2D & 3D polycubes).
     */
    renderPreviewPanel() {
        if (!this.previewCanvas || !this.previewCtx) return;
        const visible = this.game.config.preview_next_piece;

        if (this.previewContainer) {
            this.previewContainer.style.display = visible ? 'flex' : 'none';
        }
        if (!visible) return;

        const next = this.game.next_piece;
        if (!next || !next.cubes) return;

        const previewKey = `${next.id}_${next.name}_${this.game.config.theme}`;
        if (this.lastPreviewKey === previewKey) return;
        this.lastPreviewKey = previewKey;

        if (this.previewNameEl) {
            this.previewNameEl.textContent = next.name;
        }

        // HiDPI backing store
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = 156;
        const cssH = 118;
        if (this.previewCanvas.width !== Math.round(cssW * dpr) || this.previewCanvas.height !== Math.round(cssH * dpr)) {
            this.previewCanvas.width = Math.round(cssW * dpr);
            this.previewCanvas.height = Math.round(cssH * dpr);
        }

        const ctx = this.previewCtx;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        // Isometric projection axes:
        // Screen X = (x - y) * cos30 * size
        // Screen Y = (x + y) * sin30 * size - z * size
        const cos30 = 0.8660254;
        const sin30 = 0.5;

        // Compute projected bounding box for unit size = 1 to auto-fit any 1..5 cube polycube
        const project = (x, y, z, s) => ({
            px: (x - y) * cos30 * s,
            py: (x + y) * sin30 * s - z * s
        });

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const c of next.cubes) {
            // Check 8 corners of unit cube [x..x+1, y..y+1, z..z+1]
            for (let dx = 0; dx <= 1; dx++) {
                for (let dy = 0; dy <= 1; dy++) {
                    for (let dz = 0; dz <= 1; dz++) {
                        const p = project(c.x + dx, c.y + dy, c.z + dz, 1);
                        if (p.px < minX) minX = p.px;
                        if (p.px > maxX) maxX = p.px;
                        if (p.py < minY) minY = p.py;
                        if (p.py > maxY) maxY = p.py;
                    }
                }
            }
        }

        const spanX = Math.max(1, maxX - minX);
        const spanY = Math.max(1, maxY - minY);
        const pad = 14;
        const size = Math.min(22, (cssW - pad * 2) / spanX, (cssH - pad * 2) / spanY);

        const offsetX = cssW * 0.5 - ((minX + maxX) * 0.5) * size;
        const offsetY = cssH * 0.5 - ((minY + maxY) * 0.5) * size;

        // Painter's algorithm sort: draw farthest cubes first (smallest x + y + z)
        const sorted = [...next.cubes].sort((a, b) => (a.x + a.y + a.z) - (b.x + b.y + b.z));

        const baseHex = this.renderer.getPieceColorHex(next.color_index);
        const topColor = shadeHex(baseHex, 1.18);
        const rightColor = shadeHex(baseHex, 0.88);
        const leftColor = shadeHex(baseHex, 0.65);

        const toScreen = (x, y, z) => {
            const p = project(x, y, z, size);
            return [offsetX + p.px, offsetY + p.py];
        };

        const drawQuad = (pts, fill) => {
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.strokeStyle = 'rgba(10, 15, 25, 0.85)';
            ctx.lineWidth = 1;
            ctx.stroke();
        };

        for (const c of sorted) {
            const { x, y, z } = c;
            // Top face (z + 1)
            drawQuad([
                toScreen(x, y, z + 1),
                toScreen(x + 1, y, z + 1),
                toScreen(x + 1, y + 1, z + 1),
                toScreen(x, y + 1, z + 1)
            ], topColor);

            // Right-front face (x + 1)
            drawQuad([
                toScreen(x + 1, y, z),
                toScreen(x + 1, y + 1, z),
                toScreen(x + 1, y + 1, z + 1),
                toScreen(x + 1, y, z + 1)
            ], rightColor);

            // Left-front face (y + 1)
            drawQuad([
                toScreen(x, y + 1, z),
                toScreen(x + 1, y + 1, z),
                toScreen(x + 1, y + 1, z + 1),
                toScreen(x, y + 1, z + 1)
            ], leftColor);
        }
    }

    /**
     * Dynamically sized, HiDPI layer tower showing filled cubes per depth layer
     * plus a subtle live depth marker for the falling piece.
     */
    renderLayerTower() {
        if (!this.towerCanvas || !this.towerCtx || !this.towerWrap) return;

        const cssW = this.towerWrap.clientWidth;
        const cssH = this.towerWrap.clientHeight;
        if (cssW <= 0 || cssH <= 0) return;

        // Track active piece Z span for subtle depth indicator
        const activeCubes = this.game.get_active_cubes();
        let activeMinZ = -1, activeMaxZ = -1;
        if (activeCubes.length > 0) {
            activeMinZ = Infinity;
            activeMaxZ = -Infinity;
            for (const c of activeCubes) {
                if (c.z < activeMinZ) activeMinZ = c.z;
                if (c.z > activeMaxZ) activeMaxZ = c.z;
            }
        }

        const towerKey = `${this.game.pit.version}_${this.game.pit.d}_${this.game.config.theme}_${cssW}x${cssH}_${activeMinZ}-${activeMaxZ}`;
        if (this.lastTowerKey === towerKey) return;
        this.lastTowerKey = towerKey;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);
        if (this.towerCanvas.width !== targetW || this.towerCanvas.height !== targetH) {
            this.towerCanvas.width = targetW;
            this.towerCanvas.height = targetH;
        }

        const ctx = this.towerCtx;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const numLayers = this.game.pit.d;
        if (numLayers <= 0) return;

        const padY = 6;
        const availH = Math.max(40, cssH - padY * 2);
        const slotH = Math.min(34, Math.max(12, Math.floor(availH / numLayers)));
        const totalH = slotH * numLayers;
        const startY = padY + Math.floor((availH - totalH) / 2);
        const maxCubes = this.game.pit.w * this.game.pit.h;
        const fontSize = slotH < 18 ? 9 : 11;

        for (let z = 0; z < numLayers; ++z) {
            const sy = startY + z * slotH;
            const sx = 6;
            const sw = cssW - 12;

            const cubeCount = this.game.pit.line_cube_count(z);
            const occupied = (cubeCount > 0);
            const isActiveLayer = (activeMinZ !== -1 && z >= activeMinZ && z <= activeMaxZ);
            const layerCol = this.renderer.getLayerColorHex(z, numLayers);

            const lvlFromFloor = numLayers - z;
            const lvlStr = String(lvlFromFloor).padStart(2, '0');

            // Active piece depth marker bar on far left
            if (isActiveLayer) {
                ctx.fillStyle = this.renderer.theme.active_wireframe || '#00ffc8';
                ctx.fillRect(1, sy + 2, 3, Math.max(4, slotH - 4));
            }

            // Level number
            ctx.font = `${fontSize}px "Courier New", monospace`;
            ctx.fillStyle = isActiveLayer
                ? (this.renderer.theme.active_wireframe || '#00ffc8')
                : (occupied ? (this.renderer.theme.hud_score || '#ffe578') : 'rgba(140, 170, 200, 0.65)');
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(lvlStr, sx + 2, sy + slotH / 2);

            // Bar dimensions
            const barX = sx + 22;
            const barW = Math.max(20, sw - 24);
            const barH = Math.max(8, slotH - 3);
            const barY = sy + 1;

            if (occupied) {
                ctx.fillStyle = layerCol + '33';
                ctx.fillRect(barX, barY, barW, barH);

                const ratio = cubeCount / maxCubes;
                const fillW = Math.max(4, Math.floor(barW * ratio));
                ctx.fillStyle = layerCol;
                ctx.fillRect(barX, barY, fillW, barH);

                ctx.strokeStyle = layerCol;
                ctx.lineWidth = 1;
                ctx.strokeRect(barX, barY, barW, barH);

                if (slotH >= 15) {
                    ctx.font = `bold ${Math.min(10, fontSize)}px "Courier New", monospace`;
                    ctx.fillStyle = '#ffffff';
                    ctx.textAlign = 'center';
                    ctx.fillText(`${cubeCount}/${maxCubes}`, barX + barW / 2, barY + barH / 2);
                }
            } else {
                ctx.strokeStyle = layerCol + (isActiveLayer ? 'aa' : '55');
                ctx.lineWidth = 1;
                ctx.strokeRect(barX, barY, barW, barH);

                const chipW = 10;
                const chipH = Math.max(2, barH - 6);
                ctx.fillStyle = layerCol + '55';
                ctx.fillRect(barX + (barW - chipW) / 2, barY + (barH - chipH) / 2, chipW, chipH);
            }
        }
    }

    openSettings() {
        if (!this.settingsModal) return;

        // Auto-pause active game while configuring settings
        this.wasPlayingBeforeSettings = this.game.set_paused(true);

        const cfg = this.game.config;
        document.getElementById('cfg-width').value = cfg.width;
        document.getElementById('cfg-height').value = cfg.height;
        document.getElementById('cfg-depth').value = cfg.depth;
        document.getElementById('cfg-piece-set').value = cfg.piece_set;
        document.getElementById('cfg-difficulty').value = cfg.difficulty;
        document.getElementById('cfg-theme').value = cfg.theme;
        document.getElementById('cfg-color-layer').checked = cfg.color_by_layer;
        document.getElementById('cfg-preview').checked = cfg.preview_next_piece;

        document.getElementById('cfg-step-easy').value = cfg.step_times.easy;
        document.getElementById('cfg-step-normal').value = cfg.step_times.normal;
        document.getElementById('cfg-step-hard').value = cfg.step_times.hard;
        document.getElementById('cfg-step-extreme').value = cfg.step_times.extreme;

        document.getElementById('cfg-sound-enable').checked = cfg.sound_enabled;
        document.getElementById('cfg-sound-volume').value = cfg.sound_volume;
        if (this.volumeValEl) {
            this.volumeValEl.textContent = `${Math.round(cfg.sound_volume * 100)}%`;
        }

        this.settingsModal.style.display = 'flex';
    }

    closeSettings(resumeIfPaused = false) {
        if (this.settingsModal) {
            this.settingsModal.style.display = 'none';
        }
        if (resumeIfPaused && this.wasPlayingBeforeSettings) {
            this.game.set_paused(false);
        }
        this.wasPlayingBeforeSettings = false;
    }

    saveSettings() {
        const width = StorageManager.clamp(document.getElementById('cfg-width').value, 3, 7);
        const height = StorageManager.clamp(document.getElementById('cfg-height').value, 3, 7);
        const depth = StorageManager.clamp(document.getElementById('cfg-depth').value, 6, 18);
        const pieceSet = document.getElementById('cfg-piece-set').value;
        const difficulty = document.getElementById('cfg-difficulty').value;
        const theme = document.getElementById('cfg-theme').value;
        const colorByLayer = document.getElementById('cfg-color-layer').checked;
        const preview = document.getElementById('cfg-preview').checked;

        const stepTimes = {
            easy: StorageManager.clampFloat(document.getElementById('cfg-step-easy').value, 0.1, 20.0),
            normal: StorageManager.clampFloat(document.getElementById('cfg-step-normal').value, 0.1, 20.0),
            hard: StorageManager.clampFloat(document.getElementById('cfg-step-hard').value, 0.1, 20.0),
            extreme: StorageManager.clampFloat(document.getElementById('cfg-step-extreme').value, 0.1, 20.0)
        };

        const soundEnabled = document.getElementById('cfg-sound-enable').checked;
        const soundVolume = StorageManager.clampFloat(document.getElementById('cfg-sound-volume').value, 0.0, 1.0);

        const newCfg = {
            width,
            height,
            depth,
            piece_set: pieceSet,
            difficulty,
            theme,
            color_by_layer: colorByLayer,
            preview_next_piece: preview,
            step_times: stepTimes,
            sound_enabled: soundEnabled,
            sound_volume: soundVolume
        };

        const shouldResume = this.wasPlayingBeforeSettings;
        StorageManager.saveConfig(newCfg);
        this.closeSettings(false);

        if (this.onConfigChanged) {
            this.onConfigChanged(newCfg, shouldResume);
        }
    }

    resetDefaultSettings() {
        if (confirm('Reset all game settings to defaults?')) {
            const defaults = StorageManager.resetConfig();
            const shouldResume = this.wasPlayingBeforeSettings;
            this.closeSettings(false);
            if (this.onConfigChanged) {
                this.onConfigChanged(defaults, shouldResume);
            }
        }
    }

    resetHighScores() {
        if (confirm('Reset all stored high scores and leaderboards?')) {
            StorageManager.resetHighScores();
            this.game.refresh_high_scores();
            this.updateHUD(true);
            this.spawnBanner('SCORES RESET', 'blue');
        }
    }
}
