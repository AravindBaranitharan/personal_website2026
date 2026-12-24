import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MotionInit } from "@/components/chrome/MotionInit";
import { Feedback } from "@/components/blog/Feedback";
import { DisplayText, PostBody } from "@/components/blog/PostBody";
import { MobileToc, PostToc, ReadingProgress } from "@/components/blog/ReadingAids";
import { ShareBar } from "@/components/blog/ShareBar";
import { ArrowUpRight } from "@/components/sections/Work";
import { getConcepts, getOnwardPosts, getPost, posts } from "@/content/blog";
import { profile } from "@/content/site";

// Every slug is prerendered. The article is static; ratings and comments load in the browser from /api/blog/[slug].
export const instant = false;

export function generateStaticParams() {
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  const title = `${post.title[0].toUpperCase()}${post.title.slice(1)}`;
  return {
    title,
    description: post.dek,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title,
      description: post.dek,
      url: `/blog/${post.slug}`,
      type: "article",
      publishedTime: post.published,
      authors: [profile.name],
      tags: post.tags,
    },
    twitter: { card: "summary_large_image", title, description: post.dek },
  };
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const url = `${profile.siteUrl}/blog/${post.slug}`;
  const concepts = getConcepts(post);
  const onward = getOnwardPosts(post.slug);
  const shareTitle = `${post.title[0].toUpperCase()}${post.title.slice(1)}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: shareTitle,
    description: post.dek,
    datePublished: post.published,
    dateModified: post.published,
    author: { "@type": "Person", "@id": `${profile.siteUrl}/#person`, name: profile.name, url: profile.siteUrl },
    publisher: { "@type": "Person", "@id": `${profile.siteUrl}/#person`, name: profile.name, url: profile.siteUrl },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    inLanguage: "en",
    timeRequired: `PT${post.readingMinutes}M`,
    keywords: post.tags.join(", "),
    articleSection: "AI engineering",
  };

  return (
    <>
      <article aria-labelledby="post-title" className="bg-paper text-ink">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

        <header className="ar-wash">
          <div className="ar-container grid gap-[var(--space-5)] pb-[var(--space-8)] pt-[calc(var(--nav-height)+var(--space-9))]">
            <Link href="/blog" className="ar-bracket">
              All posts
            </Link>
            <p className="ar-mono ar-muted m-0 mt-[var(--space-6)]">
              <time dateTime={post.published}>{dateFormat.format(new Date(post.published))}</time> · {post.readingMinutes} min read · {profile.name}
            </p>
            <h1
              id="post-title"
              data-appear="flip"
              className="m-0 max-w-[14ch] text-[clamp(56px,10vw,152px)] font-extrabold lowercase leading-[0.86] tracking-[-0.055em] [overflow-wrap:anywhere]"
            >
              <DisplayText text={post.title} />.
            </h1>
            <p className="m-0 max-w-[48ch] text-[clamp(18px,1.8vw,22px)] leading-[1.45]" data-appear="rise">
              {post.dek}
            </p>
            <ul className="ar-chips m-0 list-none p-0" aria-label="Topics">
              {post.tags.map((tag) => (
                <li key={tag} className="ar-chip">
                  {tag}
                </li>
              ))}
            </ul>
            <div className="mt-[var(--space-3)] flex flex-wrap items-center gap-[var(--space-3)]">
              <ShareBar title={shareTitle} dek={post.dek} url={url} />
              <a href="#feedback" className="ar-bracket ml-[var(--space-2)]">
                Rate &amp; discuss
              </a>
            </div>
          </div>
        </header>

        <div className="ar-container grid gap-[var(--space-8)] py-[var(--space-8)] md:py-[var(--space-9)] lg:grid-cols-12">
          {/* Contents: sticky on wide screens, with the section in view marked */}
          <nav aria-label="In this post" className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-[var(--space-8)] grid gap-[var(--space-3)]">
              <p className="ar-mono ar-muted m-0">In this post</p>
              <PostToc concepts={concepts} />
            </div>
          </nav>

          <div className="grid min-w-0 gap-[var(--space-8)] lg:col-span-8 lg:col-start-5">
            <div id="post-body" className="grid max-w-[68ch] gap-[var(--space-6)]">
              <nav aria-label="In this post" className="lg:hidden">
                <MobileToc concepts={concepts} />
              </nav>
              <PostBody blocks={post.blocks} />
            </div>

            <footer className="grid gap-[var(--space-4)] rounded-[var(--radius-md)] bg-night p-[var(--space-6)] text-on-night">
              <p className="ar-mono m-0 text-lilac">Found this useful?</p>
              <p className="m-0 max-w-[36ch] text-[clamp(24px,2.6vw,32px)] font-medium leading-[1.1] tracking-[-0.02em]">
                Send it to someone building agents, then tell me what I got wrong.
              </p>
              <div className="ar-on-night flex flex-wrap items-center gap-[var(--space-3)] bg-transparent">
                <ShareBar title={shareTitle} dek={post.dek} url={url} compact />
              </div>
            </footer>
          </div>
        </div>
      </article>

      <Feedback slug={post.slug} concepts={concepts} />

      {/* Onward: two more posts, so finishing one isn't a dead end. */}
      <section aria-labelledby="onward-title" className="bg-paper">
        <div className="ar-container ar-section grid gap-[var(--space-6)]">
          <header className="flex flex-wrap items-end justify-between gap-[var(--space-4)]">
            <div className="grid gap-[var(--space-3)]">
              <p className="ar-mono ar-muted m-0">Keep reading</p>
              <h2
                id="onward-title"
                data-appear="flip"
                className="m-0 text-[clamp(40px,6vw,80px)] font-bold lowercase leading-[0.88] tracking-[-0.045em]"
              >
                more notes.
              </h2>
            </div>
            <Link href="/blog" className="ar-bracket">
              All posts
            </Link>
          </header>
          <ul className="m-0 grid list-none gap-[var(--space-4)] p-0 md:grid-cols-2" data-appear-group="rise">
            {onward.map(({ post: next, label }) => (
              <li key={next.slug} className="grid">
                <Link href={`/blog/${next.slug}`} className="ar-onward">
                  <span className="ar-mono ar-muted pr-12">
                    {label} · {shortDate.format(new Date(next.published))} · {next.readingMinutes} min read
                  </span>
                  <h3 className="ar-onward__title">
                    <DisplayText text={next.title} />.
                  </h3>
                  <p className="m-0 max-w-[52ch] text-[15px] leading-[1.45] text-ink-muted">{next.dek}</p>
                  <span className="ar-onward__arrow" aria-hidden="true">
                    <ArrowUpRight />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <ReadingProgress targetId="post-body" />
      <MotionInit />
    </>
  );
}
