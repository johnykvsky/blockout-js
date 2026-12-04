/**
 * BlockOut JS - Pieces & Piece Manager (Flat, Basic, and Extended 3D Polycube Sets)
 */

import { Vec3i, PieceSet } from './types.js';

export class Piece {
    constructor(id, name, cubes, low_score, high_score, color_index = id) {
        this.id = id;
        this.name = name;
        this.color_index = color_index;
        this.low_score = low_score;
        this.high_score = high_score;

        // Normalize cubes so min x, y, z are all 0
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        for (const c of cubes) {
            if (c.x < minX) minX = c.x;
            if (c.y < minY) minY = c.y;
            if (c.z < minZ) minZ = c.z;
        }
        this.cubes = cubes.map(c => new Vec3i(c.x - minX, c.y - minY, c.z - minZ));

        let maxX = 0, maxY = 0, maxZ = 0;
        for (const c of this.cubes) {
            if (c.x > maxX) maxX = c.x;
            if (c.y > maxY) maxY = c.y;
            if (c.z > maxZ) maxZ = c.z;
        }
        this.width = maxX + 1;
        this.height = maxY + 1;
        this.depth = maxZ + 1;

        // True geometric bounding-box center so pieces rotate in place without drifting
        this.cx = (this.width - 1) * 0.5;
        this.cy = (this.height - 1) * 0.5;
        this.cz = (this.depth - 1) * 0.5;
    }

    /**
     * Transform local cubes by 3x3 integer rotation matrix `rot` around geometric center,
     * then translate by integer `offset`.
     * Because all cubes share the same fractional parity after signed permutation,
     * Math.floor(v + 0.5) guarantees exact rigid-body grid placement with zero collapse.
     */
    get_transformed(rot, offset) {
        const res = [];
        const m = rot.m;
        const cx = this.cx;
        const cy = this.cy;
        const cz = this.cz;

        for (const c of this.cubes) {
            const dx = c.x - cx;
            const dy = c.y - cy;
            const dz = c.z - cz;

            const rx = m[0][0] * dx + m[0][1] * dy + m[0][2] * dz + cx;
            const ry = m[1][0] * dx + m[1][1] * dy + m[1][2] * dz + cy;
            const rz = m[2][0] * dx + m[2][1] * dy + m[2][2] * dz + cz;

            res.push(new Vec3i(
                Math.floor(rx + 0.5) + offset.x,
                Math.floor(ry + 0.5) + offset.y,
                Math.floor(rz + 0.5) + offset.z
            ));
        }
        return res;
    }
}

// Helper to parse compact coordinate tuples [[x,y,z], ...]
function pts(arr) {
    return arr.map(([x, y, z]) => ({ x, y, z }));
}

// ============================================================
// Classic BlockOut Polycube Catalog
// ============================================================

// 8 Flat Fun pieces (1–4 cubes, all 2D flat)
const FLAT_DEFS = [
    ['Monomino',    [[0,0,0]],                                         14, 156, 0],
    ['Domino',      [[0,0,0],[0,1,0]],                                 14, 156, 1],
    ['I-Tromino',   [[0,0,0],[0,1,0],[0,2,0]],                         27, 307, 2],
    ['L-Tromino',   [[0,0,0],[1,0,0],[1,1,0]],                         27, 307, 3],
    ['Square',      [[0,0,0],[1,0,0],[0,1,0],[1,1,0]],                 14, 156, 4],
    ['T-Tetromino', [[0,0,0],[1,0,0],[2,0,0],[1,1,0]],                 40, 461, 5],
    ['Z-Tetromino', [[1,0,0],[2,0,0],[0,1,0],[1,1,0]],                 40, 461, 6],
    ['L-Tetromino', [[0,0,0],[1,0,0],[2,0,0],[2,1,0]],                 27, 307, 7]
];

