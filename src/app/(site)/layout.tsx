import { BackToTop } from "@/components/chrome/BackToTop";
import { Footer } from "@/components/chrome/Footer";
import { Header } from "@/components/chrome/Header";
import { Intro } from "@/components/chrome/Intro";
import { MotionRuntime } from "@/components/chrome/MotionRuntime";

/** Public site chrome: intro, nav, footer and smooth scroll. The admin app has its own layout. */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div data-cursor-area="">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[110] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
      >
        Skip to content
      </a>
      <Intro />
      <Header />
      <main id="main">{children}</main>
      <Footer />
      <BackToTop />
      <MotionRuntime />
    </div>
  );
}
