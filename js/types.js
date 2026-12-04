/**
 * BlockOut JS - Core Types, Constants, Themes & Math Utilities
 */

export const Difficulty = {
    Easy: 'easy',
    Normal: 'normal',
    Hard: 'hard',
    Extreme: 'extreme'
};

export const DIFFICULTY_START_LEVEL = {
    [Difficulty.Easy]: 0,
    [Difficulty.Normal]: 2,
    [Difficulty.Hard]: 4,
    [Difficulty.Extreme]: 6
};

export const DIFFICULTY_NAMES = {
    [Difficulty.Easy]: 'Easy',
    [Difficulty.Normal]: 'Normal',
    [Difficulty.Hard]: 'Hard',
    [Difficulty.Extreme]: 'Extreme'
};

export const PieceSet = {
    Flat: 'flat',
    Basic: 'basic',
    Extended: 'extended'
};

export const PIECE_SET_NAMES = {
    [PieceSet.Flat]: 'Flat Fun (8)',
    [PieceSet.Basic]: 'Out of Control / Basic (10)',
    [PieceSet.Extended]: 'Extended 3D (41)'
};

export const PIECE_SET_SHORT_NAMES = {
    [PieceSet.Flat]: 'Flat',
    [PieceSet.Basic]: 'Basic',
    [PieceSet.Extended]: 'Extended'
};

// Default initial fall step times (seconds per step)
export const DEFAULT_STEP_TIMES = {
    [Difficulty.Easy]: 5.51,
    [Difficulty.Normal]: 2.26,
    [Difficulty.Hard]: 0.92,
    [Difficulty.Extreme]: 0.38
};

// Original BlockOut Score Factors
export const P_LEVEL_FACTOR = [
    0.066990, 0.139195, 0.219800, 0.308444, 0.403897,
    0.507822, 0.619062, 0.738630, 0.865802, 1.000000,
    1.133333
];

export const DEPTH_FACTOR = [
    0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
    1.557692, 1.367521, 1.217949, 1.100427, 1.000000,
    0.918803, 0.852564, 0.788996, 0.737714, 0.691774,
    0.651709, 0.614850, 0.583868
];

export const L_LEVEL_FACTOR = [
    0.096478, 0.163873, 0.242913, 0.328261, 0.422329,
    0.518394, 0.630405, 0.747501, 0.867087, 1.000000,
    1.131653
];

export const L_NUMBER_FACTOR = [
    0.0, 1.000000, 3.703372, 8.104827, 14.188325, 22.144941
];

export const LINE_BASE_BY_SET = {
    [PieceSet.Flat]: 762.5,
    [PieceSet.Basic]: 1000.0,
    [PieceSet.Extended]: 1320.0
};

export const LINE_BASE_FLAT = 762.5;
export const TIME_BASE = 5.51;
export const TIME_LEVEL_FACTOR = 0.64;
export const DROP_TIME = 0.16;
export const SPARK_TIME = 0.45;
export const LOCK_DELAY_TIME = 0.45;
export const MAX_LOCK_RESETS = 8;
export const CLEAR_ANIM_TIME = 0.32;

/**
 * Parse a CSS color string (#rgb, #rrggbb, rgb(...), rgba(...)) into { hex, alpha }.
 * Prevents Three.js warnings when passing rgba() strings to THREE.Color.
 */
export function parseColorAndAlpha(colorStr, defaultAlpha = 1.0) {
    if (typeof colorStr !== 'string') {
        return { hex: '#ffffff', alpha: defaultAlpha };
    }
    const trimmed = colorStr.trim();
    const rgbaMatch = trimmed.match(
        /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9]*\.?[0-9]+))?\s*\)$/i
    );
    if (rgbaMatch) {
        const r = Math.max(0, Math.min(255, parseInt(rgbaMatch[1], 10)));
        const g = Math.max(0, Math.min(255, parseInt(rgbaMatch[2], 10)));
        const b = Math.max(0, Math.min(255, parseInt(rgbaMatch[3], 10)));
        const a = rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, parseFloat(rgbaMatch[4]))) : defaultAlpha;
        const hex = '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
        return { hex, alpha: a };
    }
    return { hex: trimmed, alpha: defaultAlpha };
}

