import type { CSSProperties } from "react";
import { RULE, STRIP_CARD, STRIP_HOLDER } from "./FlightStrip";
import { perspex } from "./glass";

type Step = { name: string; description: string };

type SequenceStripProps = {
  steps: Step[];
  /** id of the heading that names the sequence. */
  labelledBy?: string;
  className?: string;
};

/*
 * A sequence on one long flight progress strip: the FlightStrip anatomy (cloud-deck
 * card, navy edge band, tarmac holder lip), one ruled box per step. An <ol>: the
 * printed number is the step's position, so it's hidden from screen readers,
 * which announce the position themselves.
 *
 *   ≥1024  [1 name desc][2 …][3 …][4 …][5 …]      one row, ruled between boxes
 *   768+   1  name      description                one row per step
 *   <768   1  name                                 one row per step
 *              description
 */
export function SequenceStrip({ steps, labelledBy, className = "" }: SequenceStripProps) {
  const filled = steps.filter((s) => s.name.trim() !== "");
  if (filled.length === 0) return null;
  return (
    <div data-component="sequence-strip" className={`${STRIP_HOLDER} ${className}`}>
      <ol
        aria-labelledby={labelledBy}
        className={`${STRIP_CARD} ${perspex} grid grid-cols-1 lg:grid-cols-(--steps)`}
        style={{ "--steps": `repeat(${filled.length}, minmax(0, 1fr))` } as CSSProperties}
      >
        {filled.map((s, i) => (
          <li
            key={s.name}
            className={`grid grid-cols-[1.25rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 p-3 md:grid-cols-[1.25rem_8rem_minmax(0,1fr)] lg:flex lg:flex-col lg:items-start lg:gap-y-2 lg:p-4 ${
              i > 0 ? `border-t ${RULE} lg:border-t-0 lg:border-l` : ""
            }`}
          >
            <span aria-hidden="true" className="text-[11px] leading-none font-medium w-condensed">
              {i + 1}
            </span>
            <strong className="col-start-2 text-[16px] leading-snug font-bold w-normal">{s.name}</strong>
            {s.description.trim() !== "" && (
              <span className="col-start-2 text-[14px] leading-normal md:col-start-3">{s.description}</span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
