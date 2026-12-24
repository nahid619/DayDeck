// The order matters: later files override earlier ones
import "../styles/reset.css";
import "../styles/theme.css";
import "../styles/code.css";
import "./globals.css";

export const metadata = {
  title: "DayDeck — Study Planner",
  description: "Your personal structured study planner",
  icons: { icon: "/favicon.svg" },
};

// Runs before anything is painted, so a saved light theme never flashes dark.
// It covers every page, including /admin.
const APPLY_THEME = `try {
  document.documentElement.setAttribute("data-theme",
    localStorage.getItem("daydeck-theme") === "light" ? "light" : "dark");
} catch {}`;

export default function RootLayout({ children }) {
  return (
    // The script changes <html> before React loads, so React must accept that
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPLY_THEME }} />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
