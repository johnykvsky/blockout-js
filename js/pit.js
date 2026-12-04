/**
 * BlockOut JS - Pit Grid & Collision Detection
 */

import { Vec3i } from './types.js';

export class Pit {
    constructor(w = 5, h = 5, d = 10) {
        this.version = 0;
        this.resize(w, h, d);
    }

    resize(w, h, d) {
        this.w = w;
        this.h = h;
        this.d = d;
        this.cells = new Int32Array(w * h * d);
        this.version++;
    }

    clear() {
        this.cells.fill(0);
        this.version++;
    }

    index(x, y, z) {
        return z * (this.w * this.h) + y * this.w + x;
    }

    in_bounds(x, y, z) {
        return x >= 0 && x < this.w && y >= 0 && y < this.h && z >= 0 && z < this.d;
    }

    get(x, y, z) {
        if (!this.in_bounds(x, y, z)) {
            return 1; // Out of bounds is considered solid
        }
        return this.cells[this.index(x, y, z)];
    }

    set(x, y, z, val) {
        if (this.in_bounds(x, y, z)) {
            this.cells[this.index(x, y, z)] = val;
            this.version++;
        }
    }

    is_line_full(z) {
        if (z < 0 || z >= this.d) return false;
        const base = z * this.w * this.h;
        const total = this.w * this.h;
        for (let i = 0; i < total; ++i) {
            if (this.cells[base + i] === 0) return false;
        }
        return true;
    }

    is_line_empty(z) {
        if (z < 0 || z >= this.d) return true;
        const base = z * this.w * this.h;
        const total = this.w * this.h;
        for (let i = 0; i < total; ++i) {
            if (this.cells[base + i] !== 0) return false;
        }
        return true;
    }

    line_cube_count(z) {
        if (z < 0 || z >= this.d) return 0;
        const base = z * this.w * this.h;
        const total = this.w * this.h;
        let count = 0;
        for (let i = 0; i < total; ++i) {
            if (this.cells[base + i] !== 0) count++;
        }
        return count;
    }

    is_empty() {
        for (let i = 0; i < this.cells.length; ++i) {
            if (this.cells[i] !== 0) return false;
        }
        return true;
    }

    get_full_lines() {
        const full = [];
        for (let z = 0; z < this.d; ++z) {
            if (this.is_line_full(z)) {
                full.push(z);
            }
        }
        return full;
    }

    remove_full_lines() {
        let removed = 0;
        let k = this.d - 1;
        const layerSize = this.w * this.h;

        while (k >= 0) {
            if (this.is_line_full(k)) {
                // Drop everything above layer k down by 1
                for (let z = k; z > 0; --z) {
                    const dstBase = z * layerSize;
                    const srcBase = (z - 1) * layerSize;
                    for (let i = 0; i < layerSize; ++i) {
                        this.cells[dstBase + i] = this.cells[srcBase + i];
                    }
                }
                // Clear top layer (z = 0)
                for (let i = 0; i < layerSize; ++i) {
                    this.cells[i] = 0;
                }
                removed++;
            } else {
                k--;
            }
        }

        if (removed > 0) {
            this.version++;
        }
        return removed;
    }

    get_out_of_bounds(x, y, z) {
        let ox = 0, oy = 0, oz = 0;

        if (x < 0) ox = -x;
        if (x >= this.w) ox = this.w - x - 1;

        if (y < 0) oy = -y;
        if (y >= this.h) oy = this.h - y - 1;

        if (z < 0) oz = -z;
        if (z >= this.d) oz = this.d - z - 1;

        return { ox, oy, oz };
    }

    is_overlap(cubes) {
        let overlap = false;
        let col_pos = null;
        let mox = 0, moy = 0, moz = 0;

        for (const c of cubes) {
            if (this.get(c.x, c.y, c.z) !== 0) {
                if (!overlap) {
                    col_pos = c.clone();
                }
                overlap = true;
            }

            const { ox, oy, oz } = this.get_out_of_bounds(c.x, c.y, c.z);
            if (Math.abs(ox) > Math.abs(mox)) mox = ox;
            if (Math.abs(oy) > Math.abs(moy)) moy = oy;
            if (Math.abs(oz) > Math.abs(moz)) moz = oz;
        }

        return {
            overlap,
            col_pos,
            max_nudge: new Vec3i(mox, moy, moz)
        };
    }

    add_cubes(cubes, val) {
        for (const c of cubes) {
            if (this.in_bounds(c.x, c.y, c.z)) {
                this.cells[this.index(c.x, c.y, c.z)] = val;
            }
        }
        this.version++;
    }
}
