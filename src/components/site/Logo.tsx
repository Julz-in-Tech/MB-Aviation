import Image from "next/image";
import { ui } from "@/content/interface";
import { company } from "@/content/site";
import { publicAsset } from "@/lib/public-asset";

/** One-colour version for dark surfaces; the brand-colour original is logo.svg. */
const LOGO_SRC = "/brand/logo-reversed.svg";

// Full class strings: Tailwind only generates classes it can read whole.
const SIZES = {
  /** Inside the 72px nav bar. */
  nav: { height: 56, className: "h-14 w-auto" },
  footer: { height: 96, className: "h-24 w-auto" },
} as const;

/** Brand logo. Server component: pass it into client components as a prop. */
export async function Logo({ size = "nav" }: { size?: keyof typeof SIZES }) {
  const logo = await publicAsset(LOGO_SRC);
  const { height, className } = SIZES[size];

  if (!logo.exists || !logo.width) {
    return (
      <span
        data-placeholder={LOGO_SRC}
        className="inline-flex h-10 items-center border border-dashed border-cloud-deck px-3 text-sm text-contrail"
      >
        <span aria-hidden="true">{ui.logoMissing}</span>
        <span className="sr-only">{company.name}</span>
      </span>
    );
  }

  return (
    <Image
      src={logo.src}
      alt={company.name}
      width={Math.round((logo.width / logo.height) * height)}
      height={height}
      className={className}
      loading="eager"
    />
  );
}
