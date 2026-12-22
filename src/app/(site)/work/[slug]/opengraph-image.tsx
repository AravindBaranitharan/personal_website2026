import { getProject, profile, projects } from "@/content/site";
import { ogCard, ogContentType, ogSize } from "@/lib/og";

// The preview card for a case study link: project title, summary and its headline metric when there is one.
export const alt = "Case study by Aravind Baranitharan";
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams() {
  return projects.map((project) => ({ slug: project.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) return ogCard({ kicker: `${profile.shortName} · work`, title: "selected work." });
  const metric = project.metrics[0];
  const title = `${project.title.toLowerCase()}.`;
  return ogCard({
    kicker: `${profile.shortName} · case study · ${project.year}`,
    title,
    // Long titles ("figma-to-code agent.") need a smaller size to stay on two lines.
    titleSize: title.length > 16 ? 104 : 128,
    dek: project.summary,
    footer: metric ? `${metric.value} · ${metric.label}` : `${project.org} · ${project.role}`,
  });
}
