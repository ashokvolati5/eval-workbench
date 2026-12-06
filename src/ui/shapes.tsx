export type Shape = 'circle' | 'square' | 'diamond' | 'triangle';

export const VARIANT_STYLES: { color: string; shape: Shape }[] = [
  { color: 'var(--v1)', shape: 'circle' },
  { color: 'var(--v2)', shape: 'square' },
  { color: 'var(--v3)', shape: 'diamond' },
  { color: 'var(--v4)', shape: 'triangle' },
];

export const variantStyle = (index: number) => VARIANT_STYLES[index % VARIANT_STYLES.length];

/** Color is never the only signal: each variant also has its own shape. */
export function Mark({ shape, color, size = 14 }: { shape: Shape; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" className="shrink-0" aria-hidden>
      {shape === 'circle' && <circle cx="7" cy="7" r="5.5" fill={color} />}
      {shape === 'square' && <rect x="1.5" y="1.5" width="11" height="11" rx="2" fill={color} />}
      {shape === 'diamond' && <path d="M7 0.8 13.2 7 7 13.2 0.8 7z" fill={color} />}
      {shape === 'triangle' && <path d="M7 1.2 13 12.5H1z" fill={color} />}
    </svg>
  );
}
