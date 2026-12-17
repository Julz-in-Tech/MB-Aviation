import type { Metadata } from "next";
import { Button, focusRingStatic } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Heading } from "@/components/ui/Heading";
import { contrast, palette, type PaletteName } from "@/styles/tokens";

export const metadata: Metadata = {
  title: "Styleguide",
  robots: { index: false, follow: false },
};

/* ---------- Palette ---------- */

// Backgrounds are shown as bands. Navy, taxiway and contrail are shown in
// their permitted roles only, since none of them may be a page background.
const backgroundSwatches: { name: PaletteName; bg: string; text: string }[] = [
  { name: "altostratus", bg: "bg-altostratus", text: "text-contrail" },
  { name: "squall", bg: "bg-squall", text: "text-contrail" },
  { name: "tarmac", bg: "bg-tarmac", text: "text-contrail" },
  { name: "cloud-deck", bg: "bg-cloud-deck", text: "text-mb-navy" },
];

function SwatchLabel({ name }: { name: PaletteName }) {
  return (
    <div className="col-span-12 flex flex-col gap-1 md:col-span-6">
      <span className="text-lg font-bold w-wide">{name}</span>
      <span className="w-condensed tabular-nums">{palette[name].hex}</span>
      <span>{palette[name].role}</span>
    </div>
  );
}

function PaletteSection() {
  return (
    <section aria-labelledby="palette" className="border-t border-cloud-deck">
      <Container className="py-16">
        <Heading level={2} className="col-span-12" id="palette">
          Palette
        </Heading>
      </Container>

      {backgroundSwatches.map((s) => (
        <div key={s.name} className={`${s.bg} ${s.text}`}>
          <Container className="py-12">
            <SwatchLabel name={s.name} />
          </Container>
        </div>
      ))}

      {/* Taxiway: runway marking on tarmac */}
      <div className="bg-tarmac text-contrail">
        <Container className="gap-y-6 py-12">
          <SwatchLabel name="taxiway" />
          <div className="col-span-12 flex items-center gap-3 md:col-span-6" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="h-3 flex-1 bg-taxiway" />
            ))}
          </div>
        </Container>
      </div>

      {/* mb-navy: text on cloud-deck */}
      <div className="bg-cloud-deck text-mb-navy">
        <Container className="gap-y-6 py-12">
          <SwatchLabel name="mb-navy" />
          <p className="col-span-12 text-2xl font-extrabold w-registration md:col-span-6">
            Navy text on cloud-deck
          </p>
        </Container>
      </div>

      {/* contrail: text on squall */}
      <div className="bg-squall text-contrail">
        <Container className="gap-y-6 py-12">
          <SwatchLabel name="contrail" />
          <p className="col-span-12 text-2xl font-extrabold w-registration md:col-span-6">
            Contrail text on squall
          </p>
        </Container>
      </div>
    </section>
  );
}

/* ---------- Type ---------- */

const scale = [
  { token: "text-6xl", cls: "text-6xl", px: "127.15", step: 7 },
  { token: "text-5xl", cls: "text-5xl", px: "95.39", step: 6 },
  { token: "text-4xl", cls: "text-4xl", px: "71.56", step: 5 },
  { token: "text-3xl", cls: "text-3xl", px: "53.68", step: 4 },
  { token: "text-2xl", cls: "text-2xl", px: "40.27", step: 3 },
  { token: "text-xl", cls: "text-xl", px: "30.21", step: 2 },
  { token: "text-lg", cls: "text-lg", px: "22.66", step: 1 },
  { token: "text-base", cls: "text-base", px: "17.00", step: 0 },
  { token: "text-sm", cls: "text-sm", px: "12.75", step: -1 },
] as const;

const widths = [
  { name: "Condensed", cls: "w-condensed", value: 75 },
  { name: "Normal", cls: "w-normal", value: 100 },
  { name: "Wide", cls: "w-wide", value: 112 },
  { name: "Registration", cls: "w-registration", value: 125 },
] as const;

function sampleFor(step: number) {
  if (step >= 5) return "Ag 09";
  if (step >= 3) return "Sentence case";
  if (step >= 1) return "Sentence case heading";
  return "Body copy is plain, specific and written in the active voice.";
}

