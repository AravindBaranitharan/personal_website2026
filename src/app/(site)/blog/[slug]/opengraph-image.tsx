import { getPost, posts } from "@/content/blog";
import { profile } from "@/content/site";
import { ogCard, ogContentType, ogSize } from "@/lib/og";

// The preview card WhatsApp, LinkedIn and X show when the post is shared.
export const alt = "Blog post by Aravind Baranitharan";
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams() {
  return posts.map((post) => ({ slug: post.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPost(slug);
  return ogCard({
    kicker: `${profile.shortName} · blog`,
    title: post ? `${post.title.toLowerCase()}.` : "blog.",
    dek: post?.dek,
  });
}
