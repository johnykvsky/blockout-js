/**
 * BlockOut JS - Main Application Entry, Input Controller & Game Loop
 */

import { StorageManager } from './storage.js';
import { AudioManager } from './audio.js';
import { Game, GameState } from './game.js';
import { ThreeRenderer } from './renderer.js';
import { UIManager } from './ui.js';

class App {
    constructor() {
        this.config = StorageManager.loadConfig();
        this.audio = new AudioManager();
        this.audio.setEnabled(this.config.sound_enabled);
        this.audio.setVolume(this.config.sound_volume);

        const canvasContainer = document.getElementById('canvas-container');
        this.renderer = new ThreeRenderer(canvasContainer, this.config.theme, this.config.color_by_layer);

        // Start in Ready state (showing title overlay over live 3D pit)
        this.game = new Game(this.audio, this.config, false);

        this.ui = new UIManager(
            this.game,
            this.renderer,
            this.audio,
            (newConfig, resumeAfter) => this.onConfigChanged(newConfig, resumeAfter)
        );

        this.lastTime = performance.now();
        this.setupInput();
        this.setupWindowResize();

        this.ui.updateHUD(true);
        window.__BLOCKOUT_BOOTED__ = true;

        // Start animation loop
        requestAnimationFrame((t) => this.loop(t));
    }

    onConfigChanged(newConfig, resumeAfter = false) {
        const modeChanged = (
            newConfig.width !== this.config.width ||
            newConfig.height !== this.config.height ||
            newConfig.depth !== this.config.depth ||
            newConfig.piece_set !== this.config.piece_set ||
            newConfig.difficulty !== this.config.difficulty
        );

        const wasReady = (this.game.state === GameState.Ready);
        this.config = newConfig;

        // Apply audio settings
        this.audio.setEnabled(newConfig.sound_enabled);
        this.audio.setVolume(newConfig.sound_volume);

        // Apply renderer & CSS theme settings
        this.renderer.setTheme(newConfig.theme);
        this.renderer.setColorByLayer(newConfig.color_by_layer);
        this.ui.applyTheme(newConfig.theme);

        if (modeChanged) {
            // Re-instantiate game with new pit dimensions, piece set, or difficulty
            const startPlaying = !wasReady;
            this.game = new Game(this.audio, this.config, startPlaying);
            this.ui.game = this.game;
        } else {
            this.game.config = newConfig;
            this.game.step_times = { ...newConfig.step_times };
            this.game.recalculate_step_time();
            if (resumeAfter) {
                this.game.set_paused(false);
            }
        }

        this.renderer.updateCamera(this.game.pit, 0);
        this.ui.updateHUD(true);
    }