function TypeSection() {
  return (
    <section aria-labelledby="type" className="border-t border-cloud-deck">
      <Container className="gap-y-4 py-16">
        <Heading level={2} className="col-span-12" id="type">
          Type scale
        </Heading>
        <p className="col-span-12 max-w-prose md:col-span-8">
          Archivo variable. Base 17px, ratio 1.333. Steps 1 and up are shown at weight 800,
          body steps at weight 400.
        </p>
      </Container>

      {/* Width axis check: the same word at 75, 100 and 125. */}
      <div className="border-t border-cloud-deck">
        <Container className="gap-y-4 py-8">
          <p className="col-span-12">Width axis: one word at 75, 100 and 125, weight 800</p>
          {[
            { cls: "w-condensed", value: 75 },
            { cls: "w-normal", value: 100 },
            { cls: "w-registration", value: 125 },
          ].map((w) => (
            <div key={w.value} className="col-span-12">
              <span data-width-sample={w.value} className={`inline-block text-3xl font-extrabold ${w.cls}`}>
                Altitude
              </span>
              <span className="ml-4 text-sm w-condensed tabular-nums">{w.value}</span>
            </div>
          ))}
        </Container>
      </div>

      {scale.map((s) => (
        <div key={s.token} className="border-t border-cloud-deck">
          <Container className="gap-y-4 py-8">
            <p className="col-span-12 w-condensed tabular-nums">
              {s.token} {s.px}px, step {s.step}
            </p>
            {widths.map((w) => (
              <div key={w.name} className="col-span-12 md:col-span-6 xl:col-span-3">
                <p className="text-sm w-condensed tabular-nums">
                  {w.name} {w.value}
                </p>
                <p
                  className={`${s.cls} ${w.cls} ${s.step >= 1 ? "font-extrabold" : "font-normal"} [overflow-wrap:anywhere]`}
                >
                  {sampleFor(s.step)}
                </p>
              </div>
            ))}
          </Container>
        </div>
      ))}

      <div className="border-t border-cloud-deck">
        <Container className="gap-y-2 py-8">
          <p className="col-span-12">Numbers: tabular, width 75</p>
          <p className="col-span-12 text-3xl font-bold w-condensed tabular-nums">
            0123456789
            <br />
            FL350 12,500 ft
          </p>
        </Container>
      </div>
    </section>
  );
}

/* ---------- Buttons ---------- */

const buttonBackdrops = [
  { name: "altostratus", cls: "bg-altostratus" },
  { name: "squall", cls: "bg-squall" },
  { name: "tarmac", cls: "bg-tarmac" },
] as const;

function ButtonSection() {
  return (
    <section aria-labelledby="buttons" className="border-t border-cloud-deck">
      <Container className="gap-y-4 py-16">
        <Heading level={2} className="col-span-12" id="buttons">
          Buttons
        </Heading>
        <p className="col-span-12 max-w-prose md:col-span-8">
          The second row shows the keyboard focus ring held on: a navy band inside a taxiway
          outline. Tab through the first row to see the real thing.
        </p>
      </Container>

      {buttonBackdrops.map((b) => (
        <div key={b.name} className={b.cls}>
          <Container className="gap-y-6 py-12">
            <p className="col-span-12 w-condensed tabular-nums">On {b.name}</p>
            <div className="col-span-12 flex flex-wrap gap-4">
              <Button variant="primary">Request a quote</Button>
              <Button variant="quiet">View services</Button>
              <Button variant="primary" disabled>
                Disabled
              </Button>
            </div>
            <div className="col-span-12 flex flex-wrap gap-6">
              <Button variant="primary" className={focusRingStatic} tabIndex={-1}>
                Primary, focused
              </Button>
              <Button variant="quiet" className={focusRingStatic} tabIndex={-1}>
                Quiet, focused
              </Button>
            </div>
          </Container>
        </div>
      ))}
    </section>
  );
}

/* ---------- Contrast ---------- */

type Pair = { fg: PaletteName; bg: PaletteName; use: string; kind: "text" | "ui" };

const contrailPairs: Pair[] = [
  { fg: "contrail", bg: "altostratus", use: "Body text", kind: "text" },
  { fg: "contrail", bg: "squall", use: "Body text", kind: "text" },
  { fg: "contrail", bg: "tarmac", use: "Body text", kind: "text" },
  { fg: "contrail", bg: "cloud-deck", use: "Not allowed: use mb-navy", kind: "text" },
];

