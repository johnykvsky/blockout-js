/**
 * BlockOut JS - LocalStorage Settings, Per-Mode High Scores & Leaderboard
 */

import { Difficulty, PieceSet, DEFAULT_STEP_TIMES, THEMES } from './types.js';

const HIGHSCORE_KEY = 'blockout_highscores_v2';
const LEGACY_HIGHSCORE_KEY = 'blockout_highscores';
const CONFIG_KEY = 'blockout_config';
const MAX_LEADERBOARD_ENTRIES = 5;

export class StorageManager {
    static getModeKey(config) {
        const w = config.width ?? 5;
        const h = config.height ?? 5;
        const d = config.depth ?? 10;
        const set = config.piece_set || PieceSet.Basic;
        const diff = config.difficulty || Difficulty.Easy;
        return `${w}x${h}x${d}_${set}_${diff}`;
    }

    static _loadAllLeaderboards() {
        try {
            const raw = localStorage.getItem(HIGHSCORE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    return parsed;
                }
            }
        } catch (e) {
            console.warn('Failed to load leaderboards from localStorage', e);
        }
        return {};
    }

    static getLeaderboard(config) {
        const key = this.getModeKey(config);
        const all = this._loadAllLeaderboards();
        const entries = Array.isArray(all[key]) ? all[key] : [];

        // Legacy migration fallback for default 5x5x10 flat mode
        if (entries.length === 0 && config.width === 5 && config.height === 5 && config.depth === 10) {
            try {
                const legacyRaw = localStorage.getItem(LEGACY_HIGHSCORE_KEY);
                if (legacyRaw) {
                    const legacy = JSON.parse(legacyRaw);
                    const legacyScore = Number(legacy[config.difficulty]) || 0;
                    if (legacyScore > 0) {
                        return [{ score: legacyScore, level: 0, lines: 0, date: '' }];
                    }
                }
            } catch (_) {
                // Ignore legacy parse error
            }
        }

        return entries;
    }

    static getBestScore(config) {
        const list = this.getLeaderboard(config);
        return list.length > 0 ? (Number(list[0].score) || 0) : 0;
    }

    /**
     * Record a finished run into the top-5 leaderboard for this pit/set/difficulty.
     * Returns { isNewRecord, rank, leaderboard }.
     */
    static recordScore(config, score, level = 0, lines = 0) {
        const key = this.getModeKey(config);
        const all = this._loadAllLeaderboards();
        const list = Array.isArray(all[key]) ? [...all[key]] : [];

        if (score <= 0) {
            return { isNewRecord: false, rank: -1, leaderboard: list };
        }

        const prevBest = list.length > 0 ? (Number(list[0].score) || 0) : 0;
        const entry = {
            score: Math.round(score),
            level: Number(level) || 0,
            lines: Number(lines) || 0,
            date: new Date().toISOString().slice(0, 10)
        };

        list.push(entry);
        list.sort((a, b) => b.score - a.score);
        const trimmed = list.slice(0, MAX_LEADERBOARD_ENTRIES);
        const rank = trimmed.indexOf(entry);

        all[key] = trimmed;
        try {
            localStorage.setItem(HIGHSCORE_KEY, JSON.stringify(all));
        } catch (e) {
            console.warn('Failed to save leaderboard to localStorage', e);
        }

        return {
            isNewRecord: score > prevBest,
            rank,
            leaderboard: trimmed
        };
    }

    static resetHighScores() {
        try {
            localStorage.removeItem(HIGHSCORE_KEY);
            localStorage.removeItem(LEGACY_HIGHSCORE_KEY);
        } catch (e) {
            console.warn('Failed to reset highscores', e);
        }
    }

    static getDefaultConfig() {
        return {
            width: 5,
            height: 5,
            depth: 10,
            piece_set: PieceSet.Basic,
            difficulty: Difficulty.Easy,
            theme: 'default',
            color_by_layer: true,
            preview_next_piece: true,
            step_times: { ...DEFAULT_STEP_TIMES },
            sound_enabled: true,
            sound_volume: 0.8
        };
    }

    static loadConfig() {
        const defaults = this.getDefaultConfig();
        try {
            const raw = localStorage.getItem(CONFIG_KEY);
            if (!raw) return defaults;
            const cfg = JSON.parse(raw);

            return {
                width: this.clamp(Number(cfg.width) || defaults.width, 3, 7),
                height: this.clamp(Number(cfg.height) || defaults.height, 3, 7),
                depth: this.clamp(Number(cfg.depth) || defaults.depth, 6, 18),
                piece_set: Object.values(PieceSet).includes(cfg.piece_set) ? cfg.piece_set : defaults.piece_set,
                difficulty: Object.values(Difficulty).includes(cfg.difficulty) ? cfg.difficulty : defaults.difficulty,
                theme: THEMES[cfg.theme] ? cfg.theme : defaults.theme,
                color_by_layer: typeof cfg.color_by_layer === 'boolean' ? cfg.color_by_layer : defaults.color_by_layer,
                preview_next_piece: typeof cfg.preview_next_piece === 'boolean' ? cfg.preview_next_piece : defaults.preview_next_piece,
                step_times: {
                    [Difficulty.Easy]: this.clampFloat(cfg.step_times?.easy ?? defaults.step_times.easy, 0.1, 20.0),
                    [Difficulty.Normal]: this.clampFloat(cfg.step_times?.normal ?? defaults.step_times.normal, 0.1, 20.0),
                    [Difficulty.Hard]: this.clampFloat(cfg.step_times?.hard ?? defaults.step_times.hard, 0.1, 20.0),
                    [Difficulty.Extreme]: this.clampFloat(cfg.step_times?.extreme ?? defaults.step_times.extreme, 0.1, 20.0)
                },
                sound_enabled: typeof cfg.sound_enabled === 'boolean' ? cfg.sound_enabled : defaults.sound_enabled,
                sound_volume: this.clampFloat(cfg.sound_volume ?? defaults.sound_volume, 0.0, 1.0)
            };
        } catch (e) {
            console.warn('Failed to load config from localStorage', e);
            return defaults;
        }
    }

    static saveConfig(cfg) {
        try {
            localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
        } catch (e) {
            console.warn('Failed to save config to localStorage', e);
        }
    }

    static resetConfig() {
        try {
            localStorage.removeItem(CONFIG_KEY);
        } catch (e) {
            console.warn('Failed to reset config', e);
        }
        return this.getDefaultConfig();
    }

    static clamp(val, min, max) {
        const num = Number(val);
        if (isNaN(num)) return min;
        return Math.max(min, Math.min(max, Math.round(num)));
    }

    static clampFloat(val, min, max) {
        const num = parseFloat(val);
        if (isNaN(num)) return min;
        return Math.max(min, Math.min(max, Math.round(num * 100) / 100));
    }
}
