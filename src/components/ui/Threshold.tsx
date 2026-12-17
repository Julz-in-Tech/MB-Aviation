/** Piano keys: thick bars across the runway threshold, equal bars and gaps. */
const BARS = 12;

/*
 * Runway threshold markings, seen from above (Contact, the 404 page). Static.
 * Taxiway: runway markings are one of its three roles. The bars are centred on
 * the content, so the middle gap lines up with a centreline below, as on a real
 * runway. Place it in a 12-column Container.
 */
export function Threshold({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" data-threshold className={`col-span-12 flex h-14 justify-center gap-x-[2.2%] ${className}`}>
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className="h-full w-[2.2%] bg-taxiway" />
      ))}
    </div>
  );
}
