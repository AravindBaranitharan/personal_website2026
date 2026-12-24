import { hero, profile } from "@/content/site";
import { ogCard, ogContentType, ogSize } from "@/lib/og";

// Default preview card for the public site (home, /blog). Posts and case studies have their own.
export const alt = `${profile.name}, ${profile.role}`;
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogCard({
    kicker: `${profile.shortName} · ${profile.role}`,
    title: profile.name.toLowerCase(),
    titleSize: 112,
    dek: hero.lead,
    footer: `${profile.company} · ${profile.location}`,
  });
}
