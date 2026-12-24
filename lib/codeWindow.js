// lib/codeWindow.js
// The code window: CodeDeck (runs JavaScript and Python in the browser) shown
// beside a card, to practise without leaving the page.

const CODEDECK = "https://codedeck-phi.vercel.app/";

// Plans that show the "Code" button, by slug (the last part of /plan/…), and the
// language CodeDeck should start in. null leaves that to CodeDeck.
const CODE_PLANS = {
  "interview_codes":       null,
  "data-structures-guide": null,
  "nodejs":                "javascript",
  "python-40day":          "python",
  "python-projects":       "python",
};

/** The address to open for a plan, or null when it has no code window. */
export function codeWindowUrl(plan) {
  if (!Object.hasOwn(CODE_PLANS, plan.slug)) return null;
  const lang = CODE_PLANS[plan.slug];
  return lang ? `${CODEDECK}?lang=${lang}` : CODEDECK;
}
