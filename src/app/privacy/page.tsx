import type { Metadata } from "next";
import { Footer } from "@/components/site/Footer";
import { HERO_ID } from "@/components/site/Hero";
import { Logo } from "@/components/site/Logo";
import { Nav } from "@/components/site/Nav";
import { sectionHeadingClass } from "@/components/site/section-heading";
import { Container } from "@/components/ui/Container";
import { ui } from "@/content/interface";
import { company } from "@/content/site";
import { MAIN_ID } from "@/lib/main-id";

export const metadata: Metadata = {
  title: `${ui.privacy.heading} | ${company.name}`,
};

/** Privacy notice: on the ground (tarmac). The wording is still to be supplied. */
export default function PrivacyPage() {
  return (
    <>
      <Nav items={ui.navigation} logo={<Logo />} heroId={HERO_ID} home={false} />
      <main id={MAIN_ID} tabIndex={-1} className="bg-tarmac pt-[calc(4.5rem+clamp(4rem,10vh,7rem))] pb-[clamp(6rem,14vh,10rem)]">
        <Container>
          <div className="col-span-12 lg:col-span-8">
            <h1 className={sectionHeadingClass}>
              {ui.privacy.heading}
            </h1>
            <p className="mt-10 max-w-[68ch] border-l-4 border-cloud-deck py-2 pl-5 text-contrail">{ui.privacy.body}</p>
          </div>
        </Container>
      </main>
      <Footer />
    </>
  );
}
