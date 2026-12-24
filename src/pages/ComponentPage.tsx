import * as React from "react";
import { Link, NavLink } from "react-router-dom";
import {
  ArrowUpRight,
  Check,
  Copy,
  Lock,
  MousePointer2,
  Plus,
  Redo2,
  Undo2,
} from "lucide-react";
import { useSpreadsheet } from "../hooks/useSpreadsheet";
import { Grid } from "../components/Grid";
import { FormulaBar } from "../components/FormulaBar";
import { useToast } from "../components/Toaster";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { ThemeToggleButton } from "../lib/theme";
import { SHORTCUTS } from "../lib/shortcuts";
import { evaluateFormula, makeDemoWorkbook, type DemoKind, type CellValue } from "../lib/sheet";
import { cn } from "../lib/utils";

/* ------------------------------ tiny utils ------------------------------ */

async function safeCopy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [inView, setInView] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -40px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ transitionDelay: `${delay}ms` }} className={cn("reveal", inView && "is-in", className)}>
      {children}
    </div>
  );
}

function CopyButton({ text, dark }: { text: string; dark?: boolean }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <button
      onClick={async () => {
        if (await safeCopy(text)) {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        }
      }}
      aria-label="Copy to clipboard"
      className={cn(
        "flex h-6 w-6 items-center justify-center rounded-[4px] transition-all duration-150 active:scale-90",
        dark ? "text-chrome-foreground/50 hover:bg-chrome-3 hover:text-chrome-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-[4px]"
    >
      <span
        className={cn(
          "relative h-[18px] w-[32px] rounded-full border transition-colors duration-200",
          checked ? "border-primary bg-primary" : "border-border bg-muted group-hover:border-muted-foreground/50"
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] h-[12px] w-[12px] rounded-full bg-surface shadow-sm transition-transform duration-200",
            checked ? "translate-x-[16px]" : "translate-x-[2px]"
          )}
        />
      </span>
      <span className={cn("font-sans text-[12px] transition-colors", checked ? "text-foreground" : "text-muted-foreground")}>{label}</span>
    </button>
  );
}

function Seg({ value, onChange, options }: { value: DemoKind; onChange: (v: DemoKind) => void; options: { v: DemoKind; label: string }[] }) {
  return (
    <div className="flex rounded-[6px] border border-border bg-muted p-[3px]">
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            "rounded-[4px] px-2.5 py-[5px] font-display text-[11.5px] font-semibold transition-all duration-150",
            value === o.v ? "border border-border bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ masthead ------------------------------ */

function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <span
      className="flex items-center justify-center rounded-[5px] bg-primary shadow-[inset_0_-2px_0_hsl(152_62%_18%)]"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 14 14" fill="none" aria-hidden>
        <rect x="1" y="1" width="12" height="12" rx="1" stroke="hsl(140 25% 98%)" strokeWidth="1.4" />
        <path d="M1 5.4h12M5.4 5.4V13M9.6 5.4V13" stroke="hsl(140 25% 98%)" strokeWidth="1.1" />
      </svg>
    </span>
  );
}

function Masthead() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-5 px-4 sm:px-6">
        <Link to="/component" className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-display text-[16px] font-bold tracking-tight text-foreground">Ledgerline</span>
          <Badge variant="default" className="mt-0.5">
            v1.4.2
          </Badge>
        </Link>
        <nav className="ml-2 flex items-center gap-1">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                "rounded-[5px] px-2.5 py-[5px] font-mono text-[11px] font-medium uppercase tracking-[0.12em] transition-colors duration-150",
                isActive ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )
            }
          >
            Workbench
          </NavLink>
          <NavLink
            to="/component"
            className={({ isActive }) =>
              cn(
                "rounded-[5px] px-2.5 py-[5px] font-mono text-[11px] font-medium uppercase tracking-[0.12em] transition-colors duration-150",
                isActive ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )
            }
          >
            Component
          </NavLink>
          <NavLink
            to="/sheet"
            className={({ isActive }) =>
              cn(
                "rounded-[5px] px-2.5 py-[5px] font-mono text-[11px] font-medium uppercase tracking-[0.12em] transition-colors duration-150",
                isActive ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )
            }
          >
            Long lists
          </NavLink>
        </nav>
        <div className="flex-1" />
        <ThemeToggleButton />
        <Link to="/" className="hidden sm:block">
          <Button size="sm" variant="accent">
            Open workbench <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
    </header>
  );
}

