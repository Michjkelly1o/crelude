'use client';

import { useEffect, useRef } from 'react';
import { useTheme } from 'next-themes';

/**
 * Decorative workflow miniature for the auth marketing panel.
 *
 * Style: full ASCII-dither aesthetic.
 *   • Background: noise-modulated dither characters across the whole slot.
 *   • Cards: dotted character borders (no solid strokes), inner container
 *     hugs the title + subtitle height.
 *   • Diamond: dotted character outline along its 4 edges.
 *   • Edges: ASCII-character trail with a bright traveling pulse and faded tail.
 *   • Badges and node titles stay as crisp text so the labels remain readable.
 *
 * Canvas is fully transparent so the parent container's stone color shows
 * through. All decoration is rendered with low-alpha white characters that
 * read well against any dark surface.
 */

const DITHER_CHARS = '   ..::--==++**';
/** Dense pool for the outer ASCII frame — alphanumeric "garbage" that reads as data. */
const BORDER_CHARS = '023456789ABCDEFGHJKMNPQRSTUVWXYZ@#%&*+=$';

export function AsciiWorkflow() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    /**
     * Mutable hover state read inside the per-frame render loop.
     * A `useState` would re-trigger the entire `useEffect` (tearing down +
     * recreating the canvas observer + RAF loop) every time hover flips —
     * unacceptable for a 60 Hz animation. Refs sidestep React's reactivity
     * and let the render loop poll the latest value each frame.
     */
    const hoverRef = useRef(false);
    /**
     * Cursor position in canvas-local pixel coords. `particleOffset` reads
     * this to compute a repulsion force per character — particles near the
     * cursor get pushed away, particles far from it stay anchored. Updates
     * on every `mousemove` (cheap — just two number writes).
     */
    const mouseRef = useRef({ x: 0, y: 0 });
    const { resolvedTheme } = useTheme();

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const parent = canvas.parentElement;
        if (!parent) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let raf = 0;
        let time = 0;

        // ── Particle-scatter hover state (closure-shared) ────────────────────
        // `scatterT` ramps 0 → 1 while hovering, 1 → 0 on leave. Updated each
        // frame in `render()`. `currentScatterMag` is the per-frame magnitude
        // ceiling (clamped to viewport). The draw helpers below read it via
        // closure so they don't need to thread it through their signatures.
        let scatterT = 0;
        let currentScatterMag = 0;
        const SCATTER_LERP = 0.08; // higher = snappier; 0.08 ≈ ~250ms ease

        /**
         * Deterministic per-character particle displacement, in THREE layers:
         *
         * 1. **Static scatter** — each char drifts in a randomized direction
         *    seeded by its own x/y so the direction is STABLE across
         *    frames (without a stable seed, chars would jitter every
         *    frame). Magnitude scales with `currentScatterMag` AND a
         *    per-char seed so the scatter looks organic — every char
         *    travels a different distance.
         *
         * 2. **Continuous wobble** — sine-wave drift over `time` with
         *    per-char phase, so particles continuously float around
         *    their scattered position. Different x/y frequencies make
         *    each particle trace a slow Lissajous loop (figure-8) —
         *    reads as ORGANIC motion, not mechanical pulsing.
         *
         * 3. **Soft attraction to cursor** — particles within
         *    `ATTRACT_RADIUS` of the mouse get pulled toward it on a
         *    linear-falloff curve. The pull is small (~18px max) so it
         *    NUDGES the field toward the cursor without overwhelming
         *    the scatter+wobble. The result: particles seem to "follow"
         *    the cursor while still maintaining their personality.
         */
        const ATTRACT_RADIUS = 220;   // px — particles outside aren't pulled
        const ATTRACT_STRENGTH = 18;  // px — max pull right at the cursor
        const particleOffset = (x: number, y: number): { dx: number; dy: number } => {
            if (currentScatterMag < 0.01) return { dx: 0, dy: 0 };

            // Layer 1 — static scatter (random radial per char)
            const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
            const dirSeed = seed - Math.floor(seed); // 0..1
            const angle = dirSeed * Math.PI * 2;
            const magSeed = Math.sin(x * 3.7 - y * 5.1) * 0.5 + 0.5; // 0..1
            const mag = (magSeed + 0.5) * currentScatterMag; // 0.5x..1.5x
            let dx = Math.cos(angle) * mag;
            let dy = Math.sin(angle) * mag;

            // Layer 2 — wobble (sine drift over time, per-char phase)
            const wobbleAmp = currentScatterMag * 0.18; // ~6px at full scatter
            dx += Math.sin(time * 0.030 + seed * 0.5) * wobbleAmp;
            dy += Math.cos(time * 0.025 + seed * 0.7) * wobbleAmp;

            // Layer 3 — soft attraction toward the cursor (the "follow" feel)
            const mx = mouseRef.current.x;
            const my = mouseRef.current.y;
            const toMouseX = mx - x;
            const toMouseY = my - y;
            const distSq = toMouseX * toMouseX + toMouseY * toMouseY;
            const r2 = ATTRACT_RADIUS * ATTRACT_RADIUS;
            if (distSq < r2) {
                const dist = Math.sqrt(distSq) || 0.0001;
                // Linear falloff: max pull right at cursor, zero at radius edge.
                const falloff = 1 - dist / ATTRACT_RADIUS;
                // Scale by hover ramp so attraction fades smoothly with
                // the rest of the effect on mouse leave.
                const pull = ATTRACT_STRENGTH * falloff * (currentScatterMag / 40);
                dx += (toMouseX / dist) * pull;
                dy += (toMouseY / dist) * pull;
            }

            return { dx, dy };
        };

        // Light mode inverts the ASCII palette so dark glyphs read on the
        // stone-25 panel background. Dark mode keeps the original values.
        const isLight = resolvedTheme === 'light';

        // ── Palette — dark mode untouched; light mode flips white → stone-900 ─
        const COLOR = isLight
            ? {
                cardBg: 'rgba(251, 251, 249, 1)', // light card surface (~stone-25)
                borderDot: 'rgba(28,25,23,1)', // dark dots on light bg
                ditherRGB: '28,25,23', // stone-900 dither
                ditherAlphaMin: 0.4,
                ditherAlphaMax: 0.05,
                title: 'rgba(28,25,23,1)',
                subtitle: 'rgba(28,25,23,0.55)',
                edgeRest: 'rgba(28,25,23,0.8)',
                edgePulse: 'rgba(28,25,23,0.9)',
                handleRing: 'rgba(28,25,23,1)',
                handleDot: 'rgba(251,251,249,1)',
                // Badges are saturated colors — they read on both surfaces, keep as-is.
                inputBadgeBg: 'rgba(74,222,128,0.10)',
                inputBadgeBorder: 'rgba(74,222,128,0.30)',
                inputBadgeText: 'rgba(22,101,52,0.95)',
                processBadgeBg: 'rgba(251,191,36,0.10)',
                processBadgeBorder: 'rgba(251,191,36,0.30)',
                processBadgeText: 'rgba(133,77,14,0.95)',
                decisionBadgeBg: 'rgba(244,114,182,0.10)',
                decisionBadgeBorder: 'rgba(244,114,182,0.30)',
                decisionBadgeText: 'rgba(157,23,77,0.95)',
                outputBadgeBg: 'rgba(96,165,250,0.10)',
                outputBadgeBorder: 'rgba(96,165,250,0.30)',
                outputBadgeText: 'rgba(30,64,175,0.95)',
            }
            : {
                cardBg: 'rgba(12, 10, 9, 1)',
                borderDot: 'rgba(245,245,244,0.6)',
                /** Background dither — RGB only; alpha is added per-cell from the noise field. */
                ditherRGB: '245,245,244',
                /** Min / max alpha for dither cells. */
                ditherAlphaMin: 0.2,
                ditherAlphaMax: 0.05,
                title: 'rgba(255, 255, 255, 1)',
                subtitle: 'rgba(245,245,244,0.55)',
                edgeRest: 'rgba(245,245,244,0.4)',
                edgePulse: 'rgba(245,245,244,0.9)',
                handleRing: 'rgba(255,255,255,1)',
                handleDot: 'rgba(28,25,23,1)',
                // Per-type badge palette
                inputBadgeBg: 'rgba(74,222,128,0.10)',
                inputBadgeBorder: 'rgba(74,222,128,0.30)',
                inputBadgeText: 'rgba(134,239,172,0.95)',
                processBadgeBg: 'rgba(251,191,36,0.10)',
                processBadgeBorder: 'rgba(251,191,36,0.30)',
                processBadgeText: 'rgba(253,224,71,0.95)',
                decisionBadgeBg: 'rgba(244,114,182,0.10)',
                decisionBadgeBorder: 'rgba(244,114,182,0.30)',
                decisionBadgeText: 'rgba(249,168,212,0.95)',
                outputBadgeBg: 'rgba(96,165,250,0.10)',
                outputBadgeBorder: 'rgba(96,165,250,0.30)',
                outputBadgeText: 'rgba(147,197,253,0.95)',
            };

        type Vec = { x: number; y: number };
        type BadgeStyle = { bg: string; border: string; text: string };

        // ── Canvas sizing (DPR-aware; never fillRect the whole thing) ────────
        const resize = () => {
            const dpr = window.devicePixelRatio || 1;
            const rect = parent.getBoundingClientRect();
            canvas.width = Math.max(1, Math.floor(rect.width * dpr));
            canvas.height = Math.max(1, Math.floor(rect.height * dpr));
            canvas.style.width = `${rect.width}px`;
            canvas.style.height = `${rect.height}px`;
            // setTransform (not scale) so successive resizes don't compound.
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        const observer = new ResizeObserver(resize);
        observer.observe(parent);
        resize();

        // ── Drawing primitives ───────────────────────────────────────────────
        const roundRectPath = (x: number, y: number, w: number, h: number, r: number) => {
            const radius = Math.min(r, Math.min(w, h) / 2);
            ctx.beginPath();
            ctx.moveTo(x + radius, y);
            ctx.arcTo(x + w, y, x + w, y + h, radius);
            ctx.arcTo(x + w, y + h, x, y + h, radius);
            ctx.arcTo(x, y + h, x, y, radius);
            ctx.arcTo(x, y, x + w, y, radius);
            ctx.closePath();
        };

        /**
         * Draw a single ASCII decoration character with optional particle
         * scatter displacement (active only while the user is hovering).
         * The `(x, y)` are the BASE positions — the actual draw position
         * is offset by `particleOffset(x, y)`, which is zero when not
         * hovering (so this is a no-op cost during the resting state).
         *
         * Used for every char that should "fly apart" during hover: card
         * borders, diamond outline, edge pulse trail, dither background.
         * NOT used for text labels (titles, badge text, subtitles) — those
         * stay anchored so the cards remain readable mid-scatter.
         */
        const drawScatterChar = (char: string, x: number, y: number) => {
            const o = particleOffset(x, y);
            ctx.fillText(char, x + o.dx, y + o.dy);
        };

        /** Dotted-character rectangle border — replaces solid stroke. */
        const drawAsciiRectBorder = (x: number, y: number, w: number, h: number) => {
            ctx.save();
            ctx.font = '8px ui-monospace, "Geist Mono", monospace';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            ctx.fillStyle = COLOR.borderDot;
            const step = 5;
            // Top + bottom edges
            for (let cx = x + step; cx < x + w; cx += step) {
                drawScatterChar('•', cx, y);
                drawScatterChar('•', cx, y + h);
            }
            // Left + right edges
            for (let cy = y + step; cy < y + h; cy += step) {
                drawScatterChar('•', x, cy);
                drawScatterChar('•', x + w, cy);
            }
            // Corners
            drawScatterChar('•', x, y);
            drawScatterChar('•', x + w, y);
            drawScatterChar('•', x + w, y + h);
            drawScatterChar('•', x, y + h);
            ctx.restore();
        };

        /** Dotted character outline along the 4 sides of a diamond. */
        const drawAsciiDiamondBorder = (cx: number, cy: number, size: number) => {
            ctx.save();
            ctx.font = '8px ui-monospace, "Geist Mono", monospace';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            ctx.fillStyle = COLOR.borderDot;
            const corners: Vec[] = [
                { x: cx, y: cy - size },
                { x: cx + size, y: cy },
                { x: cx, y: cy + size },
                { x: cx - size, y: cy },
            ];
            const samples = Math.max(8, Math.floor(size / 5));
            for (let i = 0; i < 4; i++) {
                const a = corners[i];
                const b = corners[(i + 1) % 4];
                for (let j = 1; j < samples; j++) {
                    const t = j / samples;
                    drawScatterChar('•', a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
                }
            }
            corners.forEach((p) => drawScatterChar('•', p.x, p.y));
            ctx.restore();
        };

        const drawBadge = (
            x: number,
            y: number,
            label: string,
            style: BadgeStyle
        ) => {
            ctx.font = '600 10px ui-monospace, "Geist Mono", monospace';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'left';
            const tw = ctx.measureText(label).width;
            const padX = 8;
            const w = tw + padX * 2;
            const h = 16;
            roundRectPath(x, y, w, h, 8);
            ctx.fillStyle = style.bg;
            ctx.fill();
            ctx.strokeStyle = style.border;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = style.text;
            ctx.fillText(label, x + padX, y + h / 2 + 0.5);
            return { w, h };
        };

        /** Card with content-hugging inner container + ASCII-dot borders. */
        const drawCard = (
            cx: number,
            cy: number,
            w: number,
            type: string,
            badge: BadgeStyle,
            title: string,
            subtitle: string
        ): number => {
            const padX = 12;
            const innerPadY = 12;
            const titleH = 14;
            const lineGap = 6;
            const subH = 12;
            const innerH = innerPadY + titleH + lineGap + subH + innerPadY;
            const badgeRowH = 16 + 8 + 12; // badge(16) + spacing above and below
            const outerH = badgeRowH + innerH + 8;
            const x = cx - w / 2;
            const y = cy - outerH / 2;

            // Outer fill keeps the dither from bleeding under text
            roundRectPath(x, y, w, outerH, 14);
            ctx.fillStyle = COLOR.cardBg;
            ctx.fill();
            drawAsciiRectBorder(x, y, w, outerH);

            // Badge near top-left
            drawBadge(x + 10, y + 10, type, badge);

            // Inner container — hugs title + subtitle
            const ix = x + 6;
            const iy = y + badgeRowH;
            const iw = w - 12;
            roundRectPath(ix, iy, iw, innerH, 10);
            ctx.fillStyle = COLOR.cardBg;
            ctx.fill();
            drawAsciiRectBorder(ix, iy, iw, innerH);

            // Title + subtitle
            ctx.font = '600 12px system-ui, "Geist", sans-serif';
            ctx.fillStyle = COLOR.title;
            ctx.textBaseline = 'top';
            ctx.textAlign = 'left';
            ctx.fillText(title, ix + padX, iy + innerPadY);
            ctx.font = '500 10px system-ui, "Geist", sans-serif';
            ctx.fillStyle = COLOR.subtitle;
            ctx.fillText(subtitle, ix + padX, iy + innerPadY + titleH + lineGap);

            return outerH;
        };

        const drawDiamond = (
            cx: number,
            cy: number,
            size: number,
            badge: BadgeStyle,
            title: string
        ) => {
            // Solid fill so background dither doesn't show through the diamond
            ctx.beginPath();
            ctx.moveTo(cx, cy - size);
            ctx.lineTo(cx + size, cy);
            ctx.lineTo(cx, cy + size);
            ctx.lineTo(cx - size, cy);
            ctx.closePath();
            ctx.fillStyle = COLOR.cardBg;
            ctx.fill();
            drawAsciiDiamondBorder(cx, cy, size);

            // Centered badge above title
            ctx.font = '600 10px ui-monospace, "Geist Mono", monospace';
            const bw = ctx.measureText('Decision').width + 16;
            drawBadge(cx - bw / 2, cy - 20, 'Decision', badge);

            ctx.font = '600 12px system-ui, "Geist", sans-serif';
            ctx.fillStyle = COLOR.title;
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            ctx.fillText(title, cx, cy + 8);
        };

        /** ASCII pulse-trail edge along an orthogonal polyline. */
        const drawAsciiEdge = (pts: Vec[], pulseSeed: number) => {
            if (pts.length < 2) return;
            ctx.save();
            ctx.font = '7px ui-monospace, "Geist Mono", monospace';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';

            const step = 5;
            // Total step count across the whole polyline (drives the pulse phase)
            let total = 0;
            for (let i = 1; i < pts.length; i++) {
                total += Math.floor(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) / step);
            }
            const cycle = total + 24;
            // Chill pacing: ~0.28 step/frame ≈ one pulse traversal every ~3-4s on a 60Hz frame budget.
            const pulsePos = ((time * 0.28 + pulseSeed) % cycle) - 12;

            let globalIdx = 0;
            for (let n = 0; n < pts.length - 1; n++) {
                const a = pts[n];
                const b = pts[n + 1];
                const segLen = Math.hypot(b.x - a.x, b.y - a.y);
                const segSteps = Math.floor(segLen / step);
                for (let i = 1; i < segSteps; i++) {
                    const t = i / segSteps;
                    const px = a.x + (b.x - a.x) * t;
                    const py = a.y + (b.y - a.y) * t;
                    const dist = Math.abs(globalIdx + i - pulsePos);
                    if (dist < 0.6) {
                        ctx.fillStyle = COLOR.edgePulse;
                        drawScatterChar('█', px, py);
                    } else if (dist < 3) {
                        const fade = 0.95 - dist * 0.25;
                        ctx.fillStyle = `rgba(245,245,244,${Math.max(fade, 0.3)})`;
                        drawScatterChar('▓', px, py);
                    } else {
                        ctx.fillStyle = COLOR.edgeRest;
                        drawScatterChar('•', px, py);
                    }
                }
                globalIdx += segSteps;
            }
            ctx.restore();
        };

        const drawHandle = (x: number, y: number) => {
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fillStyle = COLOR.handleRing;
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x, y, 1.5, 0, Math.PI * 2);
            ctx.fillStyle = COLOR.handleDot;
            ctx.fill();
        };

        /** Noise-modulated ASCII dither — sparse texture across the whole slot. */
        const drawDitherBackground = (w: number, h: number) => {
            ctx.save();
            ctx.font = '12px ui-monospace, "Geist Mono", monospace';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'center';
            const step = 8;
            const last = DITHER_CHARS.length - 1;
            for (let x = 0; x < w; x += step) {
                for (let y = 0; y < h; y += step) {
                    const n =
                        Math.sin(x * 0.012 + time * 0.018) *
                        Math.cos(y * 0.012 - time * 0.014);
                    const v = (n + 1) / 2;
                    const idx = Math.floor(v * last);
                    const ch = DITHER_CHARS[idx];
                    if (ch === ' ') continue;
                    const alpha =
                        COLOR.ditherAlphaMin + v * (COLOR.ditherAlphaMax - COLOR.ditherAlphaMin);
                    ctx.fillStyle = `rgba(${COLOR.ditherRGB},${alpha})`;
                    drawScatterChar(ch, x, y);
                }
            }
            ctx.restore();
        };

        // ── Per-frame render ─────────────────────────────────────────────────
        const render = () => {
            time += 1;
            const w = parent.clientWidth;
            const h = parent.clientHeight;
            ctx.clearRect(0, 0, w, h);

            // Ease the hover target each frame. `scatterT` lives at the
            // useEffect scope (top of the file) so the draw helpers can
            // read `currentScatterMag` via closure without thread args.
            const target = hoverRef.current ? 1 : 0;
            scatterT += (target - scatterT) * SCATTER_LERP;
            // Smoothstep curve flattens the start + end so the motion
            // breathes (instead of feeling robotic linear).
            const eased = scatterT * scatterT * (3 - 2 * scatterT);
            // Magnitude clamped to ~6% of viewport so particles stay in
            // bounds. Helpers read this via `currentScatterMag` closure.
            currentScatterMag = Math.min(40, w * 0.06) * eased;

            // Background dither — drawn first so cards + edges sit on top.
            drawDitherBackground(w, h);

            const cardW = Math.max(160, Math.min(w * 0.38, 220));
            const diamondSize = Math.max(56, Math.min(w * 0.13, 76));

            const colLeft = w * 0.30;
            const colRight = w * 0.70;
            const row1 = h * 0.18;
            const row2 = h * 0.42;
            const row3 = h * 0.66;
            const row4 = h * 0.88;

            const inputPos: Vec = { x: colLeft, y: row1 };
            const processPos: Vec = { x: colRight, y: row2 };
            const decisionPos: Vec = { x: colLeft, y: row3 };
            const outputPos: Vec = { x: colRight, y: row4 };

            // Cards now hug their content; pre-compute their height for edge anchoring.
            const hugCardH = 16 + 8 + 8 + (12 + 14 + 6 + 12 + 12) + 8; // mirrors drawCard math

            const inputRight: Vec = { x: inputPos.x + cardW / 2, y: inputPos.y };
            const inputLeft: Vec = { x: inputPos.x - cardW / 2, y: inputPos.y };
            const processLeft: Vec = { x: processPos.x - cardW / 2, y: processPos.y };
            const processBottom: Vec = { x: processPos.x, y: processPos.y + hugCardH / 2 };
            const decisionTop: Vec = { x: decisionPos.x, y: decisionPos.y - diamondSize };
            const decisionLeft: Vec = { x: decisionPos.x - diamondSize, y: decisionPos.y };
            const decisionBottom: Vec = { x: decisionPos.x, y: decisionPos.y + diamondSize };
            const outputLeft: Vec = { x: outputPos.x - cardW / 2, y: outputPos.y };

            // ── Edges (ASCII pulse trail) — drawn before nodes so cards cover endpoints ──
            // Input → Process
            drawAsciiEdge(
                [
                    inputRight,
                    { x: (inputRight.x + processLeft.x) / 2, y: inputRight.y },
                    { x: (inputRight.x + processLeft.x) / 2, y: processLeft.y },
                    processLeft,
                ],
                0
            );
            // Process → Decision
            drawAsciiEdge(
                [
                    processBottom,
                    { x: processBottom.x, y: (processBottom.y + decisionTop.y) / 2 },
                    { x: decisionTop.x, y: (processBottom.y + decisionTop.y) / 2 },
                    decisionTop,
                ],
                30
            );
            // Decision (success) → Output
            drawAsciiEdge(
                [
                    decisionBottom,
                    { x: decisionBottom.x, y: outputLeft.y },
                    outputLeft,
                ],
                60
            );
            // Decision (fail) → loops back to Input via the left margin.
            // Path: out the diamond's LEFT side → further left → up → into Input's LEFT side.
            {
                const loopX = Math.max(12, decisionLeft.x - Math.min(40, decisionLeft.x - 12));
                drawAsciiEdge(
                    [
                        decisionLeft,
                        { x: loopX, y: decisionLeft.y },
                        { x: loopX, y: inputLeft.y },
                        inputLeft,
                    ],
                    90
                );
            }

            // Handles
            drawHandle(inputRight.x, inputRight.y);
            drawHandle(inputLeft.x, inputLeft.y);
            drawHandle(processLeft.x, processLeft.y);
            drawHandle(processBottom.x, processBottom.y);
            drawHandle(decisionTop.x, decisionTop.y);
            drawHandle(decisionBottom.x, decisionBottom.y);
            drawHandle(decisionLeft.x, decisionLeft.y);
            drawHandle(outputLeft.x, outputLeft.y);

            // Cards (hug content)
            drawCard(
                inputPos.x,
                inputPos.y,
                cardW,
                'Input',
                { bg: COLOR.inputBadgeBg, border: COLOR.inputBadgeBorder, text: COLOR.inputBadgeText },
                'Client books a slot',
                'Select preferred time'
            );
            drawCard(
                processPos.x,
                processPos.y,
                cardW,
                'Process',
                { bg: COLOR.processBadgeBg, border: COLOR.processBadgeBorder, text: COLOR.processBadgeText },
                'Charge payment',
                'Confirm + persist booking'
            );
            drawDiamond(
                decisionPos.x,
                decisionPos.y,
                diamondSize,
                { bg: COLOR.decisionBadgeBg, border: COLOR.decisionBadgeBorder, text: COLOR.decisionBadgeText },
                'Paid?'
            );
            drawCard(
                outputPos.x,
                outputPos.y,
                cardW,
                'Output',
                { bg: COLOR.outputBadgeBg, border: COLOR.outputBadgeBorder, text: COLOR.outputBadgeText },
                'Send confirmation',
                'Booking complete'
            );

            raf = requestAnimationFrame(render);
        };
        raf = requestAnimationFrame(render);

        return () => {
            observer.disconnect();
            cancelAnimationFrame(raf);
        };
    }, [resolvedTheme]);

    return (
        <canvas
            ref={canvasRef}
            // `pointer-events-auto` (default) so the canvas can receive the
            // hover handlers below. Safe here because nothing else lives in
            // the marketing panel slot — the canvas is the only child of
            // `auth-marketing-bottom`. The cursor stays as the system default;
            // the particle reaction IS the feedback, no cursor: pointer (that
            // would promise a click action that doesn't exist).
            onMouseEnter={() => {
                hoverRef.current = true;
            }}
            onMouseLeave={() => {
                hoverRef.current = false;
            }}
            onMouseMove={(e) => {
                // Convert client coords → canvas-local px. The canvas is
                // sized in CSS px (the DPR scaling is applied to the
                // drawing context via setTransform, not the DOM rect),
                // so e.clientX - rect.left maps 1:1 to the coord space
                // `particleOffset` expects.
                const rect = e.currentTarget.getBoundingClientRect();
                mouseRef.current.x = e.clientX - rect.left;
                mouseRef.current.y = e.clientY - rect.top;
            }}
            className="absolute inset-0 z-0"
            style={{ display: 'block' }}
            aria-hidden="true"
        />
    );
}
