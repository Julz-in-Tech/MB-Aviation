import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/site/Footer";
import { HERO_ID } from "@/components/site/Hero";
import { Logo } from "@/components/site/Logo";
import { Nav } from "@/components/site/Nav";
import { sectionHeadingClass } from "@/components/site/section-heading";
import { buttonClasses } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Threshold } from "@/components/ui/Threshold";
import { ui } from "@/content/interface";
import { company } from "@/content/site";
import { MAIN_ID } from "@/lib/main-id";

export const metadata: Metadata = {
  title: `${ui.notFound.heading} | ${company.name}`,
};

/** 404: on the ground. Tarmac, the runway threshold at the top, one way back. */
export default function NotFound() {
  const { heading, body, action } = ui.notFound;
  return (
    <>
      <Nav items={ui.navigation} logo={<Logo />} heroId={HERO_ID} home={false} />
      <main id={MAIN_ID} tabIndex={-1} className="bg-tarmac pt-[calc(4.5rem+3rem)] pb-[clamp(6rem,14vh,10rem)]">
        <Container className="gap-y-[clamp(4rem,10vh,7rem)]">
          <Threshold />
          <div className="col-span-12 lg:col-span-8">
            <h1 className={sectionHeadingClass}>{heading}</h1>
            <p className="mt-6 max-w-[52ch] text-contrail">{body}</p>
            <Link href="/" className={buttonClasses("primary", "mt-10")}>
              {action}
            </Link>
          </div>
        </Container>
      </main>
      <Footer />
    </>
  );
}