const otherPairs: Pair[] = [
  { fg: "mb-navy", bg: "cloud-deck", use: "Text on flight strips", kind: "text" },
  { fg: "tarmac", bg: "taxiway", use: "Primary button label", kind: "text" },
  { fg: "cloud-deck", bg: "altostratus", use: "Quiet button border, hairlines", kind: "ui" },
  { fg: "cloud-deck", bg: "squall", use: "Quiet button border, hairlines", kind: "ui" },
  { fg: "cloud-deck", bg: "tarmac", use: "Quiet button border, hairlines", kind: "ui" },
  { fg: "sunset", bg: "altostratus", use: "Section headings (large text, 3:1)", kind: "ui" },
  { fg: "sunset", bg: "squall", use: "Section headings (large text, 3:1)", kind: "ui" },
  { fg: "sunset", bg: "tarmac", use: "Section headings (large text, 3:1)", kind: "ui" },
  { fg: "display-cyan", bg: "altostratus", use: "Names (large text, 3:1)", kind: "ui" },
  { fg: "display-cyan", bg: "squall", use: "Names and labels", kind: "text" },
  { fg: "display-cyan", bg: "tarmac", use: "Labels", kind: "text" },
  { fg: "taxiway", bg: "altostratus", use: "Focus outline", kind: "ui" },
  { fg: "taxiway", bg: "squall", use: "Focus outline", kind: "ui" },
  { fg: "taxiway", bg: "tarmac", use: "Focus outline", kind: "ui" },
];

const bgClass: Record<PaletteName, string> = {
  altostratus: "bg-altostratus",
  squall: "bg-squall",
  tarmac: "bg-tarmac",
  "cloud-deck": "bg-cloud-deck",
  contrail: "",
  "mb-navy": "",
  taxiway: "bg-taxiway",
  sunset: "",
  "display-cyan": "",
};

const textClass: Record<PaletteName, string> = {
  altostratus: "text-altostratus",
  squall: "text-squall",
  tarmac: "text-tarmac",
  "cloud-deck": "text-cloud-deck",
  contrail: "text-contrail",
  "mb-navy": "text-mb-navy",
  taxiway: "text-taxiway",
  sunset: "text-sunset",
  "display-cyan": "text-display-cyan",
};

function verdict(ratio: number, threshold: number) {
  return ratio >= threshold ? "Pass" : "Fail";
}

function ContrastTable({ caption, pairs }: { caption: string; pairs: Pair[] }) {
  return (
    <div className="col-span-12 overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption className="pb-4 text-left text-lg font-bold w-wide">{caption}</caption>
        <thead>
          <tr className="border-b border-cloud-deck">
            <th scope="col" className="py-3 pr-4 font-semibold">Sample</th>
            <th scope="col" className="py-3 pr-4 font-semibold">Pair</th>
            <th scope="col" className="py-3 pr-4 font-semibold">Ratio</th>
            <th scope="col" className="py-3 pr-4 font-semibold">AA</th>
            <th scope="col" className="hidden py-3 pr-4 font-semibold md:table-cell">Use</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map((p) => {
            const ratio = contrast(p.fg, p.bg);
            const result =
              p.kind === "text"
                ? `${verdict(ratio, 4.5)} normal, ${verdict(ratio, 3)} large`
                : `${verdict(ratio, 3)} non-text`;
            return (
              <tr key={`${p.fg}-${p.bg}`} className="border-b border-cloud-deck align-middle">
                <td className="py-3 pr-4">
                  <span
                    className={`inline-flex h-10 w-14 items-center justify-center font-bold ${bgClass[p.bg]} ${textClass[p.fg]}`}
                  >
                    {p.kind === "text" ? "Aa" : <span className="block h-1 w-8 bg-current" />}
                  </span>
                </td>
                <td className="py-3 pr-4">
                  {p.fg} on {p.bg}
                </td>
                <td className="py-3 pr-4 w-condensed tabular-nums">{ratio.toFixed(2)}:1</td>
                <td className="py-3 pr-4">{result}</td>
                <td className="hidden py-3 pr-4 md:table-cell">{p.use}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ContrastSection() {
  return (
    <section aria-labelledby="contrast" className="border-t border-cloud-deck">
      <Container className="gap-y-12 py-16">
        <Heading level={2} className="col-span-12" id="contrast">
          Contrast
        </Heading>
        <ContrastTable caption="Contrail text on each background" pairs={contrailPairs} />
        <ContrastTable caption="Other pairings in use" pairs={otherPairs} />
        <p className="col-span-12 max-w-prose md:col-span-8">
          AA thresholds: 4.5:1 for normal text, 3:1 for large text (24px, or 18.66px bold) and
          for UI components such as borders and focus indicators.
        </p>
      </Container>
    </section>
  );
}

export default function StyleguidePage() {
  return (
    <main>
      <Container className="gap-y-4 py-16 md:py-24">
        <Heading level={1} className="col-span-12">
          Styleguide
        </Heading>
        <p className="col-span-12 max-w-prose md:col-span-8">
          Tokens and base components for the MB Aviation site. Internal reference: not indexed.
        </p>
      </Container>
      <PaletteSection />
      <TypeSection />
      <ButtonSection />
      <ContrastSection />
    </main>
  );
}
