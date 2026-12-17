import { About } from "@/components/site/About";
import { Altimeter } from "@/components/site/Altimeter";
import { Contact } from "@/components/site/Contact";
import { Footer, FOOTER_ID } from "@/components/site/Footer";
import { Hero, HERO_ID } from "@/components/site/Hero";
import { Logo } from "@/components/site/Logo";
import { Nav } from "@/components/site/Nav";
import { Services } from "@/components/site/Services";
import { ui } from "@/content/interface";
import {
  about,
  compliance,
  contact,
  flightStrip,
  process as howItWorks,
  services,
  servicesHandled,
  whyUs,
} from "@/content/site";
import { MAIN_ID } from "@/lib/main-id";

const HERO_ALTITUDE = 38_000;
const CONTACT_ID = "contact";

export default function Home() {
  return (
    <>
      <Nav items={ui.navigation} logo={<Logo />} heroId={HERO_ID} />
      <main id={MAIN_ID} tabIndex={-1}>
        <Hero altitude={HERO_ALTITUDE} altitudeLabel={ui.sections.top} />
        <Services
          id="services"
          altitude={30_000}
          altitudeLabel={services.heading}
          content={services}
          process={howItWorks}
          handled={servicesHandled}
          whyUs={whyUs}
        />
        <About
          id="about"
          altitude={10_000}
          altitudeLabel={about.heading}
          content={about}
          labels={ui.about}
          strip={flightStrip.about.filter((f) => !ui.withheldStripLabels.includes(f.label))}
          compliance={compliance}
        />
        <Contact
          id={CONTACT_ID}
          altitude={0}
          altitudeLabel={contact.heading}
          content={contact}
          labels={ui.contactLabels}
          form={ui.contactForm}
          submitLabel={ui.actions.submitEnquiry}
        />
      </main>
      <Footer />
      <Altimeter initialAltitude={HERO_ALTITUDE} hideOverIds={[CONTACT_ID, FOOTER_ID]} />
    </>
  );
}
