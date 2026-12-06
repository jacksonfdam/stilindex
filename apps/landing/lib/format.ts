/** A whole-krona price as Swedish stores print it: "1 299 kr", with no-break spaces so it never wraps. */
export function formatSek(amount: number): string {
  return `${String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} kr`;
}
