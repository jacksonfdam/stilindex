import type { ReactNode } from 'react';

/**
 * Placeholder garment drawings for the bundled sample catalog. These are
 * drawn for this project; sample products never use a retailer's photo.
 */

const DETAIL = 'rgba(255, 255, 255, 0.28)';

const line = (d: string): ReactNode => <path d={d} fill="none" stroke={DETAIL} strokeWidth={2} strokeLinecap="round" />;

const ART: Record<string, { shape: string; details?: ReactNode }> = {
  tee: { shape: 'M38 22 52 16Q60 26 68 16L82 22 104 40 92 56 82 48V128H38V48L28 56 16 40Z' },
  shirt: {
    shape: 'M40 20 52 14 60 24 68 14 80 20 106 100 92 106 82 60V132H38V60L28 106 14 100Z',
    details: line('M60 24V132'),
  },
  hoodie: {
    shape: 'M42 30Q40 8 60 8Q80 8 78 30L94 40 110 108 94 114 82 66V132H38V66L26 114 10 108 26 40Z',
    details: line('M44 30Q60 44 76 30M46 98H74L78 116H42Z'),
  },
  knit: {
    shape: 'M40 26Q60 40 80 26L96 36 110 108 94 114 82 66V132H38V66L26 114 10 108 24 36Z',
    details: line('M38 122H82M44 60V118M52 60V118M60 60V118M68 60V118M76 60V118'),
  },
  jacket: {
    shape: 'M42 18 60 28 78 18 96 30 110 104 94 110 84 62V130H36V62L26 110 10 104 24 30Z',
    details: line('M60 28V130M42 18 52 40M78 18 68 40'),
  },
  coat: {
    shape: 'M42 14 60 26 78 14 96 26 108 96 94 102 86 58 90 142H30L34 58 26 102 12 96 24 26Z',
    details: line('M60 26V142M42 14 54 46M78 14 66 46'),
  },
  jeans: { shape: 'M36 12H84L96 140H66L60 52 54 140H24Z', details: line('M36 22H84M60 22V52') },
  cargo: {
    shape: 'M36 12H84L96 140H66L60 52 54 140H24Z',
    details: line('M36 22H84M30 70H46V92H28ZM74 70H90L92 92H74Z'),
  },
  trousers: { shape: 'M38 12H82L88 140H66L60 48 54 140H32Z', details: line('M38 22H82M49 30 44 136M71 30 76 136') },
  boots: {
    shape: 'M40 20H70V84Q98 90 104 110V134H34V112Q40 70 40 20Z',
    details: line('M34 124H104M48 36H62M48 48H62M48 60H62'),
  },
  sneakers: {
    shape: 'M18 96Q30 70 52 66L66 84Q92 86 106 100V122H16V96Z',
    details: line('M16 112H106M54 76 62 70M60 84 68 78'),
  },
  bag: {
    shape: 'M30 62H90Q96 62 96 68V124Q96 130 90 130H30Q24 130 24 124V68Q24 62 30 62Z',
    details: line('M40 62Q60 12 80 62M24 84H96'),
  },
  beanie: { shape: 'M26 96Q26 34 60 34Q94 34 94 96V118H26Z', details: line('M26 96H94M40 100V114M54 100V114M68 100V114M82 100V114') },
  belt: { shape: 'M10 66H110V86H10Z', details: line('M22 60H42V92H22ZM84 76H86M94 76H96') },
};

const FALLBACK = ART.tee!;

export function SampleArt({ type, color, className }: { type: string; color: string; className?: string }) {
  const art = ART[type] ?? FALLBACK;
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden="true" focusable="false">
      <path d={art.shape} fill={color} />
      {art.details}
    </svg>
  );
}
