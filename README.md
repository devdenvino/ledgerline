# Ledgerline

## The package: `@devdenvino/ledgerline`

A sheet view for long lists in your own app: every row on one scrolling sheet, Excel-style header
filters and sorting, keyboard navigation, copy to Excel, and editing in the cell. It has no
dependencies besides React 18 or later. (The workbench described further down is a demo app in this
repository and is not part of the package.) Try it at `/#/sheet`.

```tsx
import { TableSheet, type TableSheetColumn } from "@devdenvino/ledgerline";

const columns: TableSheetColumn<Member>[] = [
  { id: "name", label: "Name", width: 200, text: (m) => m.name },
  { id: "hours", label: "Hours", numeric: true, text: (m) => String(m.hours) },
  {
    id: "mentor",
    label: "Mentor",
    text: (m) => m.mentor?.name ?? "",
    editLabel: "Choose mentor",
    edit: (m) => ({
      kind: "list",
      value: m.mentor?.id ?? "",
      load: async (query, signal) => [{ label: "Suggested", options: await findMentors(m, query, signal) }],
      commit: (option) => saveMentor(m.id, option.value),
    }),
  },
];

<TableSheet table={table} columns={columns} label="Members" storageKey="members" exportName="members" />;
```

```css
@import "@devdenvino/ledgerline/styles.css";
```

- `TableSheet` takes a TanStack Table v8 instance and follows its search, filters, sorting, column
  visibility and (with `selectable`) row selection. Give the table a `getRowId`.
- `DataSheet` is the same sheet for a plain array of rows.
- Keep `columns` stable (module level or `useMemo`), or every key press redraws all visible rows.
- Colours come from shadcn's `--card`, `--border`, `--primary` and so on. Set `--ll-*` on `:root` to
  override them; the popups are attached to the page body, so a narrower scope does not reach them.

### Editing

`edit(row)` returns an editor, or `null` to leave that cell read-only.

| Editor | Use |
| --- | --- |
| `{ kind: "text", value, commit, check?, clean? }` | Typed text. `check` returns what is wrong, or null. |
| `{ kind: "list", value, load, commit }` | A searchable list. `load("")` gives the first choices, e.g. suggestions. Options can carry a `badge` and a `detail` line. |

- `commit` returns a promise. Resolve it once the row holds the new value; reject it with an `Error` to
  put the old value back and show the message.
- An edit always goes to the row it was opened on, even when the list is sorted or refreshed meanwhile.
- Nothing in a list is highlighted until the user types or moves, so pressing Enter twice changes nothing.
- The sheet does not check permissions. Your server must.
- There is no paste, fill or delete.

### Header filters

Every column has a sort and filter menu, except `widget` columns and those with `filterable: false`. Use
`filterValues` for cells that hold several values. With a `storageKey`, filters are kept per page until
the browser tab closes.

To offer another view of the same rows, such as a paged table, hold the filters in the page:

```tsx
const state = useSheetState("members");
<TableSheet state={state} … />                                    // the sheet
const rows = arrangeRows(members, columns, state, (m) => m.id);   // what the other view should show
<SheetStateBar state={state} columns={columns} />                 // chips that say so, and remove them
```

### Keys

| Keys | Action |
| --- | --- |
| Arrows, with Shift / Ctrl | Move, extend the selection / jump to the next filled or empty cell |
| Enter, F2, double-click | Edit or open the cell |
| Ctrl+Enter | Open a cell that Enter edits |
| Typing | Edit, or in a read-only column jump to the row that starts with it |
| Alt+↓ | Sort and filter menu |
| Ctrl+Z | Undo your last edit, unless someone changed the cell since |
| Space | Tick the selected rows |
| Shift+Space, Ctrl+Space, Ctrl+A | Select the row, the column, everything |
| Ctrl+C | Copy for Excel |
| Ctrl+F | The page's search box, when `onFind` is set |

### Using it before it is published

Pack it into the app, which then installs anywhere, including CI and Docker:

```sh
npm install && npm run build
npm pack --pack-destination ../your-app/vendor
```

```json
"@devdenvino/ledgerline": "file:vendor/devdenvino-ledgerline-0.1.0.tgz"
```

Pack and install again after each change. If the app keeps `pnpm.overrides` in its `package.json`, use
pnpm 10 for that (`npx pnpm@10 install --no-frozen-lockfile`): pnpm 11 ignores them there and removes
them from the lockfile.

### Releasing

1. Set `version` in `package.json` and commit.
2. The first version is published by hand: `npm publish`. Then add this repository and `publish.yml` as
   the trusted publisher on npmjs.com.
3. Later versions: push a tag that matches the version, e.g. `v0.1.1`.

## The workbench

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
npm run build:site # the demo site → site/
npm run build      # the package → dist/
npm test           # unit tests
npm run typecheck  # tsc --noEmit
```

Built with React 19, TypeScript, Vite 6, Tailwind CSS v4, Radix UI primitives, and lucide icons.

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

The workflow builds with `vite build --base=./ --outDir site` so asset URLs are relative and work under the
`/<repo>/` path; the app uses `HashRouter`, so client-side routes work on Pages with no 404 config.
Even without the flag, the boot script self-heals absolute asset URLs by retrying them as relative.

## Project layout

```
src/
├── App.tsx                  # router: / → Workbench, /component → docs, /sheet → long lists
├── grid/                    # the published package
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
