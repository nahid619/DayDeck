"use client";
// app/HomeView.js

import { useState }            from "react";
import { useRouter }           from "next/navigation";
import { CARD_TYPE_LABELS }    from "@/lib/cardSchema";
import useTheme                from "@/hooks/useTheme";
import useStudy                from "@/hooks/useStudy";
import SearchPalette           from "@/components/shell/SearchPalette";
import { ProgressBar }         from "@/components/plan/StudyBar";
import styles                  from "./home.module.css";

export default function HomeView({ plans, cardIds }) {
  const router = useRouter();
  const { theme, toggleTheme }      = useTheme();
  const [navigating, setNavigating] = useState(false);

  const [filter,     setFilter]     = useState("all");
  const [switched,   setSwitched]   = useState(false); // has a tab been used yet?
  const study                       = useStudy();

  const doneIn  = (plan) => (cardIds[plan.slug] || []).filter(id => study.done[id]).length;
  const started = (plan) => { const n = doneIn(plan); return n > 0 && n < plan.totalCards; };

  // The most recently opened card that still exists
  const resume = plans
    .map(plan => ({ plan, ...study.last[plan._id] }))
    .filter(l => l.card && cardIds[l.plan.slug]?.includes(l.card))
    .sort((a, b) => b.at - a.at)[0];

  const tabs = [
    { value: "all", label: "All" },
    ...(plans.some(started) ? [{ value: "started", label: "In progress" }] : []),
    ...Object.entries(CARD_TYPE_LABELS)
      .filter(([type]) => plans.some(p => p.cardType === type))
      .map(([value, label]) => ({ value, label })),
  ];
  const shown =
    filter === "started" && plans.some(started) ? plans.filter(started) :
    plans.some(p => p.cardType === filter)      ? plans.filter(p => p.cardType === filter) :
    plans;

  function open(href) {
    setNavigating(true);
    router.push(href);
  }

  const totalCards = plans.reduce((sum, p) => sum + (p.totalCards || 0), 0);

  return (
    <div className={styles.page} data-page="home">

      {/* ── Navigation loading overlay ── */}
      {navigating && (
        <div className={styles.navOverlay}>
          <div className={styles.navRing}>
            <div className={styles.navDot} />
          </div>
        </div>
      )}

      {/* ── Top Nav ── */}
      <header className={styles.nav}>
        <div className={styles.logo}>
          <span className={styles.logoDay}>DAY</span>
          <span className={styles.logoDot} />
          <span className={styles.logoDeck}>DECK</span>
        </div>
        <div className={styles.navRight}>
          <SearchPalette slashOpens />
          <span className={styles.statBadge}>{plans.length} Plans</span>
          <span className={styles.statBadge}>{totalCards} Cards</span>
          <button className={styles.themeBtn} onClick={toggleTheme}>
            {theme === "dark" ? "☀ Light" : "☾ Dark"}
          </button>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className={styles.hero}>
        <div className={styles.heroEyebrow}>Study Dashboard</div>
        <h1 className={styles.heroTitle}>
          Your Study<br />
          <span className={styles.heroAccent}>Command Center</span>
        </h1>
        <p className={styles.heroSub}>
          {totalCards} cards across {plans.length} structured learning plans.
          Pick a plan and start where you left off.
        </p>
        {resume && (
          <button className={styles.resume} onClick={() => open(`/plan/${resume.plan.slug}?card=${resume.card}`)}>
            <span className={styles.resumeLabel}>Continue studying →</span>
            <span className={styles.resumeCard}>{resume.plan.emoji} {resume.plan.title} · {resume.label}</span>
          </button>
        )}
      </section>

      {/* ── Filter tabs ── */}
      <div className={styles.tabs}>
        {tabs.map(t => (
          <button
            key={t.value}
            className={`${styles.tab} ${filter === t.value ? styles.tabOn : ""}`}
            aria-pressed={filter === t.value}
            onClick={() => { setFilter(t.value); setSwitched(true); }}
          >{t.label}</button>
        ))}
      </div>

      {/* ── Plan Grid ── */}
      {/* The key starts the grid fresh for each tab. Otherwise cards that are in both
          tabs would stay on screen while only the others animate in. */}
      <main className={styles.grid} key={filter}>
        {shown.map((plan, i) => (
          <PlanCard
            key={plan.slug}
            plan={plan}
            delay={switched ? 0 : i * 45}
            done={doneIn(plan)}
            onClick={() => open(`/plan/${plan.slug}`)}
          />
        ))}
      </main>

    </div>
  );
}

function PlanCard({ plan, delay, done, onClick }) {
  const label = CARD_TYPE_LABELS[plan.cardType] || plan.cardType;
  const color = plan.color || "var(--accent)";

  return (
    <button
      className={styles.card}
      onClick={onClick}
      style={{
        "--card-color": color,
        animationDelay: `${delay}ms`,
      }}
    >
      {/* Accent bar */}
      <div className={styles.cardBar} style={{ background: color }} />

      {/* Body */}
      <div className={styles.cardBody}>
        <div className={styles.cardTop}>
          <span className={styles.cardEmoji}>{plan.emoji}</span>
          {done > 0 && <div className={styles.cardProgress}><ProgressBar done={done} total={plan.totalCards} /></div>}
        </div>
        <div className={styles.cardTitle}>{plan.title}</div>
        <div className={styles.cardSub}>{plan.fullTitle}</div>
      </div>

      {/* Footer */}
      <div className={styles.cardFooter}>
        <span className={styles.typeBadge}>{label}</span>
        <span className={styles.cardCount}>{plan.totalCards || 0} cards →</span>
      </div>
    </button>
  );
}