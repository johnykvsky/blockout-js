/**
 * BlockOut JS - Core Game State & Logic
 * Features: Screen-space rotations, wall+block kicks, soft drop, lock delay,
 *           layer-clear animation, piece sets (Flat/Basic/Extended), and leaderboard.
 */

import {
    Vec3i, Mat3i, Difficulty, PieceSet, DIFFICULTY_START_LEVEL,
    P_LEVEL_FACTOR, DEPTH_FACTOR, L_LEVEL_FACTOR, L_NUMBER_FACTOR,
    LINE_BASE_BY_SET, TIME_LEVEL_FACTOR, SPARK_TIME,
    LOCK_DELAY_TIME, MAX_LOCK_RESETS, CLEAR_ANIM_TIME
} from './types.js';
import { PieceManager } from './pieces.js';
import { Pit } from './pit.js';
import { StorageManager } from './storage.js';

export const GameState = {
    Ready: 'Ready',
    Playing: 'Playing',
    Paused: 'Paused',
    GameOver: 'GameOver'
};

// Block-collision kick offsets tested after boundary wall-kick
const BLOCK_KICK_OFFSETS = [
    new Vec3i(1, 0, 0),
    new Vec3i(-1, 0, 0),
    new Vec3i(0, 1, 0),
    new Vec3i(0, -1, 0),
    new Vec3i(0, 0, -1),
    new Vec3i(1, 1, 0),
    new Vec3i(-1, 1, 0),
    new Vec3i(1, -1, 0),
    new Vec3i(-1, -1, 0),
    new Vec3i(0, 0, 1)
];

const CLEAR_LABELS = ['', 'LAYER CLEAR!', 'DOUBLE CLEAR!', 'TRIPLE CLEAR!', 'QUAD CLEAR!', 'PENTA CLEAR!'];

export class Game {
    constructor(audio, config, startImmediately = false) {
        this.audio = audio;
        this.config = config;

        this.pit = new Pit(config.width, config.height, config.depth);
        this.piece_set = config.piece_set || PieceSet.Basic;
        this.piece_mgr = new PieceManager(this.piece_set, config.width, config.height);

        this.difficulty = config.difficulty || Difficulty.Easy;
        this.start_level = DIFFICULTY_START_LEVEL[this.difficulty] ?? 0;
        this.step_times = { ...config.step_times };

        this.best_score = StorageManager.getBestScore(this.config);
        this.leaderboard = StorageManager.getLeaderboard(this.config);
        this.new_record_achieved = false;
        this.last_record_rank = -1;

        this.state = startImmediately ? GameState.Playing : GameState.Ready;
        this.score = 0;
        this.level = this.start_level;
        this.lines_cleared = 0;
        this.cubes_placed = 0;

        this.fall_timer = 0.0;
        this.lock_timer = 0.0;
        this.lock_resets = 0;
        this.is_grounded = false;

        this.spark_timer = 0.0;
        this.spark_pos = new Vec3i();

        // Layer-clear flash animation state
        this.clearing_layers = [];
        this.clear_timer = 0.0;
        this.pending_clear_context = null;

        this.pos = new Vec3i();
        this.rot = Mat3i.identity();

        this.current_piece = null;
        this.next_piece = null;

        this.was_dropped = false;
        this.drop_start_z = 0;

        this.initial_step_time = this.step_times[this.difficulty] || 5.51;
        this.step_time = this.initial_step_time;

        this.active_version = 0;
        this.hud_version = 0;
        this.events = [];

        this.reset(startImmediately);
    }

    push_event(type, payload = {}) {
        this.events.push({ type, ...payload });
    }

    consume_events() {
        if (this.events.length === 0) return [];
        const out = this.events;
        this.events = [];
        return out;
    }

    refresh_high_scores() {
        this.best_score = StorageManager.getBestScore(this.config);
        this.leaderboard = StorageManager.getLeaderboard(this.config);
        this.hud_version++;
    }

    recalculate_step_time() {
        this.initial_step_time = this.step_times[this.difficulty] || 5.51;
        const diff_levels = Math.max(0, this.level - this.start_level);
        this.step_time = Math.max(0.05, this.initial_step_time * Math.pow(TIME_LEVEL_FACTOR, diff_levels));
        this.hud_version++;
    }

    reset(startPlaying = true) {
        this.pit.clear();
        this.piece_mgr.reset_bag();

        this.score = 0;
        this.level = this.start_level;
        this.lines_cleared = 0;
        this.cubes_placed = 0;
        this.fall_timer = 0.0;
        this.lock_timer = 0.0;
        this.lock_resets = 0;
        this.is_grounded = false;
        this.spark_timer = 0.0;
        this.clearing_layers = [];
        this.clear_timer = 0.0;
        this.pending_clear_context = null;
        this.new_record_achieved = false;
        this.last_record_rank = -1;

        this.refresh_high_scores();
        this.recalculate_step_time();

        this.state = startPlaying ? GameState.Playing : GameState.Ready;

        this.next_piece = this.piece_mgr.draw_next();
        this.spawn_piece();
        this.active_version++;
        this.hud_version++;
    }

