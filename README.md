# DAY · DECK

A personal study platform. Browse day-by-day roadmaps, Salesforce user stories, reference guides and custom card decks in one fast viewer. Content lives in MongoDB and is managed through a built-in admin panel.

---

## What it does

**For everyone who visits**

- **Viewer**: sidebar, card and details side by side. Every card has its own link.
- **Study tools**: mark cards complete, bookmark them, flag them for review and write notes. "Continue studying" returns to the last card.
- **Side panels**: the card list and the details can be hidden with the buttons in the card header, and resized by dragging the line beside them (double-click to reset). The browser remembers it.
- **Plan ribbon**: all plans in one row. Drag it, use the mouse wheel or the arrows.
- **Code window**: the `</> Code` button opens [CodeDeck](https://codedeck-phi.vercel.app/) beside the card, to run Python and JavaScript. It keeps separate code for every card, in the visitor's browser. Which plans show it, and the language it starts in, is set in `lib/codeWindow.js`.
- **Search**: `Ctrl+K` searches every card in every plan. The sidebar filters the open plan by text, status, effort, type or difficulty.
- **Markdown and code**: cards support bold, italic, links, headings, lists, quotes, tables, `> [!NOTE]` callouts and code blocks with colors and a Copy button.
- **Dark and light theme**, and a layout for phones.

**For the admin** (`/admin`)

- Create, edit, reorder and delete plans, phases and cards. Move, duplicate and preview cards.
- **Import** a Markdown study guide as phases and cards.
- **Smart Paste** fills in one card from JSON, or from plain notes using Gemini.
- **Backup** downloads everything as one file, and restores from it.

### Keyboard shortcuts

| Key | Action |
|---|---|
| `←` `→` | Previous / next card |
| `C` | Complete |
| `B` | Bookmark |
| `R` | Review later |
| `N` | Write a note |
| `/` | Filter the open plan (search everywhere on the home page) |
| `Ctrl+K` | Search every plan |

---

## Tech stack

| Part | Choice |
|---|---|
| Framework | Next.js 15 (App Router), React 19 |
| Database | MongoDB Atlas |
| Login | NextAuth v4 (one admin account) |
| Styling | CSS Modules + CSS variables |
| Code colors | highlight.js |
| AI | Gemini (optional, Smart Paste only) |
| Hosting | Vercel |

---

## Deploy on Vercel

1. Push the repo to GitHub.
2. Import the project in [Vercel](https://vercel.com).
3. Add the environment variables below under **Settings → Environment Variables**.
4. In MongoDB Atlas, open **Network Access** and allow `0.0.0.0/0`, because Vercel has no fixed IP address.
5. Deploy. After that, every push to GitHub deploys by itself.

Each deploy runs the automatic tests and the code check first. If one fails, the deploy stops and the live site stays as it was. The home page is built during the deploy, so the build must be able to reach MongoDB.

### Environment variables

| Variable | Required | What it is |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `NEXTAUTH_SECRET` | Yes | Random secret for login sessions (`openssl rand -base64 32`) |
| `NEXTAUTH_URL` | Yes | Address of the site, e.g. `https://daydeck.vercel.app` |
| `ADMIN_USERNAME` | Yes | Admin username |
| `ADMIN_PASSWORD` | Yes | Admin password |
| `GEMINI_API_KEY` | No | Only for Smart Paste → Paste Text |
| `GEMINI_MODEL` | No | Defaults to `gemini-2.5-flash` |

Never commit these values. `.env.local` is ignored by git.

---

## Run it on your own computer (optional)

Needs Node.js 20.19 or newer.

```bash
npm install
cp .env.local.example .env.local   # then fill in the values
npm run dev
```

Open <http://localhost:3000>. It uses whichever database `MONGODB_URI` points to, so edits made here change the live content if that is the live database.

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm test` | Run the automatic tests (no database needed) |
| `npm run lint` | Check the code for mistakes |
| `npm run build` | Run the tests, then build for production |
| `npm start` | Start the production build |
| `npm run migrate` | Fill an empty database from old HTML files (see below) |

---

## Managing content

Everything happens in the admin panel. Changes show on the site right away; a page that is already open can take up to 30 seconds.

### Add a plan

1. **Plans → New Plan**: choose a title, slug (the address, `/plan/your-slug`), color and card type.
2. **Phases**: add the phases. Cards belong to a phase.
3. **Cards**: add cards by hand, with Smart Paste, or by importing a document.

The slug can be changed later. The card type cannot, because each type stores different fields.

| Card type | Made for |
|---|---|
| Day Plan | Day-by-day schedules: topics, practice, gains, sources |
| Stories | User stories with acceptance criteria |
| Reference | Documentation and concept cards |
| Flex | Free sections of text, lists, code and links. Best for imported documents |

The fields of each type are defined in `lib/cardSchema.js`.

### Import a document

In **Phases**, with a Flex plan selected, choose **↑ Import** and add a Markdown (`.md`) file.

- Headings such as `### Day 1 — Title`, `### Q1 — Title` or `### Project 1 — Title` become cards.
- The headings above them become phases.
- Bold labels such as `**Learn:**` become sections.

You see everything before it is saved. Importing the same document again adds only what is missing.

### Backup and restore

**↓ Backup** in the top bar downloads every plan, phase and card. Restoring **replaces all current content**, and downloads a copy of it first. Visitors' progress and notes are not part of a backup.

### The old HTML importer

`npm run migrate` was used once to create the first plans from HTML files in `migration-source/`. It refuses to run when the database already has plans. `npm run migrate -- --replace-everything` deletes **all** plans, phases and cards first, so download a backup before using it.

---

## Project structure

```
app/
  page.js, HomeView.js         Home page
  plan/[slug]/                 Plan viewer
  admin/                       Login and dashboard
  search-index/                Text used by Ctrl+K search
  api/
    plans, phases, cards       Create, read, update, delete
    cards/move                 Reorder cards or move them to another phase
    import                     Save an imported document
    export, restore            Backup
    parse-card                 Smart Paste (Gemini)
    auth                       Login
components/
  plan/                        Viewer: sidebar, card, details, Markdown, code
  shell/                       Top bar and search window
  admin/                       Admin panel
hooks/                         Data loading, saving, study progress, theme
lib/
  cardSchema.js                Card types and their fields
  validate.js                  Rules for everything the admin saves
  apiHelpers.js                Shared by all API routes: responses, login check
  data.js                      Reads plans for the public pages
  mongodb.js, indexes.js       Database connection and indexes
  parseDocument.js             Markdown document → phases and cards
  planImport.js                Compares a document with the existing plan
  smartCard.js                 Smart Paste: prompt and clean-up
  studyStore.js                Progress and notes in the browser
  codeWindow.js                Address of the code window and the plans that show it
  cardText.js                  Titles and searchable text of a card
styles/                        Theme colors, browser reset, code colors
tests/                         Automatic tests
scripts/migrate.js             The old HTML importer
middleware.js                  Sends visitors without a login away from the dashboard
```

---

## Good to know

**Caching.** Public pages come from Vercel's cache and refresh on every admin edit. Changes made directly in Atlas appear within about 5 minutes.

**Security**

- Every API route needs an admin login. Visitors only see the public pages.
- After 10 failed logins from one address, more attempts are blocked for up to 15 minutes. The count is kept in MongoDB, so it holds across all servers.
- Everything the admin saves is checked, and unknown fields are ignored.
- Links in cards only open `http`, `https` and `mailto` addresses.

**Limits**

- One admin account.
- Progress, bookmarks and notes are saved in each visitor's own browser. They do not sync between devices, and clearing the browser's data removes them.
- Vercel accepts uploads up to 4.5 MB. Backups are compressed before they are sent, so this leaves a lot of room.
