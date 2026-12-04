/**
 * BlockOut JS - Three.js 3D WebGL Renderer
 * Features: Dirty-flag caching, batched wireframes, proper rgba parsing,
 *           smooth lerp/slerp piece animation, layer-clear flash effects,
 *           camera shake, ResizeObserver, and zero per-frame leaks.
 */

import * as THREE from 'three';
import { THEMES, parseColorAndAlpha } from './types.js';

export class ThreeRenderer {
    constructor(canvasContainer, themeName = 'default', colorByLayer = true) {
        this.container = canvasContainer;
        this.theme = THEMES[themeName] || THEMES.default;
        this.colorByLayer = colorByLayer;
        this.cubeSize = 1.0;

        // Scene & Camera
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(this.theme.background);

        this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
        this.camera.up.set(0, 1, 0);

        // WebGL Renderer with graceful failure propagation
        try {
            this.renderer = new THREE.WebGLRenderer({
                antialias: true,
                powerPreference: 'high-performance'
            });
        } catch (err) {
            throw new Error(`WebGL initialization failed: ${err.message || err}`);
        }

        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.domElement.style.display = 'block';
        this.container.appendChild(this.renderer.domElement);

        this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
        });

        // Lights
        this.ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
        this.scene.add(this.ambientLight);

        this.dirLight = new THREE.DirectionalLight(0xffffff, 0.65);
        this.dirLight.position.set(-10, 18, -16);
        this.scene.add(this.dirLight);

        this.rimLight = new THREE.DirectionalLight(0x88ccff, 0.25);
        this.rimLight.position.set(12, -12, -8);
        this.scene.add(this.rimLight);

        // Scene Groups
        this.pitGroup = new THREE.Group();
        this.cubesGroup = new THREE.Group();
        this.clearEffectsGroup = new THREE.Group();
        this.ghostGroup = new THREE.Group();
        this.activePivot = new THREE.Group();
        this.sparksGroup = new THREE.Group();

        this.scene.add(this.pitGroup);
        this.scene.add(this.cubesGroup);
        this.scene.add(this.clearEffectsGroup);
        this.scene.add(this.ghostGroup);
        this.scene.add(this.activePivot);
        this.scene.add(this.sparksGroup);

        // Shared base geometries (never disposed per-frame)
        this.cubeGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
        this.cubeEdgesGeo = new THREE.EdgesGeometry(this.cubeGeo);

        // Reusable spark mesh (no per-frame geometry allocation or leak)
        const tempSphere = new THREE.SphereGeometry(1.0, 10, 8);
        this.sparkGeo = new THREE.WireframeGeometry(tempSphere);
        tempSphere.dispose();
        this.sparkMat = new THREE.LineBasicMaterial({
            color: new THREE.Color('#ff8c00'),
            transparent: true,
            opacity: 0.0,
            depthWrite: false
        });
        this.sparkMesh = new THREE.LineSegments(this.sparkGeo, this.sparkMat);
        this.sparkMesh.visible = false;
        this.sparksGroup.add(this.sparkMesh);

        // Cached material pools
        this.placedMaterialCache = new Map();
        this.placedEdgeMat = this._makeLineMaterial(this.theme.cube_wireframe);
        this.clearingMeshes = [];

        // Dirty-check caches
        this.cachedPitKey = '';
        this.cachedCubesKey = '';
        this.cachedGhostKey = '';
        this.cachedActivePieceRef = null;
        this.cachedActiveTheme = '';
        this.cachedActiveVersion = -1;
        this.cachedClearKey = '';

        // Smooth active-piece transform animation state
        this.activeCurrentPos = new THREE.Vector3();
        this.activeTargetPos = new THREE.Vector3();
        this.activeCurrentQuat = new THREE.Quaternion();
        this.activeTargetQuat = new THREE.Quaternion();
        this.activeHasTransform = false;
        this._tmpMat4 = new THREE.Matrix4();

        // Camera base + shake state
        this.baseCamPos = new THREE.Vector3(0, 0, -10);
        this.baseLookAt = new THREE.Vector3(0, 0, 5);
        this.shakeIntensity = 0.0;
        this.shakeTime = 0.0;

        // Observe container size changes directly
        this.resizeObserver = null;
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => this.onResize());
            this.resizeObserver.observe(this.container);
        }

        this.onResize();
    }

    _makeLineMaterial(colorStr, extraOpacity = 1.0) {
        const { hex, alpha } = parseColorAndAlpha(colorStr, 1.0);
        const finalOpacity = Math.max(0, Math.min(1, alpha * extraOpacity));
        return new THREE.LineBasicMaterial({
            color: new THREE.Color(hex),
            transparent: finalOpacity < 0.999,
            opacity: finalOpacity,
            depthWrite: finalOpacity >= 0.999
        });
    }

    _getPlacedMaterial(colHex) {
        let mat = this.placedMaterialCache.get(colHex);
        if (!mat) {
            mat = new THREE.MeshLambertMaterial({
                color: new THREE.Color(colHex)
            });
            this.placedMaterialCache.set(colHex, mat);
        }
        return mat;
    }

    _disposeMaterialCache() {
        for (const mat of this.placedMaterialCache.values()) {
            mat.dispose();
        }
        this.placedMaterialCache.clear();
    }

    setTheme(themeName) {
        this.theme = THEMES[themeName] || THEMES.default;
        this.scene.background = new THREE.Color(this.theme.background);
        this.placedEdgeMat.dispose();
        this.placedEdgeMat = this._makeLineMaterial(this.theme.cube_wireframe);
        this._disposeMaterialCache();

        this.cachedPitKey = '';
        this.cachedCubesKey = '';
        this.cachedGhostKey = '';
        this.cachedActiveTheme = '';
    }

    setColorByLayer(enabled) {
        const next = !!enabled;
        if (this.colorByLayer !== next) {
            this.colorByLayer = next;
            this.cachedCubesKey = '';
        }
    }

    addShake(intensity) {
        this.shakeIntensity = Math.min(0.55, Math.max(this.shakeIntensity, intensity));
    }

    onResize() {
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        if (width === 0 || height === 0) return;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height, false);
        this.renderer.domElement.style.width = `${width}px`;
        this.renderer.domElement.style.height = `${height}px`;
    }

    updateCamera(pit, dt = 0) {
        const halfFovRad = (50.0 * 0.5 * Math.PI) / 180.0;
        const halfW = (pit.w * 0.5) * 1.24;
        const halfH = (pit.h * 0.5) * 1.24;

        const reqDistV = halfH / Math.tan(halfFovRad);
        const reqDistH = halfW / (Math.tan(halfFovRad) * Math.max(0.1, this.camera.aspect));
        const dist = Math.max(reqDistV, reqDistH);

        this.baseCamPos.set(0, 0, -0.5 - dist);
        this.baseLookAt.set(0, 0, pit.d * 0.5);

        let sx = 0, sy = 0;
        if (this.shakeIntensity > 0.001) {
            this.shakeTime += dt * 45.0;
            sx = Math.sin(this.shakeTime * 1.7) * this.shakeIntensity;
            sy = Math.cos(this.shakeTime * 2.3) * this.shakeIntensity;
            this.shakeIntensity *= Math.exp(-dt * 16.0);
            if (this.shakeIntensity < 0.002) this.shakeIntensity = 0;
        }

        this.camera.position.set(this.baseCamPos.x + sx, this.baseCamPos.y + sy, this.baseCamPos.z);
        this.camera.lookAt(this.baseLookAt);
    }

    gridToWorld(gx, gy, gz, pitW, pitH) {
        const wx = ((pitW - 1) * 0.5 - gx) * this.cubeSize;
        const wy = ((pitH - 1) * 0.5 - gy) * this.cubeSize;
        const wz = gz * this.cubeSize;
        return new THREE.Vector3(wx, wy, wz);
    }

    vertexToWorld(vx, vy, vz, pitW, pitH) {
        const wx = (pitW * 0.5 - vx) * this.cubeSize;
        const wy = (pitH * 0.5 - vy) * this.cubeSize;
        const wz = (vz - 0.5) * this.cubeSize;
        return new THREE.Vector3(wx, wy, wz);
    }

    getPieceColorHex(colorIndex) {
        if (!this.theme.piece_colors || this.theme.piece_colors.length === 0) return '#ffffff';
        return this.theme.piece_colors[Math.abs(colorIndex) % this.theme.piece_colors.length];
    }

    getLayerColorHex(z, depth) {
        if (!this.theme.layer_colors || this.theme.layer_colors.length === 0) return '#ffffff';
        let levelFromFloor = (depth - 1) - z;
        if (levelFromFloor < 0) levelFromFloor = 0;
        const idx = levelFromFloor % this.theme.layer_colors.length;
        return this.theme.layer_colors[idx];
    }

    clearGroup(group, disposeMaterials = true) {
        const disposedMats = new Set();
        while (group.children.length > 0) {
            const obj = group.children[0];
            group.remove(obj);
            if (obj.geometry && obj.geometry !== this.cubeGeo && obj.geometry !== this.cubeEdgesGeo) {
                obj.geometry.dispose();
            }
            if (disposeMaterials && obj.material && obj.material !== this.placedEdgeMat && !disposedMats.has(obj.material)) {
                obj.material.dispose();
                disposedMats.add(obj.material);
            }
        }
    }

    /**
     * Build batched pit wireframe (at most 6 LineSegments draw calls total).
     */
    buildPitWireframe(pit) {
        const pitKey = `${pit.w}x${pit.h}x${pit.d}_${this.theme.name}`;
        if (this.cachedPitKey === pitKey) return;
        this.cachedPitKey = pitKey;

        this.clearGroup(this.pitGroup, true);

        const hw = pit.w * 0.5 * this.cubeSize;
        const hh = pit.h * 0.5 * this.cubeSize;
        const zFront = -0.5 * this.cubeSize;
        const zBack = (pit.d - 0.5) * this.cubeSize;

        // Bucket line segments by color string to batch draw calls
        const buckets = new Map();
        const pushSeg = (colorStr, p1, p2) => {
            let list = buckets.get(colorStr);
            if (!list) {
                list = [];
                buckets.set(colorStr, list);
            }
            list.push(p1, p2);
        };

        // 1. Longitudinal grid lines along Top & Bottom walls
        for (let x = 0; x <= pit.w; ++x) {
            const wx = -hw + x * this.cubeSize;
            const isCorner = (x === 0 || x === pit.w);
            const col = isCorner ? this.theme.pit_corner : this.theme.pit_grid;
            pushSeg(col, new THREE.Vector3(wx, hh, zFront), new THREE.Vector3(wx, hh, zBack));
            pushSeg(col, new THREE.Vector3(wx, -hh, zFront), new THREE.Vector3(wx, -hh, zBack));
        }

        // 2. Longitudinal grid lines along Left & Right walls (skip duplicate corners)
        for (let y = 1; y < pit.h; ++y) {
            const wy = -hh + y * this.cubeSize;
            const col = this.theme.pit_grid;
            pushSeg(col, new THREE.Vector3(-hw, wy, zFront), new THREE.Vector3(-hw, wy, zBack));
            pushSeg(col, new THREE.Vector3(hw, wy, zFront), new THREE.Vector3(hw, wy, zBack));
        }

        // 3. Depth perimeter rings
        for (let z = 0; z <= pit.d; ++z) {
            const wz = (z - 0.5) * this.cubeSize;
            let ringCol = this.theme.pit_depth_rings;
            if (z === 0) ringCol = this.theme.pit_opening;
            else if (z === pit.d) ringCol = this.theme.pit_floor_perimeter;

            pushSeg(ringCol, new THREE.Vector3(-hw, -hh, wz), new THREE.Vector3(hw, -hh, wz));
            pushSeg(ringCol, new THREE.Vector3(hw, -hh, wz), new THREE.Vector3(hw, hh, wz));
            pushSeg(ringCol, new THREE.Vector3(hw, hh, wz), new THREE.Vector3(-hw, hh, wz));
            pushSeg(ringCol, new THREE.Vector3(-hw, hh, wz), new THREE.Vector3(-hw, -hh, wz));
        }

        // 4. Back floor grid lines
        for (let x = 1; x < pit.w; ++x) {
            const wx = -hw + x * this.cubeSize;
            pushSeg(this.theme.pit_floor_grid, new THREE.Vector3(wx, -hh, zBack), new THREE.Vector3(wx, hh, zBack));
        }
        for (let y = 1; y < pit.h; ++y) {
            const wy = -hh + y * this.cubeSize;
            pushSeg(this.theme.pit_floor_grid, new THREE.Vector3(-hw, wy, zBack), new THREE.Vector3(hw, wy, zBack));
        }

        for (const [colorStr, points] of buckets.entries()) {
            const geo = new THREE.BufferGeometry().setFromPoints(points);
            const mat = this._makeLineMaterial(colorStr);
            const lines = new THREE.LineSegments(geo, mat);
            this.pitGroup.add(lines);
        }
    }

    /**
     * Rebuild placed cubes ONLY when pit version, theme, color mode, or clearing layers change.
     */
    renderCubes(game) {
        const pit = game.pit;
        const clearKey = game.clearing_layers.join(',');
        const cubesKey = `${pit.version}_${this.theme.name}_${this.colorByLayer}_${clearKey}`;

        if (this.cachedCubesKey !== cubesKey) {
            this.cachedCubesKey = cubesKey;

            // Dispose only per-clearing materials; keep cached palette materials alive
            while (this.cubesGroup.children.length > 0) {
                const obj = this.cubesGroup.children[0];
                this.cubesGroup.remove(obj);
                if (obj.userData.disposeMaterial && obj.material) {
                    obj.material.dispose();
                }
            }
            this.clearingMeshes = [];

            const clearingSet = new Set(game.clearing_layers);

            for (let z = 0; z < pit.d; ++z) {
                const isClearing = clearingSet.has(z);
                for (let y = 0; y < pit.h; ++y) {
                    for (let x = 0; x < pit.w; ++x) {
                        const val = pit.get(x, y, z);
                        if (val > 0) {
                            const pos = this.gridToWorld(x, y, z, pit.w, pit.h);
                            const colHex = this.colorByLayer
                                ? this.getLayerColorHex(z, pit.d)
                                : this.getPieceColorHex(val - 1);

                            let meshMat;
                            let disposeMat = false;
                            if (isClearing) {
                                meshMat = new THREE.MeshLambertMaterial({
                                    color: new THREE.Color(colHex),
                                    emissive: new THREE.Color('#ffffff'),
                                    emissiveIntensity: 0.7,
                                    transparent: true,
                                    opacity: 1.0
                                });
                                disposeMat = true;
                            } else {
                                meshMat = this._getPlacedMaterial(colHex);
                            }

                            const mesh = new THREE.Mesh(this.cubeGeo, meshMat);
                            mesh.position.copy(pos);
                            mesh.userData.disposeMaterial = disposeMat;
                            this.cubesGroup.add(mesh);

                            if (isClearing) {
                                this.clearingMeshes.push(mesh);
                            } else {
                                const edgeLines = new THREE.LineSegments(this.cubeEdgesGeo, this.placedEdgeMat);
                                edgeLines.position.copy(pos);
                                this.cubesGroup.add(edgeLines);
                            }
                        }
                    }
                }
            }
        }

        // Animate clearing cubes & expanding flash rings
        this.renderClearEffects(game);
    }

    renderClearEffects(game) {
        const clearKey = game.clearing_layers.join(',');
        if (!game.is_clearing()) {
            if (this.clearEffectsGroup.children.length > 0) {
                this.clearGroup(this.clearEffectsGroup, true);
                this.cachedClearKey = '';
            }
            return;
        }

        const prog = game.clear_progress(); // 0 -> 1
        const pulse = Math.sin(prog * Math.PI);
        const scale = Math.max(0.05, 1.0 - prog * 0.45);

        for (const mesh of this.clearingMeshes) {
            mesh.scale.setScalar(scale);
            mesh.material.emissiveIntensity = 0.4 + 0.8 * pulse;
            mesh.material.opacity = Math.max(0.05, 1.0 - prog * 0.85);
        }

        // Build glowing perimeter rings for clearing layers once per clear event
        if (this.cachedClearKey !== clearKey) {
            this.cachedClearKey = clearKey;
            this.clearGroup(this.clearEffectsGroup, true);

            const hw = game.pit.w * 0.5 * this.cubeSize;
            const hh = game.pit.h * 0.5 * this.cubeSize;

            for (const z of game.clearing_layers) {
                const wz = z * this.cubeSize;
                const pts = [
                    new THREE.Vector3(-hw, -hh, wz), new THREE.Vector3(hw, -hh, wz),
                    new THREE.Vector3(hw, -hh, wz), new THREE.Vector3(hw, hh, wz),
                    new THREE.Vector3(hw, hh, wz), new THREE.Vector3(-hw, hh, wz),
                    new THREE.Vector3(-hw, hh, wz), new THREE.Vector3(-hw, -hh, wz)
                ];
                const geo = new THREE.BufferGeometry().setFromPoints(pts);
                const mat = new THREE.LineBasicMaterial({
                    color: new THREE.Color('#ffffff'),
                    transparent: true,
                    opacity: 1.0,
                    depthWrite: false
                });
                const ring = new THREE.LineSegments(geo, mat);
                ring.userData.baseZ = wz;
                this.clearEffectsGroup.add(ring);
            }
        }

        for (const ring of this.clearEffectsGroup.children) {
            const expand = 1.0 + prog * 0.16;
            ring.scale.set(expand, expand, 1.0);
            ring.material.opacity = Math.max(0, 1.0 - prog);
        }
    }

    /**
     * Compute merged outline edge endpoints for an arbitrary set of integer grid cubes.
     */
    getOutlinePoints(cubes, toVertexFn) {
        if (!cubes || cubes.length === 0) return [];

        const occ = new Set();
        for (const c of cubes) {
            occ.add(`${c.x},${c.y},${c.z}`);
        }
        const contains = (x, y, z) => occ.has(`${x},${y},${z}`);

        const candidateEdges = new Set();
        const makeKey = (axis, x, y, z) => `${axis},${x},${y},${z}`;

        for (const c of cubes) {
            candidateEdges.add(makeKey(0, c.x, c.y, c.z));
            candidateEdges.add(makeKey(0, c.x, c.y + 1, c.z));
            candidateEdges.add(makeKey(0, c.x, c.y, c.z + 1));
            candidateEdges.add(makeKey(0, c.x, c.y + 1, c.z + 1));

            candidateEdges.add(makeKey(1, c.x, c.y, c.z));
            candidateEdges.add(makeKey(1, c.x + 1, c.y, c.z));
            candidateEdges.add(makeKey(1, c.x, c.y, c.z + 1));
            candidateEdges.add(makeKey(1, c.x + 1, c.y, c.z + 1));

            candidateEdges.add(makeKey(2, c.x, c.y, c.z));
            candidateEdges.add(makeKey(2, c.x + 1, c.y, c.z));
            candidateEdges.add(makeKey(2, c.x, c.y + 1, c.z));
            candidateEdges.add(makeKey(2, c.x + 1, c.y + 1, c.z));
        }

        const xLines = new Map();
        const yLines = new Map();
        const zLines = new Map();

        for (const key of candidateEdges) {
            const parts = key.split(',').map(Number);
            const axis = parts[0], ex = parts[1], ey = parts[2], ez = parts[3];

            let b0 = false, b1 = false, b2 = false, b3 = false;
            if (axis === 0) {
                b0 = contains(ex, ey - 1, ez - 1);
                b1 = contains(ex, ey,     ez - 1);
                b2 = contains(ex, ey,     ez);
                b3 = contains(ex, ey - 1, ez);
            } else if (axis === 1) {
                b0 = contains(ex - 1, ey, ez - 1);
                b1 = contains(ex,     ey, ez - 1);
                b2 = contains(ex,     ey, ez);
                b3 = contains(ex - 1, ey, ez);
            } else {
                b0 = contains(ex - 1, ey - 1, ez);
                b1 = contains(ex,     ey - 1, ez);
                b2 = contains(ex,     ey,     ez);
                b3 = contains(ex - 1, ey,     ez);
            }

            const k = (b0 ? 1 : 0) + (b1 ? 1 : 0) + (b2 ? 1 : 0) + (b3 ? 1 : 0);
            const isOutline = (k === 1) || (k === 3) || (k === 2 && (b0 === b2));

            if (isOutline) {
                if (axis === 0) {
                    const fKey = `${ey},${ez}`;
                    if (!xLines.has(fKey)) xLines.set(fKey, []);
                    xLines.get(fKey).push(ex);
                } else if (axis === 1) {
                    const fKey = `${ex},${ez}`;
                    if (!yLines.has(fKey)) yLines.set(fKey, []);
                    yLines.get(fKey).push(ey);
                } else {
                    const fKey = `${ex},${ey}`;
                    if (!zLines.has(fKey)) zLines.set(fKey, []);
                    zLines.get(fKey).push(ez);
                }
            }
        }

        const points = [];
        const mergeAndEmit = (map, axis) => {
            for (const [fixedStr, vals] of map.entries()) {
                const fixed = fixedStr.split(',').map(Number);
                vals.sort((a, b) => a - b);

                let i = 0;
                while (i < vals.length) {
                    const start = vals[i];
                    let end = start;
                    while (i + 1 < vals.length && vals[i + 1] === end + 1) {
                        end = vals[i + 1];
                        ++i;
                    }
                    ++i;

                    if (axis === 0) {
                        points.push(
                            toVertexFn(start, fixed[0], fixed[1]),
                            toVertexFn(end + 1, fixed[0], fixed[1])
                        );
                    } else if (axis === 1) {
                        points.push(
                            toVertexFn(fixed[0], start, fixed[1]),
                            toVertexFn(fixed[0], end + 1, fixed[1])
                        );
                    } else {
                        points.push(
                            toVertexFn(fixed[0], fixed[1], start),
                            toVertexFn(fixed[0], fixed[1], end + 1)
                        );
                    }
                }
            }
        };

        mergeAndEmit(xLines, 0);
        mergeAndEmit(yLines, 1);
        mergeAndEmit(zLines, 2);

        return points;
    }

    /**
     * Build active piece geometry once per spawn in local centroid frame,
     * then smoothly interpolate position & rotation quaternion on every frame.
     */
    renderActivePiece(game, dt) {
        const activeCubes = game.get_active_cubes();
        if (!game.current_piece || activeCubes.length === 0) {
            this.activePivot.visible = false;
            this.cachedActivePieceRef = null;
            this.activeHasTransform = false;
            return;
        }

        this.activePivot.visible = true;
        const piece = game.current_piece;

        // Rebuild local piece mesh + batched wireframe only on new spawn or theme change
        const isNewPiece = (this.cachedActivePieceRef !== piece || this.cachedActiveTheme !== this.theme.name);
        if (isNewPiece) {
            this.clearGroup(this.activePivot, true);
            this.cachedActivePieceRef = piece;
            this.cachedActiveTheme = this.theme.name;
            this.activeHasTransform = false;

            // Compute exact local cube centroid
            let avgX = 0, avgY = 0, avgZ = 0;
            for (const c of piece.cubes) {
                avgX += c.x;
                avgY += c.y;
                avgZ += c.z;
            }
            const invN = 1.0 / piece.cubes.length;
            avgX *= invN;
            avgY *= invN;
            avgZ *= invN;

            const pieceColor = this.getPieceColorHex(piece.color_index);
            const activeMat = new THREE.MeshLambertMaterial({
                color: new THREE.Color(pieceColor),
                transparent: true,
                opacity: 0.42,
                depthWrite: false
            });

            for (const c of piece.cubes) {
                const mesh = new THREE.Mesh(this.cubeGeo, activeMat);
                mesh.position.set(
                    -(c.x - avgX) * this.cubeSize,
                    -(c.y - avgY) * this.cubeSize,
                    (c.z - avgZ) * this.cubeSize
                );
                mesh.renderOrder = 2;
                this.activePivot.add(mesh);
            }

            // Batched crisp outline wireframe in local piece frame
            const localOutlinePts = this.getOutlinePoints(piece.cubes, (vx, vy, vz) =>
                new THREE.Vector3(
                    -(vx - 0.5 - avgX) * this.cubeSize,
                    -(vy - 0.5 - avgY) * this.cubeSize,
                    (vz - 0.5 - avgZ) * this.cubeSize
                )
            );
            const lineGeo = new THREE.BufferGeometry().setFromPoints(localOutlinePts);
            const edgeColorHex = this.theme.active_wireframe || pieceColor;
            const lineMat = this._makeLineMaterial(edgeColorHex);
            lineMat.depthTest = true;
            const outline = new THREE.LineSegments(lineGeo, lineMat);
            outline.renderOrder = 3;
            this.activePivot.add(outline);
        }

        // Update target world centroid & quaternion whenever logical piece moved/rotated
        if (isNewPiece || this.cachedActiveVersion !== game.active_version) {
            this.cachedActiveVersion = game.active_version;

            // Target position = exact world centroid of active integer cubes
            let wx = 0, wy = 0, wz = 0;
            for (const c of activeCubes) {
                const p = this.gridToWorld(c.x, c.y, c.z, game.pit.w, game.pit.h);
                wx += p.x;
                wy += p.y;
                wz += p.z;
            }
            const invN = 1.0 / activeCubes.length;
            this.activeTargetPos.set(wx * invN, wy * invN, wz * invN);

            // Convert grid rotation R_grid to world rotation R_world = S * R_grid * S (S = diag(-1, -1, 1))
            const m = game.rot.m;
            this._tmpMat4.set(
                 m[0][0],  m[0][1], -m[0][2], 0,
                 m[1][0],  m[1][1], -m[1][2], 0,
                -m[2][0], -m[2][1],  m[2][2], 0,
                 0,        0,        0,       1
            );
            this.activeTargetQuat.setFromRotationMatrix(this._tmpMat4);

            if (!this.activeHasTransform) {
                this.activeCurrentPos.copy(this.activeTargetPos);
                this.activeCurrentQuat.copy(this.activeTargetQuat);
                this.activeHasTransform = true;
            }
        }

        // Exponentially damped interpolation (~65ms crisp feel)
        const alpha = 1.0 - Math.exp(-Math.max(0, dt) * 28.0);
        this.activeCurrentPos.lerp(this.activeTargetPos, alpha);
        this.activeCurrentQuat.slerp(this.activeTargetQuat, alpha);

        if (this.activeCurrentPos.distanceToSquared(this.activeTargetPos) < 1e-5) {
            this.activeCurrentPos.copy(this.activeTargetPos);
        }

        this.activePivot.position.copy(this.activeCurrentPos);
        this.activePivot.quaternion.copy(this.activeCurrentQuat);
    }

    /**
     * Render ghost projection only when ghost cubes or theme actually change.
     */
    renderGhostPiece(game) {
        const ghostCubes = game.get_ghost_cubes();
        if (!ghostCubes || ghostCubes.length === 0) {
            if (this.ghostGroup.children.length > 0) {
                this.clearGroup(this.ghostGroup, true);
                this.cachedGhostKey = '';
            }
            return;
        }

        const ghostKey = `${game.current_piece.id}_${this.theme.name}_${ghostCubes.map(c => c.key()).join('|')}`;
        if (this.cachedGhostKey === ghostKey) return;
        this.cachedGhostKey = ghostKey;

        this.clearGroup(this.ghostGroup, true);

        const pieceColor = this.getPieceColorHex(game.current_piece.color_index);
        const ghostMat = new THREE.MeshLambertMaterial({
            color: new THREE.Color(pieceColor),
            transparent: true,
            opacity: this.theme.ghost_alpha,
            depthWrite: false
        });

        for (const c of ghostCubes) {
            const pos = this.gridToWorld(c.x, c.y, c.z, game.pit.w, game.pit.h);
            const mesh = new THREE.Mesh(this.cubeGeo, ghostMat);
            mesh.position.copy(pos);
            mesh.renderOrder = 1;
            this.ghostGroup.add(mesh);
        }

        const outlinePts = this.getOutlinePoints(ghostCubes, (vx, vy, vz) =>
            this.vertexToWorld(vx, vy, vz, game.pit.w, game.pit.h)
        );
        const geo = new THREE.BufferGeometry().setFromPoints(outlinePts);
        const ghostLineMat = this._makeLineMaterial(this.theme.ghost_wireframe);
        const lines = new THREE.LineSegments(geo, ghostLineMat);
        lines.renderOrder = 1;
        this.ghostGroup.add(lines);
    }

    renderSparks(game) {
        if (!game.has_spark()) {
            this.sparkMesh.visible = false;
            return;
        }

        const p = this.gridToWorld(game.spark_pos.x, game.spark_pos.y, game.spark_pos.z, game.pit.w, game.pit.h);
        const prog = game.spark_progress();
        const radius = Math.max(0.05, 0.75 * prog);

        this.sparkMesh.visible = true;
        this.sparkMesh.position.copy(p);
        this.sparkMesh.scale.setScalar(radius);
        this.sparkMesh.rotation.y = prog * Math.PI;
        this.sparkMat.opacity = Math.max(0, 1.0 - prog);
    }

    render(game, dt = 0.016) {
        this.updateCamera(game.pit, dt);
        this.buildPitWireframe(game.pit);
        this.renderCubes(game);
        this.renderGhostPiece(game);
        this.renderActivePiece(game, dt);
        this.renderSparks(game);

        this.renderer.render(this.scene, this.camera);
    }
}