    start() {
        if (this.state === GameState.Ready) {
            this.state = GameState.Playing;
            this.fall_timer = 0.0;
            this.hud_version++;
        } else if (this.state === GameState.GameOver) {
            this.reset(true);
        }
    }

    spawn_piece() {
        this.current_piece = this.next_piece;
        this.next_piece = this.piece_mgr.draw_next();
        this.rot = Mat3i.identity();

        // Center piece at the top opening
        this.pos.x = Math.floor((this.pit.w - this.current_piece.width) / 2);
        this.pos.y = Math.floor((this.pit.h - this.current_piece.height) / 2);
        this.pos.z = 0;

        this.was_dropped = false;
        this.drop_start_z = 0;
        this.fall_timer = 0.0;
        this.lock_timer = 0.0;
        this.lock_resets = 0;
        this.is_grounded = false;

        // Check game over collision upon spawn
        const cubes = this.get_active_cubes();
        if (this.pit.is_overlap(cubes).overlap) {
            this.trigger_game_over();
        } else {
            this.is_grounded = this._check_grounded();
        }

        this.active_version++;
        this.hud_version++;
    }

    trigger_game_over() {
        this.state = GameState.GameOver;
        const result = StorageManager.recordScore(
            this.config,
            this.score,
            this.level,
            this.lines_cleared
        );
        this.leaderboard = result.leaderboard;
        this.best_score = StorageManager.getBestScore(this.config);
        this.last_record_rank = result.rank;

        if (result.isNewRecord) {
            this.new_record_achieved = true;
            this.audio.playGameOver(true);
            this.push_event('banner', { text: 'NEW HIGH SCORE!', style: 'gold' });
        } else {
            this.audio.playGameOver(false);
        }
        this.hud_version++;
    }

    _check_grounded() {
        if (!this.current_piece) return false;
        const next_pos = new Vec3i(this.pos.x, this.pos.y, this.pos.z + 1);
        return this.pit.is_overlap(this.current_piece.get_transformed(this.rot, next_pos)).overlap;
    }

    _on_active_manipulated() {
        const nowGrounded = this._check_grounded();
        if (nowGrounded && this.is_grounded && this.lock_resets < MAX_LOCK_RESETS) {
            // Reset lock delay on move/rotate while resting on ground (capped to prevent infinite stall)
            this.lock_timer = 0.0;
            this.lock_resets++;
        } else if (!nowGrounded) {
            this.lock_timer = 0.0;
        }
        this.is_grounded = nowGrounded;
        this.active_version++;
    }

    is_clearing() {
        return this.clearing_layers.length > 0;
    }

    update(dt) {
        if (this.spark_timer > 0.0) {
            this.spark_timer = Math.max(0.0, this.spark_timer - dt);
        }

        if (this.state !== GameState.Playing) {
            return;
        }

        // Handle active layer-clear animation before dropping upper blocks
        if (this.clearing_layers.length > 0) {
            this.clear_timer -= dt;
            if (this.clear_timer <= 0.0) {
                this.finish_layer_clear();
            }
            return;
        }

        this.is_grounded = this._check_grounded();

        if (this.is_grounded) {
            this.lock_timer += dt;
            if (this.lock_timer >= LOCK_DELAY_TIME) {
                this.lock_piece();
            }
            return;
        }

        this.fall_timer += dt;
        if (this.fall_timer >= this.step_time) {
            this.fall_timer = 0.0;
            const next_pos = new Vec3i(this.pos.x, this.pos.y, this.pos.z + 1);
            if (!this.pit.is_overlap(this.current_piece.get_transformed(this.rot, next_pos)).overlap) {
                this.pos = next_pos;
                this.is_grounded = this._check_grounded();
                this.audio.playStep();
                this.active_version++;
            } else {
                this.is_grounded = true;
            }
        }
    }

    move(dx, dy) {
        if (this.state !== GameState.Playing || this.is_clearing()) return false;

        const next_pos = new Vec3i(this.pos.x + dx, this.pos.y + dy, this.pos.z);
        if (!this.pit.is_overlap(this.current_piece.get_transformed(this.rot, next_pos)).overlap) {
            this.pos = next_pos;
            this._on_active_manipulated();
            return true;
        }
        return false;
    }