// Color Themes
export const THEMES = {
    default: {
        name: 'default',
        background: '#0a0c12',
        pit_corner: '#32b4ff',
        pit_grid: 'rgba(40, 130, 200, 0.45)',
        pit_opening: '#00ffc8',
        pit_depth_rings: 'rgba(30, 95, 150, 0.30)',
        pit_floor_perimeter: 'rgba(0, 220, 255, 0.90)',
        pit_floor_grid: 'rgba(40, 140, 210, 0.50)',
        cube_wireframe: '#101824',
        active_wireframe: '#00ffc8',
        ghost_wireframe: 'rgba(255, 255, 255, 0.45)',
        ghost_alpha: 0.16,
        piece_colors: [
            '#e5c07b', // 0: Gold
            '#56b6c2', // 1: Cyan
            '#98c379', // 2: Lime
            '#d19a66', // 3: Orange
            '#61afef', // 4: Sky Blue
            '#c678dd', // 5: Purple
            '#e06c75', // 6: Coral Red
            '#4ec9b0'  // 7: Teal
        ],
        layer_colors: [
            '#4d95d6', // 0: Floor
            '#56b6c2', // 1
            '#98c379', // 2
            '#7ec77b', // 3
            '#e5c07b', // 4
            '#d19a66', // 5
            '#e06c75', // 6
            '#c678dd', // 7
            '#8a63d2', // 8
            '#4ec9b0', // 9
            '#ff8da1', // 10
            '#abb2bf'  // 11: Opening
        ],
        hud_bg_dark: '#0a0c12',
        hud_background: '#0f141e',
        hud_border: '#2864a0',
        hud_title: '#00dcff',
        hud_teal: '#00ffc8',
        hud_score: '#ffe578',
        hud_label: '#8caac8',
        hud_text: '#f0f4f8'
    },
    dark: {
        name: 'dark',
        background: '#05070a',
        pit_corner: '#3ca0ff',
        pit_grid: 'rgba(25, 60, 100, 0.45)',
        pit_opening: '#00e6b4',
        pit_depth_rings: 'rgba(20, 45, 80, 0.28)',
        pit_floor_perimeter: '#00c8ff',
        pit_floor_grid: 'rgba(30, 80, 130, 0.55)',
        cube_wireframe: '#090d14',
        active_wireframe: '#00e6b4',
        ghost_wireframe: 'rgba(200, 220, 255, 0.40)',
        ghost_alpha: 0.14,
        piece_colors: [
            '#d4a853', '#3e9ca8', '#7da85e', '#b87e4a',
            '#4d95d6', '#a85ec0', '#c84e58', '#3ba892'
        ],
        layer_colors: [
            '#2d68c4', '#00a8a8', '#26a65b', '#87d37c',
            '#e5b842', '#d35400', '#c0392b', '#9b59b6',
            '#6c5ce7', '#0984e3', '#e84393', '#bdc3c7'
        ],
        hud_bg_dark: '#05070a',
        hud_background: '#0a0e14',
        hud_border: '#1e466e',
        hud_title: '#00c8e6',
        hud_teal: '#00e6b4',
        hud_score: '#ffd750',
        hud_label: '#7896b4',
        hud_text: '#dce6f2'
    },
    blockout2: {
        name: 'blockout2',
        background: '#000000',
        pit_corner: '#00cc00',
        pit_grid: 'rgba(0, 153, 0, 0.45)',
        pit_opening: '#00ff00',
        pit_depth_rings: 'rgba(0, 119, 0, 0.35)',
        pit_floor_perimeter: '#00dd00',
        pit_floor_grid: 'rgba(0, 153, 0, 0.55)',
        cube_wireframe: '#000000',
        active_wireframe: '#ffffff',
        ghost_wireframe: 'rgba(180, 255, 180, 0.40)',
        ghost_alpha: 0.18,
        piece_colors: [
            '#2040ff', // Blue
            '#00e600', // Green
            '#00e6e6', // Cyan
            '#e61010', // Red
            '#ff1acc', // Magenta
            '#e69900', // Orange
            '#d9d9d9', // Silver
            '#ffe600'  // Yellow
        ],
        layer_colors: [
            '#2040ff', '#00e6e6', '#00e600', '#ffe600',
            '#e69900', '#e61010', '#ff1acc', '#9b30ff',
            '#00ffc8', '#ff70a6', '#5c93ff', '#d9d9d9'
        ],
        hud_bg_dark: '#000000',
        hud_background: '#020802',
        hud_border: '#009900',
        hud_title: '#00ff00',
        hud_teal: '#33ff66',
        hud_score: '#ffe600',
        hud_label: '#66cc66',
        hud_text: '#d8ffd8'
    }
};

