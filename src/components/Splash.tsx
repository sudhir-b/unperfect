import { BRAND } from "@/lib/scenarios";

// The first screen of the feed, logo only; the hosts below it connect while it shows.
// The brand's first character is its mark, drawn in the accent colour.
export function Splash() {
  return (
    <section className="card splash">
      <div className="splash-logo">
        <span className="splash-mark">{BRAND.slice(0, 1)}</span>
        {BRAND.slice(1)}
      </div>
    </section>
  );
}