// 3D Tetracubes (3 true 3D chiral/corner pieces from classic BlockOut Basic set)
const BASIC_3D_DEFS = [
    ['3D Tripod',     [[0,0,0],[1,0,0],[0,1,0],[0,0,1]],               54, 615, 5],
    ['3D Right Twist',[[0,0,0],[1,0,0],[1,1,0],[1,1,1]],               68, 769, 6],
    ['3D Left Twist', [[0,0,0],[0,1,0],[1,1,0],[1,1,1]],               68, 769, 7]
];

// Classic BlockOut Basic set (10 pieces: 7 flat + 3 signature 3D tetracubes)
const BASIC_DEFS = [
    FLAT_DEFS[0], // Monomino
    FLAT_DEFS[1], // Domino
    FLAT_DEFS[2], // I-Tromino
    FLAT_DEFS[3], // L-Tromino
    FLAT_DEFS[5], // T-Tetromino
    FLAT_DEFS[6], // Z-Tetromino
    FLAT_DEFS[7], // L-Tetromino
    ...BASIC_3D_DEFS
];

// Extra pieces to complete the full 41-piece Extended BlockOut polycube catalog:
// 1 monomino + 1 domino + 2 trominoes + 8 tetracubes (incl. I-4) + 29 pentacubes = 41
const EXTENDED_EXTRA_DEFS = [
    // Remaining 4-cube piece (I-Tetromino)
    ['I-Tetromino', [[0,0,0],[0,1,0],[0,2,0],[0,3,0]],                 40, 461, 2],

    // 12 Flat Pentominoes (5 cubes, depth 1)
    ['F-Pento',     [[1,0,0],[2,0,0],[0,1,0],[1,1,0],[1,2,0]],         81, 922, 0],
    ['I-Pento',     [[0,0,0],[0,1,0],[0,2,0],[0,3,0],[0,4,0]],         68, 769, 1],
    ['L-Pento',     [[0,0,0],[0,1,0],[0,2,0],[0,3,0],[1,3,0]],         68, 769, 2],
    ['N-Pento',     [[0,0,0],[0,1,0],[1,1,0],[1,2,0],[1,3,0]],         81, 922, 3],
    ['P-Pento',     [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,2,0]],         54, 615, 4],
    ['T-Pento',     [[0,0,0],[1,0,0],[2,0,0],[1,1,0],[1,2,0]],         81, 922, 5],
    ['U-Pento',     [[0,0,0],[2,0,0],[0,1,0],[1,1,0],[2,1,0]],         68, 769, 6],
    ['V-Pento',     [[0,0,0],[0,1,0],[0,2,0],[1,2,0],[2,2,0]],         68, 769, 7],
    ['W-Pento',     [[0,0,0],[0,1,0],[1,1,0],[1,2,0],[2,2,0]],         81, 922, 0],
    ['X-Pento',     [[1,0,0],[0,1,0],[1,1,0],[2,1,0],[1,2,0]],         95, 1076, 1],
    ['Y-Pento',     [[0,0,0],[0,1,0],[0,2,0],[0,3,0],[1,1,0]],         81, 922, 2],
    ['Z-Pento',     [[0,0,0],[1,0,0],[1,1,0],[1,2,0],[2,2,0]],         81, 922, 3],

    // 17 True 3D Pentacubes (all mathematically distinct 3D pentacubes up to 24 proper rotations)
    ['3D Square-Peg',  [[0,0,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]],      68,  769, 4],
    ['3D Step-L',      [[2,0,0],[1,0,0],[1,1,0],[0,1,0],[0,1,1]],      95, 1076, 5],
    ['3D Arch-Block',  [[0,0,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1]],      81,  922, 6],
    ['3D Helix-L',     [[2,0,0],[1,0,0],[1,0,1],[1,1,1],[0,1,1]],     108, 1230, 7],
    ['3D Corner-L',    [[2,0,0],[1,0,0],[0,0,0],[0,0,1],[0,1,1]],      95, 1076, 0],
    ['3D Fork-L',      [[2,0,0],[1,0,0],[1,0,1],[0,0,0],[0,1,0]],      95, 1076, 1],
    ['3D Twisted-T',   [[2,0,0],[1,0,0],[1,0,1],[1,1,0],[0,0,1]],     108, 1230, 2],
    ['3D T-Tower',     [[2,0,0],[1,0,0],[1,1,0],[1,1,1],[0,0,0]],      95, 1076, 3],
    ['3D Spiral-L',    [[2,0,0],[1,0,0],[1,1,0],[1,1,1],[0,1,1]],     108, 1230, 4],
    ['3D Step-R',      [[2,0,0],[2,0,1],[1,0,1],[1,1,1],[0,1,1]],      95, 1076, 5],
    ['3D Hook-L',      [[2,0,0],[1,0,0],[0,0,0],[0,1,0],[0,1,1]],      95, 1076, 6],
    ['3D Z-Tower-L',   [[2,0,0],[1,0,0],[1,1,0],[1,1,1],[0,1,0]],      95, 1076, 7],
    ['3D Fork-R',      [[2,0,0],[1,0,0],[1,1,0],[0,0,0],[0,0,1]],      95, 1076, 0],
    ['3D Hook-R',      [[0,0,0],[0,0,1],[1,0,1],[2,0,1],[2,1,1]],      95, 1076, 1],
    ['3D Corner-R',    [[2,0,0],[2,0,1],[1,0,1],[0,0,1],[0,1,1]],      95, 1076, 2],
    ['3D L-Tripod',    [[2,0,0],[1,0,0],[0,0,0],[0,0,1],[0,1,0]],      81,  922, 3],
    ['3D T-Cross',     [[2,0,0],[1,0,0],[1,0,1],[1,1,0],[0,0,0]],      95, 1076, 4]
];

