// src/content/site.ts
// Source: MB Aviation Solutions company profile (Template 3, "Dusk Flight").
// Every value below comes from that document. Anything the profile leaves blank is
// marked TODO and must be supplied by MB Aviation, never invented.

export type StripField = { label: string; value: string; emphasis?: boolean };

const TODO = "[TODO: content needed]";

export const company = {
  name: "MB Aviation Solutions",
  legalName: "MB Aviation Solutions (Pty) Ltd",
  shortName: "MB Aviation",
  tagline: "Every stop covered.",
  statement:
    "One point of contact that arranges, pays for and reconciles everything an aircraft and its crew need on the ground, wherever they land.",
  seoDescription:
    "Aircraft fuel and airport services payment, plus full trip support, for VVIP and operational aircraft away from home base, nationally and internationally.",
  established: "November 2025",
  legalBasis: "Companies Act 71 of 2008",
  base: "Lanseria International Airport",
  registrationNumber: TODO, // profile: "[to be inserted]"
  csdNumber: TODO, // profile: "[MAAA number]"
  website: TODO, // profile placeholder: www.mbaviation.co.za (confirm)
};

export const flightStrip: { hero: StripField[]; about: StripField[] } = {
  hero: [
    { label: "Company", value: "MB Aviation", emphasis: true },
    { label: "Base", value: "Lanseria International Airport" },
    { label: "Services", value: "Fuel, airport services, trip support" },
    { label: "Coverage", value: "National and international" },
  ],
  about: [
    { label: "Company", value: "MB Aviation Solutions (Pty) Ltd", emphasis: true },
    { label: "Established", value: "November 2025" },
    { label: "Base", value: "Lanseria International Airport, Hangar 10" },
    { label: "Ownership", value: "Black-owned and South African-managed" },
    { label: "Status", value: "SMME and B-BBEE relevant" },
    { label: "Registration no.", value: "" }, // TODO: hidden until supplied
    { label: "CSD number", value: "" }, // TODO: hidden until supplied
  ],
};

// Core business: the three offerings ("Three things, done properly.")
export const services = {
  heading: "What we do",
  intro:
    "Three things, done properly: paying for fuel and airport services, supporting the whole trip, and running the infrastructure behind it.",
  items: [
    {
      name: "Aircraft fuel and airport services payment",
      description:
        "An alternative payment solution for aircraft fuel and airport services for VVIP and operational aircraft operating away from their home bases, nationally and internationally.",
    },
    {
      name: "Trip support",
      description:
        "Trip support and a payment solution for aircraft fuel and airport services, in accordance with the tender requirements.",
    },
    {
      name: "Infrastructure and services",
      description:
        "We establish and operate all the infrastructure and services required for the execution of the contract.",
    },
  ],
};

// "Airport Services Handled" table, grouped exactly as in the profile
export const servicesHandled = {
  heading: "Airport services we handle",
  groups: [
    {
      name: "Flight planning and fuel",
      items: [
        "Filing of flight plans",
        "Notices to airmen (NOTAMs)",
        "Weather planning",
        "Handling of aircraft fuel, oil and lubricants",
        "Services at small and remote airports, including payment of fuel at small municipal airfields such as Springbok and Alexander Bay",
      ],
    },
    {
      name: "Airport costs and services",
      items: [
        "Landing, parking and navigation fees",
        "Overflight clearance payment",
        "Passenger tax",
        "Assistance with customs and immigration",
        "Bulk loader or forklift of at least 10 tons",
      ],
    },
    {
      name: "Technical services",
      items: [
        "Provision of ground power units (GPU)",
        "De-icing and anti-icing services",
        "Aircraft handling",
        "Technical assistance by an accredited supplier to repair the aircraft, when required",
        "Runway sweeping services, when required",
      ],
    },
    {
      name: "VVIP and crew support",
      items: [
        "Arrival and departure lounge and amenities",
        "Aircraft cleaning and laundry facilities",
        "Catering services",
        "Crew rest facilities",
        "Aircraft security",
      ],
    },
  ],
};

// "How It Works": a true sequence, so numbering is appropriate here
export const process = {
  heading: "How it works",
  steps: [
    { name: "Request", description: "You send your flight schedule and requirements to our operations desk." },
    { name: "Arrange", description: "We confirm fuel, permits, handling, accommodation and transport at each stop." },
    { name: "Pay", description: "We settle suppliers directly, so your crew operates without cash or cards." },
    { name: "Monitor", description: "Our desk tracks the mission and resolves issues on the day." },
    { name: "Reconcile", description: "You receive one consolidated, fully supported invoice and report." },
  ],
};

export const whyUs = {
  heading: "Why work with us",
  items: [
    "One point of contact and one consolidated account for fuel, airport and trip-support costs",
    "No need for crews to carry cash or personal cards",
    "On-time arrangement and payment of fuel and airport services",
    "Reliability and flexibility in a dynamic, often short-notice environment",
    "Transparent, auditable billing with full financial reconciliation",
    "Cost reduction through negotiated supplier rates",
    "Discretion and confidentiality for VVIP operations",
  ],
};

export const about = {
  heading: "Who we are",
  lead:
    "MB Aviation Solutions is a South African aviation services company, established in November 2025.",
  body: [
    "We provide a reliable, accountable alternative payment solution for aircraft fuel and airport services, together with full trip support, for VVIP and operational aircraft operating away from their home bases, both nationally and internationally.",
    "The company brings together aviation logistics experience with strong strategic, administrative and stakeholder-management capability. Our clients get a single point of contact that arranges, pays for and reconciles everything an aircraft and its crew need on the ground, wherever they land.",
  ],
  vision:
    "To be the trusted partner of choice for aviation fuel and airport services payment and trip support in South Africa and beyond, through on-time, secure and fully accountable service delivery.",
  mission: {
    intro:
      "We commit to conducting a sustainable business and holding ourselves to the highest standard of ethical conduct, financial transparency and safety, by:",
    points: [
      "Supporting every mission with fuel and airport services, on time and without payment delays",
      "Applying our resources and partner networks to our clients' operational objectives",
      "Providing clear, auditable records for every transaction",
      "Complying with national and international aviation safety and security standards",
    ],
  },
  values: [
    "Honesty",
    "Integrity",
    "Accountability and transparency",
    "Confidentiality and discretion",
    "Sustainable long-term relations",
    "Trust and respect",
  ],
  partners: [] as { name: string; role?: string; details?: StripField[] }[], // profile names none
};

export const compliance = {
  heading: "Safety, compliance and accountability",
  intro:
    "Our SHEQ approach supports ISO 9001 and ISO 14001 quality and environmental management principles. We are committed to:",
  items: [
    "Compliance with South African Civil Aviation Regulations and ICAO standards",
    "Aviation security requirements, including Annex 17 and applicable SA Civil Aviation Regulations",
    "Confidential handling of all flight, passenger and client information",
    "Sound financial controls and transparent record keeping",
    "Supplier vetting and performance monitoring",
    "Continual improvement using the Plan-Do-Check-Act (PDCA) cycle",
  ],
};

export const contact = {
  heading: "Talk to us",
  intro:
    "Send us your flight schedule and requirements, and our operations desk will take it from there.",
  email: "", // TODO: profile placeholder info@mbaviation.co.za (confirm it exists)
  phone: "", // TODO: profile says "[+27 ...]"
  address: [
    "Lanseria International Airport",
    "Hangar 10, Gate 6, First Floor Office",
    "Lanseria, 1748",
  ],
  hours: "", // TODO: e.g. operations desk hours, if MB Aviation wants them listed
};
