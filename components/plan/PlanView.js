"use client";
// components/plan/PlanView.js
// Fixes: auto-select first card (#23), URL persistence (#24), expanded search (#4).

import { useState, useMemo, useEffect, useRef } from "react";
import ErrorBoundary from "@/components/ErrorBoundary";
import { OPEN_CARD_EVENT, isTyping } from "@/components/shell/SearchPalette";
import useStudy      from "@/hooks/useStudy";
import { getStudy, setLast, toggle } from "@/lib/studyStore";
import { cardTitle, cardBadge, cardBody, searchWords, matchesAll } from "@/lib/cardText";
import Sidebar      from "./Sidebar";
import DayContent   from "./DayContent";
import DetailPanel  from "./DetailPanel";
import styles       from "./PlanView.module.css";

const NO_FILTERS = {};

// Card details offered as a dropdown when a plan has at least two different values
const DETAIL_FILTERS = [
  { key: "effort",     label: "Any effort" },
  { key: "dayType",    label: "Any type" },
  { key: "difficulty", label: "Any difficulty" },
  { key: "level",      label: "Any level" },
];

export default function PlanView({ plan, phases, cards }) {
  const [selectedCard,  setSelectedCard]  = useState(null);
  const [search,        setSearch]        = useState("");
  const [filters,       setFilters]       = useState(NO_FILTERS);
  const [sidebarOpen,   setSidebarOpen]   = useState(false);
  const study     = useStudy();
  const didInit   = useRef(false);
  const searchRef = useRef(null);

  // Build flat ordered card list
  const flatCards = useMemo(() => {
    const phaseOrder = {};
    phases.forEach((p, i) => { phaseOrder[p.phaseId] = i; });
    return [...cards].sort((a, b) => {
      const pa = phaseOrder[a.phase] ?? 99;
      const pb = phaseOrder[b.phase] ?? 99;
      if (pa !== pb) return pa - pb;
      return (a.order || 0) - (b.order || 0);
    });
  }, [cards, phases]);

  // Auto-select: ?card=… from the URL → where this visitor left off → first card.
  // Read here rather than on the server, so the page itself can be cached.
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    if (!flatCards.length) return;

    const byId = (id) => id && flatCards.find(c => c._id === id);
    const id   = new URLSearchParams(window.location.search).get("card");
    setSelectedCard(byId(id) || byId(getStudy().last[plan._id]?.card) || flatCards[0]);
  }, [flatCards, plan._id]);

  // Remember the open card for next time, and for "Continue studying"
  useEffect(() => {
    if (selectedCard) setLast(plan._id, selectedCard._id, cardTitle(selectedCard, plan.cardType));
  }, [selectedCard, plan._id, plan.cardType]);

  // Keep the selected card in the URL (#24). All cards are already loaded, so this
  // must not go through the router — that would download the whole plan again.
  function selectCard(card) {
    setSelectedCard(card);
    if (card) {
      const params = new URLSearchParams(window.location.search);
      params.set("card", card._id);
      window.history.replaceState(null, "", `?${params}`);
    }
  }

  // Search covers everything written on a card (#4), including Flex sections
  const searchText = useMemo(
    () => new Map(flatCards.map(c => [c._id, `${cardBadge(c)} ${cardTitle(c, plan.cardType)} ${cardBody(c)}`.toLowerCase()])),
    [flatCards, plan.cardType]
  );

  const filterOptions = useMemo(
    () => DETAIL_FILTERS
      .map(f => ({ ...f, values: [...new Set(flatCards.map(c => c[f.key]).filter(v => typeof v === "string" && v))] }))
      .filter(f => f.values.length > 1),
    [flatCards]
  );

  // null = nothing typed or chosen, show the plan as usual
  const filteredCards = useMemo(() => {
    const words = searchWords(search);
    const { status, ...details } = filters;
    const chosen = Object.entries(details).filter(([, v]) => v);
    if (!words.length && !status && !chosen.length) return null;

    return flatCards.filter(c =>
      matchesAll(searchText.get(c._id), words) &&
      chosen.every(([k, v]) => c[k] === v) &&
      (!status || (status === "todo" ? !study.done[c._id] : !!study[status][c._id]))
    );
  }, [search, filters, flatCards, searchText, study]);

  // Next/previous in the visible list, counted from the open card's place in the
  // plan. The open card itself may be hidden: under "To do" it goes once completed.
  function neighbor(dir) {
    const list = filteredCards || flatCards;
    const pos  = flatCards.indexOf(selectedCard);
    const near = dir > 0 ? list : [...list].reverse();
    return near.find(c => (flatCards.indexOf(c) - pos) * dir > 0);
  }

  function navigate(dir) {
    const next = neighbor(dir);
    if (next) selectCard(next);
  }

  // One listener for the whole visit; the ref gives it the current state
  const actions = useRef(null);
  actions.current = {
    ArrowLeft:  () => navigate(-1),
    ArrowRight: () => navigate(1),
    c: () => selectedCard && toggle("done", selectedCard._id),
    b: () => selectedCard && toggle("star", selectedCard._id),
    r: () => selectedCard && toggle("review", selectedCard._id),
    n: () => document.getElementById("card-note")?.focus(),
    "/": () => { setSidebarOpen(true); searchRef.current?.focus(); },
    openCard: (id) => {
      const card = flatCards.find(c => c._id === id);
      if (card) selectCard(card);
      else window.location.assign(`/plan/${plan.slug}?card=${id}`); // added since this page loaded
    },
  };

  useEffect(() => {
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat && e.key.length === 1) return;
      // Leave keys alone while typing, in a dialog, or when scrolling code sideways
      if (isTyping(e.target) || e.target.closest?.("pre") || document.querySelector("[role=dialog]")) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === "openCard" || !Object.hasOwn(actions.current, key)) return;
      e.preventDefault();
      actions.current[key]();
    }
    const onOpenCard = (e) => actions.current.openCard(e.detail);
    document.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_CARD_EVENT, onOpenCard);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_CARD_EVENT, onOpenCard);
    };
  }, []);

  return (
    <div className={styles.body}>
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div className={styles.sidebarBackdrop} onClick={() => setSidebarOpen(false)} />
      )}

      {/* Mobile sidebar open button */}
      <button
        className={styles.sidebarToggle}
        onClick={() => setSidebarOpen(true)}
        aria-label="Open sidebar"
      >
        ☰
      </button>

      <ErrorBoundary>
        <Sidebar
          plan={plan}
          phases={phases}
          cards={cards}
          selectedCard={selectedCard}
          onSelect={(card) => { selectCard(card); setSidebarOpen(false); }}
          search={search}
          onSearch={setSearch}
          searchRef={searchRef}
          filters={filters}
          onFilter={(key, value) => setFilters(f => ({ ...f, [key]: value }))}
          onClearFilters={() => { setSearch(""); setFilters(NO_FILTERS); }}
          filterOptions={filterOptions}
          filteredCards={filteredCards}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
      </ErrorBoundary>

      <ErrorBoundary>
        <DayContent
          plan={plan}
          phase={phases.find(p => p.phaseId === selectedCard?.phase)}
          card={selectedCard}
          onNavigate={navigate}
          hasPrev={!!selectedCard && !!neighbor(-1)}
          hasNext={!!selectedCard && !!neighbor(1)}
        />
      </ErrorBoundary>

      <ErrorBoundary>
        <DetailPanel
          plan={plan}
          phases={phases}
          cards={cards}
          selectedCard={selectedCard}
        />
      </ErrorBoundary>
    </div>
  );
}
