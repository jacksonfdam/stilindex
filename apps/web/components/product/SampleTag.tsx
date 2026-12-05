/** Marks a product as bundled sample data, so it is never mistaken for a real offer. */
export function SampleTag({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block rounded-sm border border-warning/60 px-1 text-[0.625rem] font-semibold tracking-wider text-warning ${className}`}
      title="Sample data, not a real offer"
    >
      SAMPLE
    </span>
  );
}
