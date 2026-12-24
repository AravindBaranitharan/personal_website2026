"use client";

import { useEffect, useState, type MouseEvent } from "react";

/**
 * Round "back to top" button, bottom right. The nav pill scrolls away with the hero, so on long pages this is the
 * quickest way back. It appears after a screen and a half of scrolling.
 * With Lenis running, Lenis' own anchor handling glides to the top (`#top` resolves to 0 on pages without that id);
 * without it (reduced motion) the browser's native #top jump is the instant, motion-free fallback.
 */
export function BackToTop() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      setShown(window.scrollY > window.innerHeight * 1.5);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    raf = requestAnimationFrame(check);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Lenis scrolls on this same click; skip the native jump so the glide isn't cut short, and keep the URL clean.
    if (document.documentElement.classList.contains("lenis")) event.preventDefault();
    // Send keyboard focus back to the top of the page along with the view.
    const main = document.getElementById("main");
    if (main) {
      main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    }
  };

  return (
    <a
      href="#top"
      className="ar-totop"
      data-shown={shown || undefined}
      aria-hidden={shown ? undefined : true}
      tabIndex={shown ? undefined : -1}
      onClick={onClick}
    >
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
      </svg>
      <span className="ar-sr">Back to top</span>
    </a>
  );
}
