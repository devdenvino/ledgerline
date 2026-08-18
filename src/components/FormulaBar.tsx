import * as React from "react";
import { CornerDownLeft } from "lucide-react";
import type { Spreadsheet } from "../hooks/useSpreadsheet";
import { Badge } from "./ui/badge";
import { cn } from "../lib/utils";

export function FormulaBar({ grid }: { grid: Spreadsheet }) {
  const f = grid.sel.f;
  const ref = grid.refOf(f);
  const raw = grid.editRawAt(f);
  const col = grid.columns[f.c];

  const [refDraft, setRefDraft] = React.useState(ref);
  const [fxDraft, setFxDraft] = React.useState(raw);

  React.useEffect(() => {
    setRefDraft(ref);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.r, f.c]);

  React.useEffect(() => {
    setFxDraft(raw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, f.r, f.c]);

  const goto = () => {
    if (refDraft.trim().toUpperCase() === ref) return;
    const ok = grid.gotoRef(refDraft);
    if (!ok) grid.notify("error", "Invalid reference", `“${refDraft}” — try something like C4`);
    else setRefDraft(grid.refOf(grid.sel.f));
  };

  const commitFx = () => {
    if (col.type === "formula") {
      grid.notify("info", "Calculated column", `${col.label} evaluates its formula — edit the source cells instead.`);
      setFxDraft(raw);
      return;
    }
    if (grid.editing) grid.cancelEdit();
    const ok = grid.commitAt(f, fxDraft);
    if (ok) setFxDraft(grid.editRawAt(f));
    else setFxDraft(raw);
  };

  return (
    <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-2.5 py-[5px]">
      <input
        value={refDraft}
        onChange={(e) => setRefDraft(e.target.value.toUpperCase())}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") goto();
          if (e.key === "Escape") setRefDraft(ref);
        }}
        onBlur={() => setRefDraft(ref)}
        aria-label="Cell reference (name box)"
        title="Type a reference like C4 and press Enter to jump"
        className={cn(
          "h-7 w-[72px] rounded-[4px] border border-border bg-surface text-center font-mono text-[12px] font-medium text-foreground outline-none transition-colors",
          "focus:border-primary focus:ring-2 focus:ring-ring/25"
        )}
      />
      <span className="h-5 w-px shrink-0 bg-border" />
      <span className="select-none px-0.5 font-mono text-[12px] font-semibold italic text-muted-foreground" title="Formula / value">
        fx
      </span>
      <div className="relative flex h-7 min-w-0 flex-1 items-center">
        <input
          value={fxDraft}
          onChange={(e) => setFxDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") commitFx();
            if (e.key === "Escape") setFxDraft(raw);
          }}
          onBlur={() => setFxDraft(raw)}
          spellCheck={false}
          aria-label="Cell contents"
          placeholder={visibleRowsEmpty(grid) ? "Select a cell to see its contents" : undefined}
          className={cn(
            "h-full w-full rounded-[4px] border border-border bg-surface px-2 font-mono text-[12.5px] text-foreground outline-none transition-colors",
            "placeholder:text-muted-foreground/50 focus:border-primary focus:ring-2 focus:ring-ring/25",
            col.type === "formula" && "text-primary"
          )}
        />
        {col.type === "formula" && (
          <span className="pointer-events-none absolute right-2 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-primary/70">
            computed
          </span>
        )}
      </div>
      <span className="hidden h-5 w-px shrink-0 bg-border sm:block" />
      <Badge variant="muted" className="hidden shrink-0 normal-case tracking-normal sm:inline-flex">
        {col.label} · {col.type}
      </Badge>
      <span className="hidden shrink-0 items-center gap-1 font-mono text-[10px] text-muted-foreground/80 md:flex" title="Press Enter in the fx field to commit">
        <CornerDownLeft className="h-3 w-3" /> commit
      </span>
    </div>
  );
}

function visibleRowsEmpty(grid: Spreadsheet): boolean {
  return grid.visibleRows.length === 0;
}
