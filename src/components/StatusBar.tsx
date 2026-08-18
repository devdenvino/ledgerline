import * as React from "react";
import { Plus } from "lucide-react";
import type { Spreadsheet } from "../hooks/useSpreadsheet";
import { cn } from "../lib/utils";

const statFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function StatusBar({ grid }: { grid: Spreadsheet }) {
  const { sel, selRect, isMulti, stats, savedAt, saveFlash } = grid;
  const col = grid.columns[sel.f.c];

  return (
    <footer className="shrink-0">
      {/* sheet tabs */}
      <div className="flex h-[32px] items-end gap-1 border-t border-chrome-3/70 bg-chrome-2 px-2 pt-[3px]">
        {grid.sheets.map((s) => {
          const active = s.id === grid.activeId;
          return (
            <button
              key={s.id}
              onClick={() => grid.switchSheet(s.id)}
              className={cn(
                "flex h-[25px] items-center gap-1.5 rounded-t-[6px] border-x border-t px-3 font-display text-[11.5px] font-semibold transition-all duration-150",
                active
                  ? "-mb-px border-border bg-background text-foreground shadow-sm"
                  : "border-transparent text-chrome-foreground/55 hover:bg-chrome-3/70 hover:text-chrome-foreground"
              )}
              title={`Switch to ${s.name}`}
            >
              <span className={cn("h-[6px] w-[6px] rounded-[2px]", active ? "bg-primary" : "bg-chrome-3")} />
              {s.name}
              <span className={cn("font-mono text-[9px] font-medium", active ? "text-muted-foreground" : "text-chrome-foreground/35")}>
                {s.rows.length}
              </span>
            </button>
          );
        })}
        <button
          onClick={grid.addSheet}
          className="mb-[3px] ml-0.5 flex h-[22px] w-[26px] items-center justify-center rounded-[4px] text-chrome-foreground/50 transition-colors hover:bg-chrome-3 hover:text-white"
          title="New sheet"
          aria-label="Add a new sheet"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* status line */}
      <div className="flex h-[26px] items-center justify-between gap-3 bg-chrome px-3 font-mono text-[10.5px] text-chrome-foreground/70">
        <div className="flex min-w-0 items-center gap-3">
          {isMulti ? (
            <>
              <span className="text-chrome-foreground/90">
                {grid.refOf({ r: selRect.r1, c: selRect.c1 })}:{grid.refOf({ r: selRect.r2, c: selRect.c2 })}
              </span>
              {stats.numCount > 0 && (
                <span>
                  Σ <b className="font-semibold text-primary-foreground">{statFmt.format(stats.sum)}</b>
                </span>
              )}
              {stats.avg !== null && (
                <span>
                  μ <b className="font-semibold text-primary-foreground">{statFmt.format(stats.avg)}</b>
                </span>
              )}
              <span>
                n <b className="font-semibold text-primary-foreground">{stats.count}</b>
              </span>
            </>
          ) : (
            <span className="truncate">
              <b className="font-semibold text-primary-foreground">{grid.refOf(sel.f)}</b>
              <span className="mx-1.5 text-chrome-foreground/35">·</span>
              {col.label}
              <span className="mx-1.5 text-chrome-foreground/35">·</span>
              {col.type}
              {grid.editing && (
                <>
                  <span className="mx-1.5 text-chrome-foreground/35">·</span>
                  <span className="text-warning">editing…</span>
                </>
              )}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {grid.filter.trim() && (
            <span className="text-warning">filter: “{grid.filter.trim()}”</span>
          )}
          {grid.sort && (
            <span>
              sort {grid.sort.dir === "asc" ? "↑" : "↓"} {grid.columns.find((c) => c.id === grid.sort?.colId)?.label}
            </span>
          )}
          <span>{grid.visibleRows.length} rows × {grid.columns.length} cols</span>
          <span className="flex items-center gap-1.5">
            <span key={saveFlash} className={cn("inline-block h-[7px] w-[7px] rounded-full", savedAt ? "save-pulse bg-primary" : "bg-warning")} />
            {savedAt
              ? `Saved ${new Date(savedAt).toLocaleTimeString([], { hour12: false })}`
              : "Saving…"}
          </span>
        </div>
      </div>
    </footer>
  );
}