    soft_drop() {
        if (this.state !== GameState.Playing || this.is_clearing()) return false;

        const next_pos = new Vec3i(this.pos.x, this.pos.y, this.pos.z + 1);
        if (!this.pit.is_overlap(this.current_piece.get_transformed(this.rot, next_pos)).overlap) {
            this.pos = next_pos;
            this.fall_timer = 0.0;
            this.lock_timer = 0.0;
            this.is_grounded = this._check_grounded();
            this.score += 1;
            if (this.score > this.best_score) {
                this.best_score = this.score;
            }
            this.audio.playStep();
            this.active_version++;
            this.hud_version++;
            return true;
        } else {
            // Pressing soft drop while already grounded locks the piece right away
            this.lock_piece();
            return true;
        }
    }

    try_rotate(target_rot) {
        if (this.state !== GameState.Playing || this.is_clearing()) return false;

        const check1 = this.pit.is_overlap(this.current_piece.get_transformed(target_rot, this.pos));
        if (!check1.overlap) {
            this.rot = target_rot;
            this.audio.playRotate();
            this._on_active_manipulated();
            return true;
        }

        // 1. Try boundary wall-kick nudge first
        const nudge = check1.max_nudge;
        if (nudge.x !== 0 || nudge.y !== 0 || nudge.z !== 0) {
            const kicked = this.pos.add(nudge);
            const check2 = this.pit.is_overlap(this.current_piece.get_transformed(target_rot, kicked));
            if (!check2.overlap) {
                this.pos = kicked;
                this.rot = target_rot;
                this.audio.playRotate();
                this._on_active_manipulated();
                return true;
            }
        }

        // 2. Try 1-cell block-collision kick offsets
        const basePos = (nudge.x !== 0 || nudge.y !== 0 || nudge.z !== 0)
            ? this.pos.add(nudge)
            : this.pos;

        for (const off of BLOCK_KICK_OFFSETS) {
            const cand = basePos.add(off);
            if (!this.pit.is_overlap(this.current_piece.get_transformed(target_rot, cand)).overlap) {
                this.pos = cand;
                this.rot = target_rot;
                this.audio.playRotate();
                this._on_active_manipulated();
                return true;
            }
        }

        // Blocked rotation - trigger collision spark & subtle camera bump
        this.spark_pos = check1.col_pos || this.pos.clone();
        this.spark_timer = SPARK_TIME;
        this.audio.playHit();
        this.push_event('shake', { intensity: 0.12 });
        return false;
    }

    // Screen-space (extrinsic) rotations: pre-multiply so axes always match the viewer's screen
    rotate_x(dir) {
        this.try_rotate(Mat3i.rot_x(dir).multiply(this.rot));
    }

    rotate_y(dir) {
        this.try_rotate(Mat3i.rot_y(dir).multiply(this.rot));
    }

    rotate_z(dir) {
        this.try_rotate(Mat3i.rot_z(dir).multiply(this.rot));
    }

    hard_drop() {
        if (this.state !== GameState.Playing || this.is_clearing()) return;

        this.drop_start_z = this.pos.z;
        this.was_dropped = true;

        let droppedCells = 0;
        while (true) {
            const next_pos = new Vec3i(this.pos.x, this.pos.y, this.pos.z + 1);
            if (this.pit.is_overlap(this.current_piece.get_transformed(this.rot, next_pos)).overlap) {
                break;
            }
            this.pos = next_pos;
            droppedCells++;
        }

        if (droppedCells > 0) {
            this.push_event('shake', { intensity: Math.min(0.24, 0.08 + droppedCells * 0.02) });
        }

        this.lock_piece();
    }

    lock_piece() {
        const cubes = this.get_active_cubes();
        const piece = this.current_piece;
        this.pit.add_cubes(cubes, piece.color_index + 1);
        this.audio.playDrop();

        this.cubes_placed += cubes.length;

        const fullLines = this.pit.get_full_lines();
        if (fullLines.length > 0) {
            // Pause active piece and flash full layers before collapsing them
            this.clearing_layers = fullLines;
            this.clear_timer = CLEAR_ANIM_TIME;
            this.pending_clear_context = {
                piece,
                was_dropped: this.was_dropped,
                drop_start_z: this.drop_start_z
            };
            this.current_piece = null;
            this.active_version++;
            this.hud_version++;
            this.push_event('clear_flash', { layers: [...fullLines] });
            this.push_event('shake', { intensity: Math.min(0.42, 0.16 + fullLines.length * 0.09) });
            return;
        }

        // No layers cleared: score placement, check level, spawn next
        const pts = this.compute_score(piece, this.was_dropped, this.drop_start_z, 0, false);
        this.push_event('score_popup', { points: pts });
        this._check_level_up();
        this.spawn_piece();
    }

