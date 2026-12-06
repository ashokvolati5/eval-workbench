import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { VariantSummary } from '../engine/recommend';
import { usd } from './format';
import { Mark, variantStyle } from './shapes';

interface Props {
  summaries: VariantSummary[];
  frontier: string[];
  recommendedId: string | null;
  floor: number;
  onFloor: (v: number) => void;
}

/** Rough text width at 12px, used only to keep point labels from overlapping. */
const textWidth = (s: string) => s.length * 6.6;

export function Pareto({ summaries, frontier, recommendedId, floor, onFloor }: Props) {
  const reduced = useReducedMotion();
  const wrapRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);
  const [width, setWidth] = useState(640);

  // Draw at the real pixel width so text stays readable on phones.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = Math.min(820, Math.max(280, width));
  const compact = W < 480;
  const H = compact ? 320 : 360;
  const M = { l: compact ? 38 : 58, r: compact ? 22 : 30, t: 40, b: 52 };

  const pts = summaries.map((s, i) => ({ s, i })).filter(({ s }) => Number.isFinite(s.quality) && Number.isFinite(s.costPer1k));
  const xMax = Math.max(...pts.map(({ s }) => s.costPer1k), 0.0001) * 1.2;
  const yMin = Math.max(1, Math.floor(Math.min(...pts.map(({ s }) => s.quality), floor) - 0.5));
  const yMax = 5;
  const pw = W - M.l - M.r;
  const ph = H - M.t - M.b;
  const X = (c: number) => M.l + (c / xMax) * pw;
  const Y = (q: number) => M.t + (1 - (q - yMin) / (yMax - yMin)) * ph;

  const toQuality = (clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return floor;
    const y = ((clientY - rect.top) / rect.height) * H;
    const q = yMax - ((y - M.t) / ph) * (yMax - yMin);
    return Math.round(Math.min(yMax, Math.max(1, q)) * 10) / 10;
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onFloor(Math.min(5, Math.round((floor + 0.1) * 10) / 10));
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onFloor(Math.max(1, Math.round((floor - 0.1) * 10) / 10));
    else return;
    e.preventDefault();
  };

  const line = pts
    .filter(({ s }) => frontier.includes(s.variantId))
    .sort((a, b) => a.s.costPer1k - b.s.costPer1k)
    .map(({ s }, k) => `${k === 0 ? 'M' : 'L'}${X(s.costPer1k)} ${Y(s.quality)}`)
    .join(' ');

  // Place each label above its point, or below if that would overlap one already placed.
  const placed: { x0: number; x1: number; y: number }[] = [];
  const labels = new Map<string, { x: number; y: number }>();
  for (const { s } of [...pts].sort((a, b) => a.s.costPer1k - b.s.costPer1k)) {
    const w = textWidth(s.label);
    const cx = Math.min(W - M.r - w / 2, Math.max(M.l + w / 2, X(s.costPer1k)));
    const py = Y(s.quality);
    const free = (y: number) => placed.every((p) => Math.abs(p.y - y) > 15 || p.x1 < cx - w / 2 || p.x0 > cx + w / 2);
    const y = [py - 17, py + 28, py - 36, py + 46].find(free) ?? py - 17;
    placed.push({ x0: cx - w / 2, x1: cx + w / 2, y });
    labels.set(s.variantId, { x: cx, y });
  }

  const yTicks = Array.from({ length: yMax - yMin + 1 }, (_, k) => yMin + k);
  const xTicks = (compact ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((f) => f * xMax);

  return (
    <figure ref={wrapRef} className="m-0">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label="Quality versus cost per 1,000 requests. Higher and further left is better."
        className="block max-w-full select-none"
        onPointerMove={(e: PointerEvent) => dragging && onFloor(toQuality(e.clientY))}
        onPointerUp={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={W - M.r} y1={Y(t)} y2={Y(t)} stroke="var(--line)" />
            <text x={M.l - 10} y={Y(t) + 4} textAnchor="end" className="num" fontSize="11.5" fill="var(--muted)">{t}</text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={X(t)} y={H - M.b + 20} textAnchor={t === 0 ? 'start' : 'middle'} className="num" fontSize="11.5" fill="var(--muted)">{usd(t)}</text>
        ))}
        <text x={M.l + pw / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--muted)">Cost per 1,000 requests</text>
        {!compact && (
          <text transform={`translate(14 ${M.t + ph / 2}) rotate(-90)`} textAnchor="middle" fontSize="12" fill="var(--muted)">Quality (1 to 5)</text>
        )}

        {/* Quality floor: drag the handle or use arrow keys. */}
        <rect x={M.l} y={M.t} width={pw} height={Math.max(0, Y(floor) - M.t)} fill="var(--good)" fillOpacity="0.06" />
        <line x1={M.l} x2={W - M.r} y1={Y(floor)} y2={Y(floor)} stroke="var(--good)" strokeWidth="1.25" strokeDasharray="5 4" />
        <text x={W - M.r - 16} y={Y(floor) + 17} textAnchor="end" fontSize="11.5" fill="var(--good)">Floor {floor.toFixed(1)}</text>
        <circle
          cx={W - M.r}
          cy={Y(floor)}
          r="10"
          fill="var(--surface)"
          stroke="var(--good)"
          strokeWidth="2"
          className="cursor-ns-resize touch-none"
          role="slider"
          tabIndex={0}
          aria-label="Quality floor"
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={floor}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
            setDragging(true);
          }}
        />

        {line && (
          <motion.path
            d={line}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, ease: 'easeOut', delay: 0.3 }}
          />
        )}

        {pts.map(({ s, i }) => {
          const st = variantStyle(i);
          const x = X(s.costPer1k);
          const y = Y(s.quality);
          const rec = s.variantId === recommendedId;
          const lab = labels.get(s.variantId) ?? { x, y: y - 17 };
          return (
            <motion.g
              key={s.variantId}
              initial={reduced ? false : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.1 + i * 0.08 }}
              style={{ transformOrigin: `${x}px ${y}px`, transformBox: 'view-box' }}
            >
              {rec && <circle cx={x} cy={y} r="15" fill="none" stroke="var(--accent)" strokeWidth="2" />}
              <g transform={`translate(${x - 9} ${y - 9})`}>
                <Mark shape={st.shape} color={st.color} size={18} />
              </g>
              <text x={lab.x} y={lab.y} textAnchor="middle" fontSize="12" fontWeight={rec ? 600 : 400} fill="var(--text)" stroke="var(--surface)" strokeWidth="4" paintOrder="stroke">
                {s.label}
              </text>
              <title>{`${s.label}: quality ${s.quality.toFixed(2)}, ${usd(s.costPer1k)} per 1,000 requests`}</title>
            </motion.g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-xs text-[var(--muted)]">
        The line connects variants no other option beats on both quality and cost. Drag the dashed floor to see the recommendation change.
      </figcaption>
    </figure>
  );
}
