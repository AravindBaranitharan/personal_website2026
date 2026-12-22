import Link from "next/link";
import { DisplayText } from "@/components/blog/PostBody";
import { BackToTop } from "@/components/chrome/BackToTop";
import { Footer } from "@/components/chrome/Footer";
import { Header } from "@/components/chrome/Header";
import { MotionInit } from "@/components/chrome/MotionInit";
import { MotionRuntime } from "@/components/chrome/MotionRuntime";
import { sortedPosts } from "@/content/blog";
import { projects } from "@/content/site";

export default function NotFound() {
  // Unmatched URLs render here inside the bare root layout, so this page brings its own site chrome.
  const latest = sortedPosts().slice(0, 3);
  const featured = projects.filter((p) => p.featured);

  return (
    <div data-cursor-area="">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[110] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
      >
        Skip to content
      </a>
      <Header />
      <main id="main">
        <section className="ar-wash">
          <div className="ar-container grid min-h-[80svh] content-center gap-[var(--space-5)] pt-32 pb-[var(--space-9)]">
            <span className="ar-mono ar-muted">404 / Not found</span>
            <h1 className="m-0 text-[clamp(64px,12vw,180px)] font-extrabold leading-[0.84] tracking-[-0.055em]" data-appear="flip">
              lost the loop.
            </h1>
            <p className="m-0 max-w-[44ch] text-lg leading-[25px] text-ink-2">
              This page doesn&apos;t exist, or it moved. The work and the writing are still right where you left them.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link className="ar-btn ar-btn--primary" href="/">
                Back home
              </Link>
              <Link className="ar-btn ar-btn--secondary" href="/#work">
                See the work
              </Link>
              <Link className="ar-btn ar-btn--secondary" href="/blog">
                Read the blog
              </Link>
            </div>
          </div>
        </section>

        {/* Somewhere useful to land instead of a dead end. */}
        <section aria-label="Popular pages" className="bg-paper">
          <div className="ar-container ar-section grid gap-[var(--space-8)] md:grid-cols-2 md:gap-[var(--space-7)]">
            <div className="grid content-start gap-[var(--space-4)]">
              <h2 className="ar-mono ar-muted m-0">Fresh from the blog</h2>
              <ul className="ar-index">
                {latest.map((post) => (
                  <li key={post.slug}>
                    <Link href={`/blog/${post.slug}`} className="ar-row ar-row--compact">
                      <span className="ar-row__title not-italic lowercase">
                        <DisplayText text={post.title} />.
                      </span>
                      <span className="ar-row__meta">{post.readingMinutes} min read</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid content-start gap-[var(--space-4)]">
              <h2 className="ar-mono ar-muted m-0">Selected work</h2>
              <ul className="ar-index">
                {featured.map((project) => (
                  <li key={project.slug}>
                    <Link href={`/work/${project.slug}`} className="ar-row ar-row--compact">
                      <span className="ar-row__title not-italic lowercase">{project.title}.</span>
                      <span className="ar-row__meta">{project.year}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
        <MotionInit />
      </main>
      <Footer />
      <BackToTop />
      <MotionRuntime />
    </div>
  );
}
