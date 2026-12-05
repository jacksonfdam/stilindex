import { SampleArt } from './SampleArt';

const SAMPLE_URL = /^sample:([a-z-]+):(#[0-9a-f]{6})$/;

interface ProductImageProps {
  imageUrl: string;
  /** What the picture shows. Pass an empty string when the title is right next to it. */
  alt: string;
  /** True only for the one or two images that are the first thing on the page. */
  priority?: boolean;
  /** Pass `eager` for images visible without scrolling; everything else loads when it nears the viewport. */
  loading?: 'eager' | 'lazy';
  className?: string;
}

/**
 * A product picture on a light tile. Retailer photos are shot on white, so
 * the tile stays light even on the dark page. Sample products get a drawing;
 * real ones load straight from the store's own image host and are never
 * copied or proxied.
 */
export function ProductImage({ imageUrl, alt, priority = false, loading = 'lazy', className = '' }: ProductImageProps) {
  const sample = SAMPLE_URL.exec(imageUrl);
  return (
    <div className={`flex aspect-[4/5] items-center justify-center overflow-hidden rounded-md bg-tile ${className}`}>
      {sample ? (
        <SampleArt type={sample[1]!} color={sample[2]!} className="h-full w-full p-3" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- store images stay on the store's host, unoptimised
        <img
          src={imageUrl}
          alt={alt}
          width={400}
          height={500}
          loading={priority || loading === 'eager' ? undefined : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          referrerPolicy="no-referrer"
          className="block h-full w-full object-contain"
        />
      )}
    </div>
  );
}