    setupInput() {
        const handleInteraction = () => {
            this.audio.init();
            this.audio.resume();
        };

        window.addEventListener('pointerdown', handleInteraction, { once: true });
        window.addEventListener('keydown', handleInteraction, { once: true });

        window.addEventListener('keydown', (e) => {
            const code = e.code;

            // Escape closes settings modal if open, otherwise toggles pause
            if (code === 'Escape') {
                if (e.repeat) return;
                e.preventDefault();
                if (this.ui.isSettingsOpen()) {
                    this.ui.closeSettings(true);
                } else {
                    this.game.toggle_pause();
                }
                return;
            }

            // Do not capture gameplay keys while Settings modal is open or user is typing in a form field
            if (this.ui.isSettingsOpen()) {
                return;
            }
            const activeTag = document.activeElement ? document.activeElement.tagName : '';
            if (['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag)) {
                return;
            }

            // Start / Restart shortcuts on Ready or GameOver screen
            if (this.game.state === GameState.Ready) {
                if ((code === 'Space' || code === 'Enter') && !e.repeat) {
                    e.preventDefault();
                    handleInteraction();
                    this.game.start();
                }
                return;
            }

            if (this.game.state === GameState.GameOver) {
                if ((code === 'Space' || code === 'Enter' || code === 'KeyR') && !e.repeat) {
                    e.preventDefault();
                    handleInteraction();
                    this.game.reset(true);
                }
                return;
            }

            switch (code) {
                // Movement (X/Y)
                case 'ArrowLeft':
                    e.preventDefault();
                    this.game.move(-1, 0);
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    this.game.move(1, 0);
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    this.game.move(0, -1);
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    this.game.move(0, 1);
                    break;

                // Screen-space rotations (Q/W/E/A/S/D)
                case 'KeyQ':
                    e.preventDefault();
                    this.game.rotate_z(-1);
                    break;
                case 'KeyE':
                    e.preventDefault();
                    this.game.rotate_z(1);
                    break;
                case 'KeyA':
                    e.preventDefault();
                    this.game.rotate_y(-1);
                    break;
                case 'KeyD':
                    e.preventDefault();
                    this.game.rotate_y(1);
                    break;
                case 'KeyW':
                    e.preventDefault();
                    this.game.rotate_x(-1);
                    break;
                case 'KeyS':
                    e.preventDefault();
                    this.game.rotate_x(1);
                    break;

                // Numpad rotations
                case 'Numpad7': e.preventDefault(); this.game.rotate_z(-1); break;
                case 'Numpad9': e.preventDefault(); this.game.rotate_z(1); break;
                case 'Numpad4': e.preventDefault(); this.game.rotate_y(-1); break;
                case 'Numpad6': e.preventDefault(); this.game.rotate_y(1); break;
                case 'Numpad8': e.preventDefault(); this.game.rotate_x(-1); break;
                case 'Numpad2': e.preventDefault(); this.game.rotate_x(1); break;

                // Soft Drop (1 layer down)
                case 'ShiftLeft':
                case 'ShiftRight':
                case 'KeyC':
                case 'Enter':
                case 'Numpad0':
                    e.preventDefault();
                    this.game.soft_drop();
                    break;

                // Hard Drop (guarded against key repeat!)
                case 'Space':
                    e.preventDefault();
                    if (!e.repeat) {
                        this.game.hard_drop();
                    }
                    break;

                // Pause
                case 'KeyP':
                    e.preventDefault();
                    if (!e.repeat) {
                        this.game.toggle_pause();
                    }
                    break;

                // Restart
                case 'KeyR':
                    e.preventDefault();
                    if (!e.repeat) {
                        this.game.reset(true);
                    }
                    break;
            }
        });

        // Unified Pointer Controls for Touch / Mobile Buttons (no double-fire, matches keyboard axes 1:1)
        const bindButton = (id, action) => {
            const btn = document.getElementById(id);
            if (!btn) return;
            btn.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                btn.blur();
                handleInteraction();
                action();
            });
        };

        bindButton('btn-touch-left', () => this.game.move(-1, 0));
        bindButton('btn-touch-right', () => this.game.move(1, 0));
        bindButton('btn-touch-up', () => this.game.move(0, -1));
        bindButton('btn-touch-down', () => this.game.move(0, 1));
        bindButton('btn-touch-soft-drop', () => this.game.soft_drop());
        bindButton('btn-touch-drop', () => this.game.hard_drop());

        bindButton('btn-touch-rx-neg', () => this.game.rotate_x(-1)); // Pitch Up (W)
        bindButton('btn-touch-rx-pos', () => this.game.rotate_x(1));  // Pitch Down (S)
        bindButton('btn-touch-ry-neg', () => this.game.rotate_y(-1)); // Yaw Left (A)
        bindButton('btn-touch-ry-pos', () => this.game.rotate_y(1));  // Yaw Right (D)
        bindButton('btn-touch-rz-neg', () => this.game.rotate_z(-1)); // Roll CCW (Q)
        bindButton('btn-touch-rz-pos', () => this.game.rotate_z(1));  // Roll CW (E)
    }

    setupWindowResize() {
        window.addEventListener('resize', () => {
            this.renderer.onResize();
        });
    }

    loop(currentTime) {
        const dt = Math.max(0, Math.min((currentTime - this.lastTime) / 1000.0, 0.1));
        this.lastTime = currentTime;

        // Update Game Logic
        this.game.update(dt);

        // Process visual feedback events (shake, popups, banners)
        const events = this.game.consume_events();
        if (events.length > 0) {
            this.ui.handleGameEvents(events);
        }

        // Render 3D Scene
        this.renderer.render(this.game, dt);

        // Update 2D UI & HUD (dirty-checked)
        this.ui.updateHUD(false);

        requestAnimationFrame((t) => this.loop(t));
    }
}

function bootstrap() {
    try {
        new App();
    } catch (err) {
        console.error('BlockOut initialization failed:', err);
        window.__BLOCKOUT_BOOTED__ = true;
        UIManager.showBootError(
            'INITIALIZATION ERROR',
            err.message || 'An unexpected error occurred while starting BlockOut.',
            'Please ensure WebGL is supported and enabled in your browser.'
        );
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
    bootstrap();
}