    finish_layer_clear() {
        const ctx = this.pending_clear_context;
        this.clearing_layers = [];
        this.clear_timer = 0.0;
        this.pending_clear_context = null;

        const cleared = this.pit.remove_full_lines();
        const pit_empty = this.pit.is_empty();

        if (cleared > 0) {
            this.lines_cleared += cleared;
            if (pit_empty) {
                this.audio.playEmpty(cleared > 1 || this.level >= 4);
                this.push_event('banner', { text: 'PIT EMPTY!', style: 'teal' });
            } else {
                this.audio.playLine(cleared > 1);
                const label = CLEAR_LABELS[Math.min(cleared, CLEAR_LABELS.length - 1)] || `${cleared}x CLEAR!`;
                this.push_event('banner', { text: label, style: cleared > 1 ? 'gold' : 'blue' });
            }
        }

        if (ctx) {
            const pts = this.compute_score(ctx.piece, ctx.was_dropped, ctx.drop_start_z, cleared, pit_empty);
            this.push_event('score_popup', { points: pts, big: cleared > 0 });
        }

        this._check_level_up();
        this.spawn_piece();
    }

    _check_level_up() {
        const cube_per_level = this.pit.h * 15 + this.pit.w * 15;
        let leveledUp = false;
        while (this.cubes_placed >= cube_per_level * (this.level - this.start_level + 1) && this.level < 10) {
            this.level++;
            leveledUp = true;
        }
        if (leveledUp) {
            this.recalculate_step_time();
            this.audio.playLevel(this.level >= 6);
            this.push_event('banner', { text: `LEVEL ${this.level}!`, style: 'green' });
        }
    }

    compute_score(piece, was_dropped, drop_start_z, lines_removed, pit_empty) {
        let drop_dist = was_dropped ? (this.pit.d - 1 - drop_start_z) : 0;
        if (drop_dist < 0) drop_dist = 0;

        const fPos = (this.pit.d > 1) ? (drop_dist / (this.pit.d - 1)) : 0;
        const lScore = piece.low_score;
        const hScore = piece.high_score;
        const pScore = (lScore + (hScore - lScore) * fPos) * P_LEVEL_FACTOR[this.level];

        const lineBase = LINE_BASE_BY_SET[this.piece_set] || LINE_BASE_BY_SET[PieceSet.Flat];

        let lineScore = 0.0;
        if (lines_removed > 0) {
            const clampedLines = Math.min(lines_removed, L_NUMBER_FACTOR.length - 1);
            lineScore = lineBase * L_LEVEL_FACTOR[this.level] * L_NUMBER_FACTOR[clampedLines];
        }

        let pitScore = 0.0;
        if (pit_empty) {
            pitScore = lineBase * L_LEVEL_FACTOR[this.level] * L_NUMBER_FACTOR[2];
        }

        const depth_factor = (this.pit.d < DEPTH_FACTOR.length) ? DEPTH_FACTOR[this.pit.d] : 1.0;
        const total = (lineScore + pScore + pitScore) * depth_factor;

        const points = Math.max(1, Math.round(total));
        this.score += points;

        if (this.score > this.best_score) {
            this.best_score = this.score;
        }

        this.hud_version++;
        return points;
    }

    get_active_cubes() {
        if (!this.current_piece || this.state === GameState.GameOver || this.is_clearing()) {
            return [];
        }
        return this.current_piece.get_transformed(this.rot, this.pos);
    }

    get_ghost_cubes() {
        if (!this.current_piece || this.state !== GameState.Playing || this.is_clearing()) {
            return [];
        }
        let gpos = this.pos.clone();
        while (true) {
            const next_pos = new Vec3i(gpos.x, gpos.y, gpos.z + 1);
            if (this.pit.is_overlap(this.current_piece.get_transformed(this.rot, next_pos)).overlap) {
                break;
            }
            gpos = next_pos;
        }
        return this.current_piece.get_transformed(this.rot, gpos);
    }

    toggle_pause() {
        if (this.state === GameState.Playing) {
            this.state = GameState.Paused;
            this.hud_version++;
        } else if (this.state === GameState.Paused) {
            this.state = GameState.Playing;
            this.hud_version++;
        }
    }

    set_paused(paused) {
        if (paused && this.state === GameState.Playing) {
            this.state = GameState.Paused;
            this.hud_version++;
            return true;
        }
        if (!paused && this.state === GameState.Paused) {
            this.state = GameState.Playing;
            this.hud_version++;
            return true;
        }
        return false;
    }

    get_high_score() {
        return Math.max(this.best_score, this.score);
    }

    has_spark() {
        return this.spark_timer > 0.0;
    }

    spark_progress() {
        return 1.0 - (this.spark_timer / SPARK_TIME);
    }

    clear_progress() {
        if (this.clearing_layers.length === 0) return 0.0;
        return 1.0 - Math.max(0.0, this.clear_timer / CLEAR_ANIM_TIME);
    }
}
