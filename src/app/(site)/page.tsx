import type { Metadata } from "next";
import portraitBw from "@/assets/portrait-bw.webp";
import { MotionInit } from "@/components/chrome/MotionInit";
import { About } from "@/components/sections/About";
import { Experience } from "@/components/sections/Experience";
import { Hero } from "@/components/sections/Hero";
import { Notes } from "@/components/sections/Notes";
import { Recognition } from "@/components/sections/Recognition";
import { Services } from "@/components/sections/Services";
import { Speaking } from "@/components/sections/Speaking";
import { Work } from "@/components/sections/Work";
import { about, profile, skills, socials } from "@/content/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// Who this site is about, for search engines and link unfurlers (schema.org Person + WebSite).
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": `${profile.siteUrl}/#person`,
      name: profile.name,
      url: profile.siteUrl,
      image: `${profile.siteUrl}${portraitBw.src}`,
      jobTitle: profile.role,
      description: profile.summary,
      email: `mailto:${profile.email}`,
      worksFor: { "@type": "Organization", name: profile.company },
      address: { "@type": "PostalAddress", addressLocality: "Puducherry", addressCountry: "IN" },
      alumniOf: { "@type": "CollegeOrUniversity", name: "Sri Manakula Vinayagar Engineering College" },
      knowsAbout: skills.find((s) => s.group === "GenAI")?.items ?? [],
      sameAs: socials.map((s) => s.href),
    },
    {
      "@type": "WebSite",
      "@id": `${profile.siteUrl}/#website`,
      url: profile.siteUrl,
      name: profile.name,
      description: about.reveal,
      publisher: { "@id": `${profile.siteUrl}/#person` },
      inLanguage: "en",
    },
  ],
};

// Chapter order follows the design system's blueprint: wash hero → paper about → band services →
// night work (the one dark chapter) → paper experience → wash speaking → band recognition and notes. The footer is the contact chapter.
export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero />
      <About />
      <Services />
      <Work />
      <Experience />
      <Speaking />
      <Recognition />
      <Notes />
      <MotionInit />
    </>
  );
}
