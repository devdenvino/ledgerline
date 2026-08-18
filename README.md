# Ledgerline — spreadsheet workbench

An Excel-style, dense-bordered data grid built from **shadcn/ui Table primitives**, driven by one
**headless state hook** — inline editing, live formulas, keyboard-first navigation, and autosave,
wrapped in a two-page app: the full workbench and a component-documentation page that embeds the
grid as a live playground.

## Two surfaces

| Route | What it is |
| --- | --- |
| `/#/` | **Workbench** — full-screen ledger with formula bar, toolbar, sheet tabs, status line |
| `/#/component` | **Component docs** — live playground with a props panel, API table, type specimens, interactive formula evaluator, changelog |

Both share the same grid. The workbench mounts it with `persist: true`; the docs playground runs
disposable demo datasets (`persist: false`) so playing never touches your saved workbook.

## Features

- **Inline editing** — click to select; `F2`, double-click, `Space`, or just type to edit. Type-aware
  editors for text, number, currency, percent, ISO date (native picker), select (searchable popover),
  and one-click checkboxes.
- **Real formula engine** — recursive-descent parser with refs (`=D2*E2`), precedence, parentheses,
  and live error states: `#DIV/0!`, `#REF!`, `#VALUE!`, `#CYCLE!`. Computed columns recalculate on
  every commit.
- **Keyboard-first** — arrows, `Tab`/`Shift+Tab`, `Enter`/`Shift+Enter`, `Home`/`End`,
  `Ctrl+Home/End`, `PageUp/Down`, `Shift+arrows` ranges, `Ctrl+A`, `Del` to clear, `Ctrl+C/V`
  (TSV — round-trips with Excel), `Ctrl+Z/Y` undo/redo, `Ctrl+S` save.
- **Excel-style fill handle** — drag the corner square; formulas shift as they fill.
- **Sheet tooling** — sort cycling per column, row filtering, column resize handles, insert/delete
  rows, multi-sheet tabs, CSV export, name box (`C4` + Enter to jump), fx bar.
- **State that survives** — debounced autosave to `localStorage` with a live "Saved HH:MM:SS"
  indicator; 60-step undo history; light/dark theme persisted (system preference detected, no flash).
- **Honest states** — empty sheet, no-filter-match, read-only overlay, clipboard-denied, and an
  error boundary that reports instead of going blank.

## Quick start

```bash
npm install
npm run dev        # local dev server
npm run build      # production build → dist/
npm run typecheck  # tsc --noEmit
```

Built with React 18, TypeScript, Vite 6, Tailwind CSS v4, Radix UI primitives, and lucide icons.

## Publish to GitHub

```bash
git init
git add .
git commit -m "Ledgerline v1.4.2"
git branch -M main
git remote add origin git@github.com:<you>/ledgerline.git
git push -u origin main
```

### GitHub Pages (automatic)

A workflow at `.github/workflows/deploy-pages.yml` builds and deploys on every push to `main`:

1. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push — the site lands at `https://<you>.github.io/ledgerline/`.

The workflow builds with `vite build --base=./` so asset URLs are relative and work under the
`/<repo>/` path; the app uses `HashRouter`, so client-side routes work on Pages with no 404 config.
Even without the flag, the boot script self-heals absolute asset URLs by retrying them as relative.

## Project layout

```
src/
├── App.tsx                  # router: / → Workbench, /component → docs, ErrorBoundary
├── lib/
│   ├── sheet.ts             # model: columns, sample/demo data, formula engine, formats, storage
│   ├── theme.tsx            # ThemeProvider + animated toggle (localStorage + pre-paint script)
│   ├── shortcuts.ts         # keyboard reference shared by both pages
│   └── utils.ts             # cn()
├── hooks/
│   └── useSpreadsheet.ts    # headless state: selection, editing, undo/redo, clipboard, autosave
├── components/
│   ├── Grid.tsx             # the dense bordered table: sticky headers, fill, resize, editors
│   ├── FormulaBar.tsx       # name box + fx field
│   ├── Toolbar.tsx          # dark chrome command bar
│   ├── StatusBar.tsx        # sheet tabs + Σ/μ/n stats + save indicator
│   ├── Toaster.tsx          # inline toast system
│   ├── ErrorBoundary.tsx    # diagnostic crash screen
│   └── ui/                  # shadcn primitives: table, button, input, badge, dialog, dropdown
└── pages/
    ├── Workbench.tsx        # the full-screen app
    └── ComponentPage.tsx    # docs + live embedded playground
```

## Storage keys

| Key | Contents |
| --- | --- |
| `ledgerline.workbook.v1` | sheets, cells, column widths, active sheet |
| `ledgerline.theme` | `light` \| `dark` |

## License

MIT — see [LICENSE](LICENSE).
