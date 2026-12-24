// lib/codeWindow.js
// The code window: CodeDeck (runs JavaScript and Python in the browser) shown
// beside a card, to practise without leaving the page.

export const CODEDECK = "https://codedeck-phi.vercel.app";

// Plans that show the "Code" button, by slug (the last part of /plan/…), and the
// language CodeDeck should start in. null means: whatever was used last.
const CODE_PLANS = {
  "interview_codes":       null,
  "data-structures-guide": null,
  "nodejs":                "javascript",
  "python-40day":          "python",
  "python-projects":       "python",
};

export const hasCodeWindow = (plan) => Object.hasOwn(CODE_PLANS, plan.slug);

/** What CodeDeck needs to know. It keeps separate code for every card. */
export function codeWindowState(plan, card, title, theme) {
  const state = { card: card._id, title, theme };
  const lang  = CODE_PLANS[plan.slug];
  return lang ? { ...state, lang } : state;
}

export const codeWindowUrl = (state) => `${CODEDECK}/?${new URLSearchParams(state)}`;
