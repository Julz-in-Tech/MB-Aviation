import type { CSSProperties } from "react";
import { TODO } from "@/content/interface";
import type { StripField } from "@/content/site";
import { FlightStripCta } from "./FlightStripCta";
import { perspex } from "./glass";

type FlightStripProps = {
  fields: StripField[];
  /** horizontal: hero strip layout. stacked: company profile with a lead field and ruled facts. */
  variant?: "horizontal" | "stacked";
  cta?: { label: string; href: `#${string}` };
  /** Slide into the holder as part of the hero load sequence. */
  slotIn?: boolean;
  className?: string;
};

/*
 * An ATC flight progress strip: a printed card in a holder.
 *
 *  holder ─┬─ card: cloud-deck, 6px mb-navy edge band, ruled boxes,
 *          │        1px darker top edge where it sits under the holder rail
 *          ├─ 4px tarmac lip under the bottom edge
 *          └─ 0 2px 0 tarmac/60 drop line under the lip (no blur)
 * The rail and lip have to read against the hero's squall, so the top edge is
 * printed on the card itself rather than as a tarmac line outside it.
 *
 * Boxes are a <dl>: one <div> per box wrapping <dt> (printed header) and <dd>
 * (value). Only fields with a value render; if none do, one TODO box shows.
 *
 * Layout (horizontal variant):
 *   ≥1024  [callsign 1.6fr][field][field]…[cta]           one row
 *   768+   [callsign …………………………………][cta]                  two rows
 *          [field][field][field ……………………]
 *   <768   one row per field, header left / value right, cta last, full width
 */

// Headers are 100% navy: at 70% they measure 3.13:1 on cloud-deck (AA needs
// 4.5:1 for 11px), so the rules are lightened to 25% instead.
export const RULE = "border-mb-navy/25";

/** The holder: tarmac lip and drop line. Shared with SequenceStrip. */
export const STRIP_HOLDER =
  "border-b-4 border-b-tarmac shadow-[0_2px_0_color-mix(in_srgb,var(--tarmac)_60%,transparent)]";
/** The printed card: cloud-deck, navy edge band, darker top edge under the rail. */
export const STRIP_CARD = "border-t border-l-6 border-t-mb-navy/45 border-l-mb-navy bg-cloud-deck text-mb-navy tabular-nums";

export function FlightStrip({ fields, variant = "horizontal", cta, slotIn = false, className = "" }: FlightStripProps) {
  const filled = fields.filter((f) => f.value.trim() !== "");
  const boxes: StripField[] = filled.length ? filled : [{ label: "Flight strip", value: TODO }];
  const callsign = boxes.find((f) => f.emphasis);
  const others = boxes.filter((f) => f !== callsign);
  const ordered = callsign ? [callsign, ...others] : others;

  const stacked = variant === "stacked";
  // Without a callsign there is no first row to share with the CTA, so the
  // single-row layout starts at 768px instead.
  const twoRow = !stacked && Boolean(callsign) && others.length > 0;
  const m = Math.max(1, others.length);
  const ctaCol = cta ? " auto" : "";
  const style = {
    "--strip-md": twoRow
      ? `repeat(${m}, minmax(0, 1fr))${ctaCol}`
      : `${callsign ? "minmax(0, 1.6fr) " : ""}repeat(${m}, minmax(0, 1fr))${ctaCol}`,
    "--strip-lg": `${callsign ? "minmax(0, 1.6fr) " : ""}repeat(${m}, minmax(0, 1fr))${ctaCol}`,
  } as CSSProperties;

  // Responsive class sets. Everything below md is the vertical strip.
  const card = stacked
    ? "grid grid-cols-1"
    : `grid grid-cols-1 md:grid-cols-(--strip-md) lg:grid-cols-(--strip-lg) ${twoRow ? "md:grid-rows-[auto_auto] lg:grid-rows-1" : ""}`;

  const dl = stacked
    ? ""
    : twoRow
      ? `md:col-[1/-1] md:row-[1/3] md:grid md:grid-cols-subgrid md:grid-rows-subgrid ${cta ? "lg:col-[1/-2]" : ""} lg:row-[1/2] lg:grid-rows-1`
      : `md:grid md:grid-cols-subgrid ${cta ? "md:col-[1/-2]" : "md:col-[1/-1]"}`;

  function boxClass(i: number, isCallsign: boolean) {
    const row = `flex items-baseline justify-between gap-x-6 gap-y-2 p-[10px] ${i > 0 ? `border-t ${RULE}` : ""}`;
    if (stacked) {
      return isCallsign
        ? "grid grid-cols-1 gap-y-2 border-b-4 border-b-taxiway bg-squall px-4 py-4"
        : "grid grid-cols-[5.25rem_minmax(0,1fr)] items-baseline gap-x-3 border-t border-mb-navy/20 px-4 py-3";
    }
    const ruled = `md:flex-col md:items-start md:justify-between md:min-h-[76px]`;
    if (!twoRow) return `${row} ${ruled} md:border-t-0 ${i > 0 ? `md:border-l ${RULE}` : ""}`;
    if (isCallsign) return `${row} ${ruled} md:row-[1/2] ${cta ? "md:col-[1/-2]" : "md:col-[1/-1]"} lg:col-auto`;
    const firstOther = i === 1;
    const lastOther = i === ordered.length - 1;
    return [
      row,
      ruled,
      `md:row-[2/3] md:border-t ${RULE}`,
      firstOther ? "md:border-l-0" : `md:border-l ${RULE}`,
      lastOther && cta ? "md:col-span-2 lg:col-span-1" : "",
      // ≥1024: one row, every box ruled on its left.
      `lg:row-[1/2] lg:border-t-0 lg:border-l ${RULE}`,
    ].join(" ");
  }

  return (
    <div
      data-component="flight-strip"
      data-slot-in={slotIn || undefined}
      className={`${STRIP_HOLDER} ${stacked ? "max-w-[440px]" : ""} ${className}`}
    >
      <div
        className={`${card} ${slotIn ? "strip-slot" : ""} ${STRIP_CARD} ${perspex}`}
        style={stacked ? undefined : style}
      >
        <dl className={dl}>
          {ordered.map((f, i) => {
            const isCallsign = f === callsign;
            return (
              <div key={`${f.label}-${i}`} className={boxClass(i, isCallsign)}>
                <dt
                  className={`shrink-0 text-[11px] leading-none font-medium w-condensed ${
                    stacked && isCallsign ? "text-display-cyan" : "text-mb-navy"
                  }`}
                >
                  {f.label}
                </dt>
                <dd
                  className={`min-w-0 [overflow-wrap:anywhere] ${
                    stacked
                      ? isCallsign
                        ? "text-left text-[clamp(1.125rem,1.7vw,1.375rem)] leading-tight font-extrabold text-contrail w-wide"
                        : "text-left text-[15px] leading-snug font-bold text-mb-navy w-normal"
                      : `text-right md:text-left ${
                          isCallsign
                            ? "text-[18px] leading-tight font-extrabold uppercase w-registration"
                            : "text-[16px] leading-snug font-bold w-normal"
                        }`
                  }`}
                >
                  {f.value}
                </dd>
              </div>
            );
          })}
        </dl>

        {cta && (
          <div
            className={`border-t p-[10px] ${RULE} ${
              stacked
                ? ""
                : `md:flex md:items-center md:border-t-0 md:border-l ${twoRow ? "md:col-[-2/-1] md:row-[1/2]" : ""}`
            }`}
          >
            <FlightStripCta href={cta.href} label={cta.label} className="w-full whitespace-nowrap md:w-auto" />
          </div>
        )}
      </div>
    </div>
  );
}