const EXTENDED_DEFS = [
    ...FLAT_DEFS,
    ...BASIC_3D_DEFS,
    ...EXTENDED_EXTRA_DEFS
];

export class PieceManager {
    constructor(pieceSet = PieceSet.Basic, maxWidth = 5, maxHeight = 5) {
        this.pieceSet = pieceSet;
        this.pieces = [];
        this.bag = [];
        this.bag_index = 0;

        let defs;
        if (pieceSet === PieceSet.Flat) {
            defs = FLAT_DEFS;
        } else if (pieceSet === PieceSet.Extended) {
            defs = EXTENDED_DEFS;
        } else {
            defs = BASIC_DEFS;
        }

        // Filter out pieces wider/taller than the pit opening (e.g. I-Pento in a 3x3 pit)
        const maxDim = Math.max(maxWidth, maxHeight);
        let idx = 0;
        for (const [name, coords, low, high, colorIdx] of defs) {
            const p = new Piece(idx, name, pts(coords), low, high, colorIdx);
            if (p.width <= maxWidth && p.height <= maxHeight) {
                this.pieces.push(p);
                idx++;
            } else if (p.width <= maxDim && p.height <= maxDim && p.width <= maxHeight && p.height <= maxWidth) {
                // Swap x/y so piece fits a rectangular pit opening
                const swapped = coords.map(([x, y, z]) => ({ x: y, y: x, z }));
                this.pieces.push(new Piece(idx, name, swapped, low, high, colorIdx));
                idx++;
            }
        }

        // Safety fallback if a tiny pit filtered everything
        if (this.pieces.length === 0) {
            const [name, coords, low, high, colorIdx] = FLAT_DEFS[0];
            this.pieces.push(new Piece(0, name, pts(coords), low, high, colorIdx));
        }

        this.reset_bag();
    }

    get_piece(id) {
        return this.pieces[id];
    }

    reset_bag() {
        this.bag = this.pieces.map((_, i) => i);
        // Fisher-Yates shuffle
        for (let i = this.bag.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
        this.bag_index = 0;
    }

    draw_next() {
        if (this.bag_index >= this.bag.length) {
            this.reset_bag();
        }
        const id = this.bag[this.bag_index++];
        return this.get_piece(id);
    }
}