/* ------------------------------ playground ------------------------------ */

function MiniStatusStrip({ grid }: { grid: ReturnType<typeof useSpreadsheet> }) {
  const col = grid.columns[grid.sel.f.c];
  const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  return (
    <div className="flex h-[26px] items-center justify-between gap-3 border-t border-border bg-muted/60 px-3 font-mono text-[10.5px] text-muted-foreground">
      <span className="truncate">
        <b className="font-semibold text-foreground">{grid.refOf(grid.sel.f)}</b>
        <span className="mx-1.5 opacity-50">·</span>
        {col.label}
        <span className="mx-1.5 opacity-50">·</span>
        {col.type}
      </span>
      <span className="hidden shrink-0 sm:block">
        {grid.isMulti && grid.stats.numCount > 0
          ? `Σ ${fmt.format(grid.stats.sum)} · μ ${fmt.format(grid.stats.avg ?? 0)} · n ${grid.stats.count}`
          : "in-memory demo · edits reset on reload"}
      </span>
    </div>
  );
}

function DemoFrame({
  kind,
  editable,
  showFx,
  showStatus,
}: {
  kind: DemoKind;
  editable: boolean;
  showFx: boolean;
  showStatus: boolean;
}) {
  const grid = useSpreadsheet({ persist: false, seed: makeDemoWorkbook(kind) });
  const { notify } = useToast();
  const sheet = grid.sheets[0];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-xl shadow-chrome/20">
      {/* title bar */}
      <div className="flex h-9 items-center gap-2.5 bg-chrome px-3">
        <span className="flex items-center gap-1.5" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-[3px] border border-chrome-3 bg-chrome-2" />
          <span className="h-2.5 w-2.5 rounded-[3px] border border-chrome-3 bg-chrome-2" />
          <span className="h-2.5 w-2.5 rounded-[3px] border border-primary/40 bg-primary" />
        </span>
        <span className="font-mono text-[11.5px] text-chrome-foreground/80">demo.ledger</span>
        <span className="rounded-[3px] bg-chrome-3 px-1.5 py-0.5 font-mono text-[10px] text-chrome-foreground/70">
          {sheet.name} · {sheet.rows.length} rows
        </span>
        <div className="flex-1" />
        {!editable && (
          <span className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-warning">
            <Lock className="h-3 w-3" /> read-only
          </span>
        )}
        <Button variant="chromeGhost" size="iconSm" onClick={grid.undo} disabled={!grid.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
          <Undo2 className="h-3.5 w-3.5" />
        </Button>
        <Button variant="chromeGhost" size="iconSm" onClick={grid.redo} disabled={!grid.canRedo} aria-label="Redo" title="Redo (Ctrl+Y)">
          <Redo2 className="h-3.5 w-3.5" />
        </Button>
        <Button variant="chromeGhost" size="iconSm" onClick={grid.addRow} disabled={!editable} aria-label="Add row" title="Insert row">
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      {showFx && <FormulaBar grid={grid} />}

      <div className="relative">
        <div className={cn("h-[420px]", !editable && "pointer-events-none select-none")}>
          <Grid grid={grid} />
        </div>
        {!editable && (
          <button
            className="absolute inset-0 z-20 cursor-not-allowed"
            aria-label="Grid is read-only in this demo"
            onClick={() => notify("info", "Read-only prop is on", "Flip “editable” back on to edit cells")}
          />
        )}
      </div>

      {showStatus && <MiniStatusStrip grid={grid} />}
    </div>
  );
}

/* ------------------------------ ticker ------------------------------ */

const TICKER = [
  "arrows move",
  "shift extends",
  "F2 edits",
  "Enter commits down",
  "Tab commits right",
  "Esc cancels",
  "Del clears",
  "Space toggles",
  "Ctrl C / V clipboard",
  "Ctrl Z / Y history",
  "drag handle fills",
  "Ctrl S saves",
];

