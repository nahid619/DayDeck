"use client";
// components/shell/TopNav.js

import { useCallback, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter }                                   from "next/navigation";
import Link                                            from "next/link";
import useTheme                                        from "@/hooks/useTheme";
import SearchPalette                                   from "./SearchPalette";
import styles from "./TopNav.module.css";

// Tab labels usually start with the emoji already; don't show it twice
const showEmoji = (plan) => plan?.emoji && !(plan.tabLabel || "").startsWith(plan.emoji);

export default function TopNav({ allPlans, currentSlug }) {
  const router          = useRouter();
  const ribbonRef       = useRef(null);
  const draggedRef      = useRef(false);
  const [edges, setEdges]           = useState({ left: false, right: false }); // more tabs on that side?
  const [dragging, setDragging]     = useState(false);
  const { theme, toggleTheme }      = useTheme();
  const [isPending, startTransition] = useTransition();
  const [menuOpen,  setMenuOpen]    = useState(false);

  const updateEdges = useCallback(() => {
    const el = ribbonRef.current;
    const left  = el.scrollLeft > 1;
    const right = el.scrollLeft < el.scrollWidth - el.clientWidth - 1;
    setEdges(e => e.left === left && e.right === right ? e : { left, right });
  }, []);

  useLayoutEffect(() => {
    updateEdges();
    const ro = new ResizeObserver(updateEdges);
    ro.observe(ribbonRef.current);
    return () => ro.disconnect();
  }, [updateEdges, allPlans]);

  // Bring the open plan into view, but leave the ribbon alone if it already is
  useLayoutEffect(() => {
    const el  = ribbonRef.current;
    const tab = el.querySelector(`[data-slug="${currentSlug}"]`);
    if (!tab) return;
    const start = tab.offsetLeft, end = start + tab.offsetWidth;
    if (start < el.scrollLeft)                      el.scrollLeft = start - 40;
    else if (end > el.scrollLeft + el.clientWidth)  el.scrollLeft = end - el.clientWidth + 40;
  }, [currentSlug]);

  function scrollTabs(dir) {
    const el = ribbonRef.current;
    el.scrollBy({ left: dir * el.clientWidth * 0.6, behavior: "smooth" });
  }

  // Drag with the mouse. Fingers already scroll the ribbon without any code.
  function startDrag(e) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el   = ribbonRef.current;
    const x    = e.clientX;
    const from = el.scrollLeft;
    draggedRef.current = false;

    function move(ev) {
      if (!ev.buttons) return stop(); // released outside the window
      if (!draggedRef.current && Math.abs(ev.clientX - x) < 6) return; // still a click
      draggedRef.current = true;
      setDragging(true);
      el.scrollLeft = from - (ev.clientX - x);
    }
    function stop() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      setDragging(false);
      setTimeout(() => { draggedRef.current = false; }); // after the click that follows
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  // Letting go after a drag must not open the plan under the mouse
  function ignoreClickAfterDrag(e) {
    if (draggedRef.current) { e.preventDefault(); e.stopPropagation(); }
  }

  // An ordinary mouse wheel moves the ribbon sideways
  function wheel(e) {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) ribbonRef.current.scrollLeft += e.deltaY;
  }

  function handleTabClick(slug) {
    if (slug === currentSlug) return;
    setMenuOpen(false);
    startTransition(() => {
      router.push(`/plan/${slug}`);
    });
  }

  const totalCards   = allPlans.reduce((s, p) => s + (p.totalCards || 0), 0);
  const currentPlan  = allPlans.find(p => p.slug === currentSlug);

  return (
    <>
      {/* ── Full-screen pulse overlay while navigating ── */}
      {isPending && (
        <div className={styles.loadingOverlay}>
          <div className={styles.loadingRing}>
            <div className={styles.loadingDot} />
          </div>
        </div>
      )}

      <header className={styles.header}>

        {/* ── Row 1 ── */}
        <div className={styles.row1}>
          <Link href="/" className={styles.logo}>
            <span className={styles.logoDay}>Day</span>
            <span className={styles.logoDot} />
            <span className={styles.logoDeck}>Deck</span>
          </Link>

          <div className={styles.r1Right}>
            <SearchPalette />
            <span className={`${styles.badge} ${styles.badgeGreen}`}>
              {allPlans.length} Plans
            </span>
            <span className={styles.badge}>{totalCards} Cards</span>
            <button className={styles.themeBtn} onClick={toggleTheme}>
              {theme === "dark" ? "☀ Light" : "☾ Dark"}
            </button>
          </div>
        </div>

        {/* ── Row 2 — tabs (desktop) + hamburger (mobile) ── */}
        <div className={styles.row2}>

          {/* Desktop tab track */}
          <div className={styles.tabsDesktop}>
            <button
              className={styles.arr}
              onClick={() => scrollTabs(-1)}
              disabled={!edges.left}
              aria-label="Scroll tabs left"
            >‹</button>

            <div
              className={`${styles.ribbon} ${dragging ? styles.ribbonDragging : ""}`}
              ref={ribbonRef}
              onScroll={updateEdges}
              onWheel={wheel}
              onPointerDown={startDrag}
              onClickCapture={ignoreClickAfterDrag}
            >
              {allPlans.map(plan => (
                <button
                  key={plan.slug}
                  data-slug={plan.slug}
                  className={`${styles.tabBtn} ${plan.slug === currentSlug ? styles.tabActive : ""} ${isPending ? styles.tabPending : ""}`}
                  onClick={() => handleTabClick(plan.slug)}
                >
                  {plan.tabLabel || plan.title}
                </button>
              ))}
            </div>

            <button
              className={`${styles.arr} ${styles.arrRight}`}
              onClick={() => scrollTabs(1)}
              disabled={!edges.right}
              aria-label="Scroll tabs right"
            >›</button>
          </div>

          {/* Mobile: current plan label + hamburger */}
          <div className={styles.tabsMobile}>
            <span className={styles.currentLabel}>
              {showEmoji(currentPlan) && <span>{currentPlan.emoji}</span>}
              {currentPlan?.tabLabel || currentPlan?.title || "Plans"}
            </span>
            <button
              className={`${styles.hamburger} ${menuOpen ? styles.hamburgerOpen : ""}`}
              onClick={() => setMenuOpen(o => !o)}
              aria-label="Toggle navigation"
            >
              <span className={styles.hamLine} />
              <span className={styles.hamLine} />
              <span className={styles.hamLine} />
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        {menuOpen && (
          <>
            <div className={styles.menuBackdrop} onClick={() => setMenuOpen(false)} />
            <nav className={styles.menuDropdown}>
              {allPlans.map(plan => (
                <button
                  key={plan.slug}
                  className={`${styles.menuItem} ${plan.slug === currentSlug ? styles.menuItemActive : ""}`}
                  onClick={() => handleTabClick(plan.slug)}
                >
                  {showEmoji(plan) && <span className={styles.menuEmoji}>{plan.emoji}</span>}
                  <span className={styles.menuLabel}>{plan.tabLabel || plan.title}</span>
                  {plan.slug === currentSlug && <span className={styles.menuCheck}>✓</span>}
                </button>
              ))}
            </nav>
          </>
        )}

      </header>
    </>
  );
}
