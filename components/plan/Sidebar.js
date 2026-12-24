"use client";
// components/plan/Sidebar.js
// Fix #12: scroll active card into view on selection change.

import { useState, useEffect, useRef } from "react";
import { CARD_TYPES }                  from "@/lib/cardSchema";
import { getPhaseColor }               from "./DetailPanel";
import useStudy                        from "@/hooks/useStudy";
import { ProgressBar }                 from "./StudyBar";
import styles                          from "./Sidebar.module.css";

export default function Sidebar({
  plan, phases, cards,
  selectedCard, onSelect,
  search, onSearch, filteredCards,
  filters, onFilter, onClearFilters, filterOptions, searchRef,
  isOpen, onClose, collapsed,
}) {
  const study = useStudy();
  const [openPhases, setOpenPhases] = useState(() =>
    Object.fromEntries(phases.map(p => [p.phaseId, true]))
  );
  const activeRef    = useRef(null);
  const containerRef = useRef(null);

  // Reset open state when plan changes
  useEffect(() => {
    setOpenPhases(Object.fromEntries(phases.map(p => [p.phaseId, true])));
  }, [plan.slug]); // eslint-disable-line

  // Scroll active card into view when it changes (#12), or when the list opens again
  useEffect(() => {
    if (!activeRef.current || !containerRef.current) return;
    const container = containerRef.current;
    const el        = activeRef.current;
    const elTop     = el.offsetTop;
    const elBot     = elTop + el.offsetHeight;
    const conTop    = container.scrollTop;
    const conBot    = conTop + container.clientHeight;
    if (elTop < conTop + 40)        container.scrollTop = elTop - 40;
    else if (elBot > conBot - 40)   container.scrollTop = elBot - container.clientHeight + 40;
  }, [selectedCard?._id, collapsed]);

  function togglePhase(id) {
    setOpenPhases(prev => ({ ...prev, [id]: !prev[id] }));
  }

  const cardsByPhase = {};
  cards.forEach(c => {
    const key = c.phase || "default";
    if (!cardsByPhase[key]) cardsByPhase[key] = [];
    cardsByPhase[key].push(c);
  });

  const isSearching = !!filteredCards;
  const isDone      = (card) => !!study.done[card._id];

  return (
    <aside className={`${styles.sidebar} ${isOpen ? styles.sidebarOpen : ""} ${collapsed ? styles.collapsed : ""}`} ref={containerRef}>
      <div className={styles.searchRow}>
        <span className={styles.searchIcon}>⌕</span>
        <input
          type="text"
          ref={searchRef}
          aria-label="Filter this plan"
          onKeyDown={e => { if (e.key === "Escape") { onSearch(""); e.currentTarget.blur(); } }}
          className={styles.searchInput}
          placeholder="Filter this plan…"
          value={search}
          onChange={e => onSearch(e.target.value)}
        />
        {search && (
          <button className={styles.clearBtn} onClick={() => onSearch("")}>×</button>
        )}
        {/* Mobile close button */}
        <button className={styles.closeBtn} onClick={onClose} aria-label="Close sidebar">✕</button>
      </div>

      <div className={styles.planLabel}>{plan.title}</div>
      <div className={styles.progressRow}>
        <ProgressBar done={cards.filter(isDone).length} total={cards.length} />
      </div>

      <div className={styles.filters}>
        {STATUS_FILTERS.map(({ value, label }) => (
          <button
            key={value}
            className={`${styles.pill} ${filters.status === value ? styles.pillOn : ""}`}
            aria-pressed={filters.status === value}
            onClick={() => onFilter("status", filters.status === value ? "" : value)}
          >{label}</button>
        ))}
        {filterOptions.map(({ key, label, values }) => (
          <select
            key={key}
            className={`${styles.pill} ${filters[key] ? styles.pillOn : ""}`}
            value={filters[key] || ""}
            onChange={e => onFilter(key, e.target.value)}
            aria-label={label}
          >
            <option value="">{label}</option>
            {values.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        ))}
      </div>

      {isSearching ? (
        <div className={styles.searchResults}>
          <div className={styles.resultCount}>
            {filteredCards.length} of {cards.length} cards
            <button className={styles.clearAll} onClick={onClearFilters}>Show all</button>
          </div>
          {filteredCards.length === 0 ? (
            <div className={styles.noResults}>{search.trim() ? `No results for "${search}"` : "No cards match this filter"}</div>
          ) : (
            filteredCards.map(card => (
              <CardLink
                key={card._id}
                card={card}
                study={study}
                cardType={plan.cardType}
                isActive={selectedCard?._id === card._id}
                activeRef={selectedCard?._id === card._id ? activeRef : null}
                onClick={() => onSelect(card)}
              />
            ))
          )}
        </div>
      ) : (
        phases.map((phase, phaseIdx) => {
          const phaseCards = (cardsByPhase[phase.phaseId] || [])
            .sort((a, b) => (a.order || 0) - (b.order || 0));
          const isOpen = openPhases[phase.phaseId] !== false;
          const pc     = getPhaseColor(phaseIdx);

          return (
            <div key={phase.phaseId}>
              <button
                className={styles.phaseHdr}
                onClick={() => togglePhase(phase.phaseId)}
                style={{ borderLeftColor: pc.accent }}
              >
                <span className={`${styles.phaseArrow} ${isOpen ? styles.open : ""}`}>▶</span>
                <span className={styles.phaseLabel} style={{ color: pc.text }}>{phase.label}</span>
                <span
                  className={styles.phaseCount}
                  style={{ background: pc.bg, border: `1px solid ${pc.border}`, color: pc.text }}
                >
                  {phaseCards.some(isDone) ? `${phaseCards.filter(isDone).length}/${phaseCards.length}` : phaseCards.length}
                </span>
              </button>

              {isOpen && (
                <div>
                  {phaseCards.map(card => (
                    <CardLink
                      key={card._id}
                      card={card}
                      study={study}
                      cardType={plan.cardType}
                      isActive={selectedCard?._id === card._id}
                      activeRef={selectedCard?._id === card._id ? activeRef : null}
                      activeColor={pc.accent}
                      onClick={() => onSelect(card)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </aside>
  );
}

const STATUS_FILTERS = [
  { value: "todo",   label: "To do" },
  { value: "star",   label: "★ Bookmarked" },
  { value: "review", label: "↻ Review" },
  { value: "notes",  label: "✎ Notes" },
];

function CardLink({ card, study, cardType, isActive, activeRef, activeColor, onClick }) {
  const effortDotClass = {
    light:  styles.dotLight,
    normal: styles.dotNormal,
    heavy:  styles.dotHeavy,
  }[card.effort] || "";

  return (
    <button
      ref={isActive ? activeRef : null}
      className={`${styles.cardLink} ${isActive ? styles.cardLinkActive : ""}`}
      onClick={onClick}
      style={isActive ? { borderLeftColor: activeColor || "var(--accent)" } : {}}
    >
      <span className={styles.cardNum}>
        {cardType === CARD_TYPES.DAY_PLAN  && `${card.day || card.order}`}
        {cardType === CARD_TYPES.STORIES   && (card.storyId || card.order)}
        {cardType === CARD_TYPES.REFERENCE && (card.modNum || card.order || "#")}
        {cardType === CARD_TYPES.FLEX       && (card.badge || `Q${card.order ?? 1}`)}
      </span>
      <span className={styles.cardLabel}>
        {typeof card.topic === "string" ? card.topic
          : typeof card.title === "string" ? card.title
          : "Untitled"}
      </span>
      <span className={styles.marks}>
        {study.notes[card._id]  && <span title="Has a note">✎</span>}
        {study.review[card._id] && <span title="Review later">↻</span>}
        {study.star[card._id]   && <span title="Bookmarked">★</span>}
        {study.done[card._id]   && <span title="Completed">✓</span>}
      </span>
      {cardType === CARD_TYPES.DAY_PLAN && (
        <span className={`${styles.dot} ${effortDotClass}`} />
      )}
      {cardType === CARD_TYPES.STORIES && card.part && (
        <span className={styles.partBadge}>{String(card.part).toUpperCase()}</span>
      )}
    </button>
  );
}