function Ticker() {
  const items = [...TICKER, ...TICKER];
  return (
    <div className="ticker-mask mt-16 overflow-hidden border-y border-chrome-3/60 bg-chrome">
      <div className="ticker-track flex w-max items-center gap-7 py-2.5">
        {items.map((t, i) => (
          <React.Fragment key={i}>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-chrome-foreground/55">{t}</span>
            <span className="h-1 w-1 rotate-45 bg-primary/70" aria-hidden />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ docs sections ------------------------------ */

function SectionHead({ no, title, sub }: { no: string; title: string; sub: string }) {
  return (
    <div className="mb-6 border-b border-border/70 pb-4">
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-[12px] font-semibold text-primary">{no}</span>
        <h2 className="font-display text-[26px] font-bold tracking-tight text-foreground">{title}</h2>
      </div>
      <p className="mt-1.5 max-w-[62ch] pl-[38px] text-[13.5px] leading-relaxed text-muted-foreground">{sub}</p>
    </div>
  );
}

function CodeFrame({ title, copy, children }: { title: string; copy: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-chrome-3/70 bg-chrome shadow-lg shadow-chrome/20">
      <div className="flex h-8 items-center justify-between border-b border-chrome-3/60 px-3">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-chrome-foreground/50">{title}</span>
        <CopyButton text={copy} dark />
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-[1.75] text-chrome-foreground/90">{children}</pre>
    </div>
  );
}

const Kw = ({ children }: { children: React.ReactNode }) => <span className="font-semibold text-[hsl(152_55%_55%)]">{children}</span>;
const Str = ({ children }: { children: React.ReactNode }) => <span className="text-[hsl(40_85%_62%)]">{children}</span>;
const Dim = ({ children }: { children: React.ReactNode }) => <span className="text-chrome-foreground/40">{children}</span>;

const USAGE_RAW = `import { Grid, useSpreadsheet } from "@ledgerline/react";

export function Inventory() {
  const grid = useSpreadsheet({ persist: true });

  return (
    <Grid
      grid={grid}
      onCommit={(pos, value) => sync(pos, value)}
      className="h-[480px] rounded-md border"
    />
  );
}`;

function InstallSection() {
  return (
    <section id="install">
      <SectionHead no="01" title="Install" sub="Primitives are copied into your project like shadcn/ui — you own the source. The headless state hook ships as a small dependency." />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <CodeFrame title="terminal" copy="npx ledgerline add grid">
          <Dim>$</Dim> npx ledgerline add grid{"\n"}
          <Dim># ✓ components/ui/grid.tsx{"\n"}# ✓ hooks/use-spreadsheet.ts</Dim>
        </CodeFrame>
        <CodeFrame title="Inventory.tsx" copy={USAGE_RAW}>
          <Kw>import</Kw> {"{ Grid, useSpreadsheet }"} <Kw>from</Kw> <Str>"@ledgerline/react"</Str>;{"\n\n"}
          <Kw>export function</Kw> Inventory() {"{"}{"\n"}
          {"  "}<Kw>const</Kw> grid = useSpreadsheet({"{ persist: "}
          <Str>true</Str>
          {" }"});{"\n\n"}
          {"  "}<Kw>return</Kw> ({"\n"}
          {"    "}&lt;<Kw>Grid</Kw>{"\n"}
          {"      "}grid={"{"}grid{"}"}{"\n"}
          {"      "}onCommit={"{"}(pos, value) {"=>"} sync(pos, value){"}"}{"\n"}
          {"      "}className=<Str>"h-[480px] rounded-md border"</Str>{"\n"}
          {"    "}/&gt;{"\n"}
          {"  "});{"\n"}
          {"}"}
        </CodeFrame>
      </div>
    </section>
  );
}

const PROPS: Array<[string, string, string, string]> = [
  ["grid", "Spreadsheet", "—", "State object from useSpreadsheet: selection, edits, undo/redo, formulas, clipboard."],
  ["persist", "boolean", "true", "Debounced (600 ms) autosave of every change to localStorage."],
  ["seed", "WorkbookFile", "sample", "Initial sheets and cells. Re-seeds on mount when persist is off."],
  ["onCommit", "(pos, value) => void", "—", "Fires after a cell validates; receives the parsed, typed value."],
  ["readOnly", "boolean", "false", "Locks editing. Navigation and range selection stay live."],
  ["showFormulaBar", "boolean", "true", "Name box + fx field above the grid."],
  ["showStatusBar", "boolean", "true", "Sheet tabs, Σ / μ / n stats and the save indicator."],
  ["className", "string", "—", "Forwarded to the root — set a height and the grid fills it."],
];

function ApiSection() {
  return (
    <section id="api">
      <SectionHead no="02" title="Live API" sub="Everything the component accepts. The props panel above the playground is wired to four of these — flip them and watch the frame respond." />
      <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="w-[150px] font-mono text-[10.5px] uppercase tracking-wider">Prop</TableHead>
              <TableHead className="w-[190px] font-mono text-[10.5px] uppercase tracking-wider">Type</TableHead>
              <TableHead className="w-[90px] font-mono text-[10.5px] uppercase tracking-wider">Default</TableHead>
              <TableHead className="font-mono text-[10.5px] uppercase tracking-wider">Description</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {PROPS.map(([name, type, def, desc]) => (
              <TableRow key={name}>
                <TableCell className="px-3 py-2 font-mono text-[12px] font-medium text-primary">{name}</TableCell>
                <TableCell className="px-3 py-2 font-mono text-[11.5px] text-muted-foreground">{type}</TableCell>
                <TableCell className="px-3 py-2 font-mono text-[11.5px] text-foreground/80">{def}</TableCell>
                <TableCell className="px-3 py-2 font-sans text-[12.5px] text-foreground/85">{desc}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
        <MousePointer2 className="h-3.5 w-3.5 text-primary" />
        <button
          onClick={() => document.getElementById("playground")?.scrollIntoView({ behavior: "smooth", block: "start" })}
          className="text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary"
        >
          editable, dataset, formulaBar, statusBar
        </button>
        are live in the playground above.
      </p>
    </section>
  );
}

function TypeSpecimen({
  type,
  raw,
  note,
  children,
}: {
  type: string;
  raw: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group rounded-md border border-border bg-surface p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <Badge variant="muted">{type}</Badge>
        <span className="truncate font-mono text-[10px] text-muted-foreground/80">raw: {raw}</span>
      </div>
      <div className="mt-2.5 rounded-[4px] border border-gridline bg-background px-2.5 py-[7px] font-mono text-[13px] text-foreground">
        {children}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{note}</p>
    </div>
  );
}

function TypesSection() {
  return (
    <section id="types">
      <SectionHead no="03" title="Column types" sub="Eight typed columns with parsing, formatting and dedicated editors. Formulas recompute the whole sheet on every commit." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TypeSpecimen type="text" raw='"V60 Ceramic"' note="Free-form strings, edited in place with Enter / Tab to commit.">
          V60 Ceramic
        </TypeSpecimen>
        <TypeSpecimen type="number" raw="1248" note="Grouped on display, typed input validated as a number.">
          <span className="block text-right tabular-nums">1,248</span>
        </TypeSpecimen>
        <TypeSpecimen type="currency" raw="11.4" note="Formatted through Intl.NumberFormat — USD by default.">
          <span className="block text-right tabular-nums">$11.40</span>
        </TypeSpecimen>
        <TypeSpecimen type="percent" raw="0.5221" note="Stored as a ratio, rendered as a percentage.">
          <span className="block text-right tabular-nums">52.21%</span>
        </TypeSpecimen>
        <TypeSpecimen type="date" raw="2026-04-12" note="ISO in storage, locale out — the editor uses a native picker.">
          Apr 12, 2026
        </TypeSpecimen>
        <TypeSpecimen type="select" raw='"In Stock"' note="Validated against an options list; searchable popover editor.">
          <span className="flex items-center gap-1.5">
            <span className="h-[7px] w-[7px] rounded-full bg-primary" />
            In Stock
          </span>
        </TypeSpecimen>
        <TypeSpecimen type="boolean" raw="true" note="One click or Space toggles; renders TRUE / FALSE for export.">
          <span className="flex justify-center">
            <span className="flex h-[15px] w-[15px] items-center justify-center rounded-[3px] border border-primary bg-primary">
              <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden>
                <path d="M1.5 5.5L4 8L8.5 2" stroke="hsl(140 25% 98%)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </span>
        </TypeSpecimen>
        <TypeSpecimen type="formula" raw="=(F2-E2)/F2" note="Recomputed live; errors surface as #DIV/0!, #REF!, #CYCLE!.">
          <span className="block text-right tabular-nums text-primary">52.2%</span>
        </TypeSpecimen>
      </div>
    </section>
  );
}

/* ------- interactive formula evaluator ------- */

const EVAL_TABLE: Array<Record<"A" | "B" | "C", string | number>> = [
  { A: "Item", B: "Qty", C: "Price" },
  { A: "V60 Dripper", B: 148, C: 24 },
  { A: "Paper Filters", B: 620, C: 6.5 },
  { A: "Stagg Kettle", B: 41, C: 149.5 },
];

const ERROR_MSG: Record<string, string> = {
  "#DIV/0!": "Division by zero — the divisor evaluated to 0.",
  "#REF!": "Reference out of range — this table only covers A1:C4.",
  "#VALUE!": "Non-numeric operand — text was used in arithmetic.",
  "#CYCLE!": "Circular reference — the expression refers to itself.",
  "#ERR": "Malformed expression — check operators and parentheses.",
};

function evalResolver(ref: string): CellValue | undefined {
  const m = ref.match(/^([A-C])([1-4])$/i);
  if (!m) return undefined;
  const row = EVAL_TABLE[Number(m[2]) - 1];
  if (!row) return undefined;
  const v = row[m[1].toUpperCase() as "A" | "B" | "C"];
  return v ?? null;
}

const PRESETS = ["=B2*C2", "=(C4-B4)/C4", "=B3/0", "=D9", "=A2+1"];

function FormulasSection() {
  const [expr, setExpr] = React.useState("=B2*C2");
  const body = expr.replace(/^=/, "").trim();
  const result = body ? evaluateFormula(body, evalResolver) : null;
  const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });

  return (
    <section id="formulas">
      <SectionHead no="04" title="Formulas" sub="A recursive-descent evaluator with cell references, operator precedence and parentheses. Type an expression against the range on the left — it parses on every keystroke." />
      <div className="grid gap-4 lg:grid-cols-2">
        {/* reference range */}
        <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">range A1:C4</span>
            <Badge variant="muted">read-only</Badge>
          </div>
          <div className="overflow-hidden rounded-[5px] border border-gridline">
            <div className="grid grid-cols-[34px_1fr_70px_86px] font-mono text-[12px]">
              <div className="border-b border-r border-gridline bg-muted/70 px-1 py-[5px] text-center text-[10px] leading-6 text-muted-foreground" />
              {["A", "B", "C"].map((l) => (
                <div key={l} className="border-b border-r border-gridline bg-muted/70 px-2 py-[5px] text-center font-semibold text-muted-foreground last:border-r-0">
                  {l}
                </div>
              ))}
              {EVAL_TABLE.map((row, i) => (
                <React.Fragment key={i}>
                  <div className="border-b border-r border-gridline bg-muted/70 px-1 py-[5px] text-center text-[10px] leading-6 text-muted-foreground last:border-b-0">
                    {i + 1}
                  </div>
                  <div className="truncate border-b border-r border-gridline px-2 py-[5px] last:border-b-0">{String(row.A)}</div>
                  <div className="border-b border-r border-gridline px-2 py-[5px] text-right tabular-nums last:border-b-0">{i === 0 ? String(row.B) : Number(row.B).toLocaleString()}</div>
                  <div className="border-b border-gridline px-2 py-[5px] text-right tabular-nums last:border-b-0">{i === 0 ? String(row.C) : `$${Number(row.C).toFixed(2)}`}</div>
                </React.Fragment>
              ))}
            </div>
          </div>
          <p className="mt-3 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
            References resolve against this range exactly like the grid resolves them against storage rows — <span className="text-primary">B2</span> is the Qty of row 2.
          </p>
        </div>

        {/* evaluator */}
        <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
          <label htmlFor="fx-eval" className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            expression
          </label>
          <div className="relative mt-2">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[14px] font-semibold text-primary">=</span>
            <input
              id="fx-eval"
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              spellCheck={false}
              className="h-10 w-full rounded-[6px] border border-border bg-background pl-8 pr-3 font-mono text-[14px] text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/25"
              placeholder="B2*C2"
            />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p}
                onClick={() => setExpr(p)}
                className={cn(
                  "rounded-[4px] border px-2 py-1 font-mono text-[11px] transition-all duration-150 active:scale-95",
                  expr === p
                    ? "border-primary/50 bg-primary-soft text-primary"
                    : "border-border bg-muted/50 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                )}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="mt-4 flex min-h-[88px] items-center rounded-[6px] border border-gridline bg-background px-4 py-3">
            {result === null ? (
              <span className="font-mono text-[12.5px] text-muted-foreground/70">Type an expression…</span>
            ) : result.ok ? (
              <div key={`${expr}-${result.value}`} className="pop-in flex w-full items-baseline justify-between gap-3">
                <span className="font-mono text-[26px] font-semibold tabular-nums text-primary">{fmt.format(result.value)}</span>
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  {expr} <span className="text-primary">ok</span>
                </span>
              </div>
            ) : (
              <div key={`${expr}-err`} className="pop-in flex w-full items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <Badge variant="danger">{result.code}</Badge>
                  <span className="font-sans text-[12.5px] text-foreground/85">{ERROR_MSG[result.code] ?? "Evaluation failed."}</span>
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function KeyboardSection() {
  return (
    <section id="keyboard">
      <SectionHead no="05" title="Keyboard" sub="The grid is keyboard-first: everything you can do with the mouse, you can do from the keys. Focus any cell and go." />
      <div className="grid gap-2 sm:grid-cols-2">
        {SHORTCUTS.map(([label, keys]) => (
          <div key={label} className="flex items-center justify-between gap-3 rounded-[5px] border border-border bg-surface px-3 py-2 shadow-sm transition-colors hover:border-primary/40">
            <span className="font-sans text-[12.5px] text-foreground/85">{label}</span>
            <span className="flex shrink-0 items-center gap-1">
              {keys.map((k, i) => (
                <React.Fragment key={k + i}>
                  {i > 0 && <span className="text-[10px] text-muted-foreground">+</span>}
                  <kbd>{k}</kbd>
                </React.Fragment>
              ))}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

const CHANGELOG: Array<{ v: string; date: string; notes: string[] }> = [
  { v: "1.4.2", date: "Feb 2026", notes: ["Docs playground with live props", "Dark mode across workbench and docs", "Column resize handles"] },
  { v: "1.3.0", date: "Jan 2026", notes: ["Drag-fill handle with formula shifting", "Sort cycling and row filtering", "Sheet tabs with per-sheet state"] },
  { v: "1.2.0", date: "Dec 2025", notes: ["Formula engine: refs, precedence, parentheses", "Error states #DIV/0! · #REF! · #CYCLE!", "fx bar and name box"] },
  { v: "1.1.0", date: "Nov 2025", notes: ["TSV copy/paste with auto row-grow", "Multi-range selection stats (Σ μ n)", "Undo / redo history (60 steps)"] },
  { v: "1.0.0", date: "Oct 2025", notes: ["Grid core: dense borders, inline editing", "Arrow / Tab / Enter navigation", "Debounced autosave to localStorage"] },
];

function ChangelogSection() {
  return (
    <section id="changelog">
      <SectionHead no="06" title="Changelog" sub="Released as primitives, versioned as a package. History so far:" />
      <ol className="relative ml-2 border-l border-border pl-6">
        {CHANGELOG.map((c, i) => (
          <li key={c.v} className={cn("relative pb-7", i === CHANGELOG.length - 1 && "pb-0")}>
            <span className={cn("absolute -left-[31px] top-1 h-2.5 w-2.5 rounded-full border-2 border-background", i === 0 ? "bg-primary" : "bg-muted-foreground/50")} />
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant={i === 0 ? "default" : "muted"}>v{c.v}</Badge>
              <span className="font-mono text-[11px] text-muted-foreground">{c.date}</span>
              {i === 0 && <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">latest</span>}
            </div>
            <ul className="mt-2 space-y-1">
              {c.notes.map((n) => (
                <li key={n} className="flex items-start gap-2 text-[13px] text-foreground/85">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rotate-45 bg-primary/70" />
                  {n}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ------------------------------ toc + page ------------------------------ */

const TOC: Array<[string, string]> = [
  ["install", "Install"],
  ["api", "Live API"],
  ["types", "Column types"],
  ["formulas", "Formulas"],
  ["keyboard", "Keyboard"],
  ["changelog", "Changelog"],
];

function Toc({ active }: { active: string }) {
  return (
    <nav className="sticky top-24 hidden lg:block">
      <p className="mb-3 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">On this page</p>
      <ul className="flex flex-col gap-0.5 border-l border-border">
        {TOC.map(([id, label], i) => (
          <li key={id}>
            <button
              onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className={cn(
                "-ml-px flex w-full items-baseline gap-2.5 border-l-2 py-[7px] pl-4 text-left text-[13px] transition-all duration-150",
                active === id
                  ? "border-primary font-medium text-primary"
                  : "border-transparent text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground"
              )}
            >
              <span className="font-mono text-[10px] opacity-60">0{i + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ComponentPage() {
  const [kind, setKind] = React.useState<DemoKind>("roasters");
  const [editable, setEditable] = React.useState(true);
  const [showFx, setShowFx] = React.useState(true);
  const [showStatus, setShowStatus] = React.useState(true);
  const [active, setActive] = React.useState("install");

  React.useEffect(() => {
    document.title = "Ledgerline — Grid Component";
  }, []);

  React.useEffect(() => {
    const onScroll = () => {
      let cur = TOC[0][0];
      for (const [id] of TOC) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < 170) cur = id;
      }
      setActive(cur);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen">
      <Masthead />

      {/* hero */}
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 pb-12 pt-12 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:pt-16">
        <div>
          <Reveal>
            <p className="flex items-center gap-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
              <span className="h-px w-6 bg-primary" /> component documentation
            </p>
            <h1 className="mt-4 font-display text-[42px] font-bold leading-[1.03] tracking-tight text-foreground sm:text-[54px]">
              A spreadsheet,
              <br />
              rendered like a{" "}
              <span className="relative inline-block">
                primitive
                <svg className="absolute -bottom-1.5 left-0 h-[10px] w-full" viewBox="0 0 220 12" fill="none" preserveAspectRatio="none" aria-hidden>
                  <path d="M3 9c44-6 140-6 214-3" stroke="hsl(var(--primary))" strokeWidth="3.5" strokeLinecap="round" />
                </svg>
              </span>
              .
            </h1>
            <p className="mt-5 max-w-[54ch] text-[15px] leading-relaxed text-muted-foreground">
              Ledgerline Grid is a dense, keyboard-first data grid built from shadcn/ui Table primitives — inline editing, live
              formulas, range fill, TSV copy/paste and autosave, driven by one headless state hook.
            </p>
          </Reveal>
          <Reveal delay={120}>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <span className="inline-flex h-9 items-center gap-2 rounded-[6px] bg-chrome pl-3.5 pr-1.5 font-mono text-[12.5px] text-chrome-foreground shadow-md shadow-chrome/25">
                <span className="text-primary">$</span> npx ledgerline add grid
                <CopyButton text="npx ledgerline add grid" dark />
              </span>
              <span className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
                <span>6.2 kB gzip</span>
                <span className="h-1 w-1 rotate-45 bg-primary/60" />
                <span>0 runtime deps</span>
                <span className="h-1 w-1 rotate-45 bg-primary/60" />
                <span>MIT</span>
              </span>
            </div>
            <p className="mt-5 flex items-center gap-2 text-[12.5px] font-medium text-primary">
              <MousePointer2 className="h-4 w-4" />
              The grid below is the real component — select cells, edit values, drag the fill handle, undo.
            </p>
          </Reveal>
        </div>

        {/* live props readout */}
        <Reveal delay={200}>
          <div className="rounded-lg border border-border bg-surface p-4 shadow-md shadow-chrome/10 lg:mt-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">rendering now</span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] text-primary">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" /> live
              </span>
            </div>
            <pre className="mt-3 overflow-x-auto font-mono text-[12.5px] leading-[1.85] text-foreground">
              <Dim>&lt;</Dim>
              <span className="font-semibold">Grid</span>
              {"\n  "}
              <span className="text-primary">dataset</span>=<Str>"{kind}"</Str>
              {"\n  "}
              {editable ? <span className="text-primary">editable</span> : <span className="text-warning">readOnly</span>}
              {showFx && (
                <>
                  {"\n  "}
                  <span className="text-primary">formulaBar</span>
                </>
              )}
              {showStatus && (
                <>
                  {"\n  "}
                  <span className="text-primary">statusBar</span>
                </>
              )}
              {"\n"}
              <Dim>/&gt;</Dim>
            </pre>
            <div className="mt-3 border-t border-border/70 pt-3">
              <p className="font-sans text-[11.5px] leading-relaxed text-muted-foreground">
                These props are bound to the playground below. This page and the workbench share one component — the workbench
                simply mounts it with <span className="font-mono text-[10.5px] text-primary">persist: true</span>.
              </p>
            </div>
          </div>
        </Reveal>
      </div>

      {/* playground — needs the shared state, so it lives here */}
      <section id="playground" className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <Reveal>
          <div className="mb-4 flex flex-wrap items-center gap-x-7 gap-y-3 rounded-lg border border-border bg-surface px-4 py-3 shadow-sm">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">props</span>
            <Seg
              value={kind}
              onChange={setKind}
              options={[
                { v: "roasters", label: "Roaster Stock" },
                { v: "tea", label: "Tea House" },
                { v: "empty", label: "Blank" },
              ]}
            />
            <Switch checked={editable} onChange={setEditable} label="editable" />
            <Switch checked={showFx} onChange={setShowFx} label="formula bar" />
            <Switch checked={showStatus} onChange={setShowStatus} label="status bar" />
            <div className="ml-auto hidden items-center gap-1.5 lg:flex">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground/70">try</span>
              <kbd>=D2*E2</kbd>
              <kbd>F2</kbd>
              <kbd>Ctrl Z</kbd>
              <kbd>Space</kbd>
            </div>
          </div>
        </Reveal>
        <Reveal delay={90}>
          <DemoFrame key={kind} kind={kind} editable={editable} showFx={showFx} showStatus={showStatus} />
        </Reveal>
      </section>

      <Ticker />

      {/* docs */}
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[210px_1fr]">
        <Toc active={active} />
        <div className="flex min-w-0 flex-col gap-16">
          <Reveal>
            <InstallSection />
          </Reveal>
          <Reveal>
            <ApiSection />
          </Reveal>
          <Reveal>
            <TypesSection />
          </Reveal>
          <Reveal>
            <FormulasSection />
          </Reveal>
          <Reveal>
            <KeyboardSection />
          </Reveal>
          <Reveal>
            <ChangelogSection />
          </Reveal>
        </div>
      </div>

      {/* footer */}
      <footer className="border-t border-border bg-surface/60">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-5 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark size={22} />
            <div>
              <p className="font-display text-[13.5px] font-bold text-foreground">Ledgerline</p>
              <p className="font-mono text-[10.5px] text-muted-foreground">shadcn/ui Table primitives · headless state · Tailwind v4</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden font-mono text-[10.5px] text-muted-foreground sm:block">theme + workbook persist locally</span>
            <Link to="/">
              <Button size="sm">
                Open the workbench <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