export class Vec3i {
    constructor(x = 0, y = 0, z = 0) {
        this.x = x;
        this.y = y;
        this.z = z;
    }

    clone() {
        return new Vec3i(this.x, this.y, this.z);
    }

    add(o) {
        return new Vec3i(this.x + o.x, this.y + o.y, this.z + o.z);
    }

    sub(o) {
        return new Vec3i(this.x - o.x, this.y - o.y, this.z - o.z);
    }

    equals(o) {
        return this.x === o.x && this.y === o.y && this.z === o.z;
    }

    key() {
        return `${this.x},${this.y},${this.z}`;
    }
}

export class Mat3i {
    constructor(m = null) {
        if (m) {
            this.m = [
                [m[0][0], m[0][1], m[0][2]],
                [m[1][0], m[1][1], m[1][2]],
                [m[2][0], m[2][1], m[2][2]]
            ];
        } else {
            this.m = [
                [1, 0, 0],
                [0, 1, 0],
                [0, 0, 1]
            ];
        }
    }

    static identity() {
        return new Mat3i();
    }

    clone() {
        return new Mat3i(this.m);
    }

    multiply(o) {
        const res = new Mat3i();
        for (let r = 0; r < 3; ++r) {
            for (let c = 0; c < 3; ++c) {
                res.m[r][c] = this.m[r][0] * o.m[0][c] +
                              this.m[r][1] * o.m[1][c] +
                              this.m[r][2] * o.m[2][c];
            }
        }
        return res;
    }

    transform(v) {
        return new Vec3i(
            this.m[0][0] * v.x + this.m[0][1] * v.y + this.m[0][2] * v.z,
            this.m[1][0] * v.x + this.m[1][1] * v.y + this.m[1][2] * v.z,
            this.m[2][0] * v.x + this.m[2][1] * v.y + this.m[2][2] * v.z
        );
    }

    key() {
        const m = this.m;
        return `${m[0][0]},${m[0][1]},${m[0][2]},${m[1][0]},${m[1][1]},${m[1][2]},${m[2][0]},${m[2][1]},${m[2][2]}`;
    }

    static rot_x(dir) {
        if (dir > 0) {
            return new Mat3i([[1, 0, 0], [0, 0, -1], [0, 1, 0]]);
        } else {
            return new Mat3i([[1, 0, 0], [0, 0, 1], [0, -1, 0]]);
        }
    }

    static rot_y(dir) {
        if (dir > 0) {
            return new Mat3i([[0, 0, -1], [0, 1, 0], [1, 0, 0]]);
        } else {
            return new Mat3i([[0, 0, 1], [0, 1, 0], [-1, 0, 0]]);
        }
    }

    static rot_z(dir) {
        if (dir > 0) {
            return new Mat3i([[0, -1, 0], [1, 0, 0], [0, 0, 1]]);
        } else {
            return new Mat3i([[0, 1, 0], [-1, 0, 0], [0, 0, 1]]);
        }
    }
}
