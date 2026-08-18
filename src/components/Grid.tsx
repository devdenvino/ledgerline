import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, ChevronDown, FilterX, Plus, Trash2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { Button } from "./ui/button";
import { cn } from "../lib/utils";
import type { Spreadsheet, Pos, Rect } from "../hooks/useSpreadsheet";
import { normRect, inRect, refOf } from "../hooks/useSpreadsheet";
import type { ColumnDef, CellValue } from "../lib/sheet";

const GUTTER_W = 46;
const LETTER_H = 22;
const LABEL_H = 30;

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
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

async function readClipboard(): Promise<string | null> {
  try {
    if (navigator.clipboard?.readText) return await navigator.clipboard.readText();
  } catch {
    /* clipboard permission denied */
  }
  return null;
}

const TYPE_GLYPH: Record<string, string> = {
  text: "abc",
  number: "123",
  currency: "$",
  percent: "%",
  date: "mdy",
  select: "≡",
  boolean: "✓",
  formula: "fx",
};

const STATUS_DOT: Record<string, string> = {
  "In Stock": "bg-primary",
  "Low Stock": "bg-warning",
  "Out of Stock": "bg-danger",
};

export function Grid({ grid }: { grid: Spreadsheet }) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const editorCommitRef = React.useRef<(() => void) | null>(null);
  const mouseDownRef = React.useRef(false);
  const fillTargetRef = React.useRef<Pos | null>(null);
  const [fillTarget, setFillTargetState] = React.useState<Pos | null>(null);
  const setFillTarget = (p: Pos | null) => {
    fillTargetRef.current = p;
    setFillTargetState(p);
  };
  const filling = fillTarget !== null;

  const { sel, selRect, editing, visibleRows, columns, widths } = grid;
  const lastR = Math.max(0, visibleRows.length - 1);
  const lastC = columns.length - 1;

  /* ------------------------- scroll active cell in view ------------------------- */
  React.useEffect(() => {
    const container = containerRef.current;
    const el = container?.querySelector(`[data-pos="${sel.f.r}-${sel.f.c}"]`) as HTMLElement | null;
    if (!container || !el) return;
    const cr = container.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    let sx = container.scrollLeft;
    let sy = container.scrollTop;
    if (er.left < cr.left + GUTTER_W) sx -= cr.left + GUTTER_W + 2 - er.left;
    else if (er.right > cr.right - 10) sx += er.right - (cr.right - 10);
    if (er.top < cr.top + LETTER_H + LABEL_H) sy -= cr.top + LETTER_H + LABEL_H + 2 - er.top;
    else if (er.bottom > cr.bottom - 10) sy += er.bottom - (cr.bottom - 10);
    if (sx !== container.scrollLeft || sy !== container.scrollTop) container.scrollTo({ left: sx, top: sy });
  }, [sel.f.r, sel.f.c]);

  React.useEffect(() => {
    const up = () => {
      mouseDownRef.current = false;
      const t = fillTargetRef.current;
      if (t) {
        const target = normRect(cornerOf(grid.selRect, t), t);
        grid.fillRect(grid.selRect, target);
        setFillTarget(null);
      }
    };
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, [grid]);

  /* --------------------------------- keyboard --------------------------------- */
  const onKey = (e: React.KeyboardEvent) => {
    if (editing) return;
    const f = sel.f;
    const mod = e.ctrlKey || e.metaKey;
    const move = (r: number, c: number) => grid.selectCell({ r, c }, e.shiftKey);

    switch (e.key) {
      case "ArrowUp": e.preventDefault(); move(f.r - 1, f.c); return;
      case "ArrowDown": e.preventDefault(); move(f.r + 1, f.c); return;
      case "ArrowLeft": e.preventDefault(); move(f.r, f.c - 1); return;
      case "ArrowRight": e.preventDefault(); move(f.r, f.c + 1); return;
      case "Tab": e.preventDefault(); grid.selectCell({ r: f.r, c: f.c + (e.shiftKey ? -1 : 1) }); return;
      case "Enter": e.preventDefault(); grid.selectCell({ r: f.r + (e.shiftKey ? -1 : 1), c: f.c }, e.shiftKey); return;
      case "Home":
        e.preventDefault();
        if (mod) grid.selectCell({ r: 0, c: 0 });
        else grid.selectCell({ r: f.r, c: 0 }, e.shiftKey);
        return;
      case "End":
        e.preventDefault();
        if (mod) grid.selectCell({ r: lastR, c: lastC });
        else grid.selectCell({ r: f.r, c: lastC }, e.shiftKey);
        return;
      case "PageDown": e.preventDefault(); move(f.r + 12, f.c); return;
      case "PageUp": e.preventDefault(); move(f.r - 12, f.c); return;
      case "F2": e.preventDefault(); grid.startEdit(f); return;
      case "Delete":
      case "Backspace":
        e.preventDefault();
        grid.clearRect(selRect);
        return;
      case "Escape": grid.selectCell(f); return;
      default: break;
    }

    if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault();
      grid.selectCell({ r: 0, c: 0 });
      grid.selectCell({ r: lastR, c: lastC }, true);
      return;
    }
    if (mod && e.key.toLowerCase() === "c") {
      e.preventDefault();
      const text = grid.copyRect(selRect);
      void writeClipboard(text).then((ok) => {
        if (ok)
          grid.notify("success", `Copied ${refOf({ r: selRect.r1, c: selRect.c1 })}:${refOf({ r: selRect.r2, c: selRect.c2 })}`, "Tab-separated — pastes into Excel");
        else grid.notify("error", "Copy failed", "Clipboard access was blocked");
      });
      return;
    }
    if (mod && e.key.toLowerCase() === "v") {
      e.preventDefault();
      void readClipboard().then((t) => {
        if (t === null) {
          grid.notify("error", "Paste blocked", "Grant clipboard permission and try again");
          return;
        }
        const res = grid.pasteText(t, f);
        if (res) grid.notify("success", `Pasted ${res.rows} × ${res.cols}`, res.added > 0 ? `${res.added} row(s) added` : `At ${refOf(f)}`);
        else grid.notify("info", "Clipboard is empty", "Copy some cells first");
      });
      return;
    }
    if (e.key === " ") {
      e.preventDefault();
      const col = columns[f.c];
      if (col.type === "boolean") grid.toggleBoolean(f);
      else grid.startEdit(f, { text: " ", replace: true });
      return;
    }
    if (e.key.length === 1 && !mod && !e.altKey) {
      e.preventDefault();
      grid.startEdit(f, { text: e.key, replace: true });
    }
  };

  /* ---------------------------------- mouse ---------------------------------- */
  const onCellMouseDown = (e: React.MouseEvent, p: Pos) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (editing) editorCommitRef.current?.();
    mouseDownRef.current = true;
    grid.selectCell(p, e.shiftKey);
    containerRef.current?.focus({ preventScroll: true });
  };

  const onCellMouseOver = (_e: React.MouseEvent, p: Pos) => {
    if (filling) {
      setFillTarget(p);
      return;
    }
    if (mouseDownRef.current && !editing) grid.selectCell(p, true);
  };

  const startFill = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setFillTarget(sel.f);
    containerRef.current?.focus({ preventScroll: true });
  };

  const startResize = (e: React.MouseEvent, colId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = widths[colId];
    const mv = (ev: MouseEvent) => grid.resizeCol(colId, startW + ev.clientX - startX);
    const upH = () => {
      window.removeEventListener("mousemove", mv);
      window.removeEventListener("mouseup", upH);
    };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", upH);
  };

  const fillPreview: Rect | null = fillTarget
    ? normRect(cornerOf(selRect, fillTarget), fillTarget)
    : null;

  /* ---------------------------------- render ---------------------------------- */
  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="grid"
      aria-label="Spreadsheet grid"
      onKeyDown={onKey}
      className="sheet-scroll h-full w-full select-none overflow-auto bg-surface outline-none"
      style={{
        backgroundImage:
          "linear-gradient(hsl(var(--gridline) / 0.5) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--gridline) / 0.5) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      <Table className="w-max">
        <TableHeader>
          {/* letter row */}
          <TableRow>
            <TableHead
              className="sticky left-0 top-0 z-40 h-[22px] w-[46px] min-w-[46px] border-b border-r border-border bg-muted px-0"
              style={{ height: LETTER_H }}
            >
              <button
                onClick={() => {
                  grid.selectCell({ r: 0, c: 0 });
                  grid.selectCell({ r: lastR, c: lastC }, true);
                  containerRef.current?.focus({ preventScroll: true });
                }}
                className="flex h-full w-full items-center justify-center text-muted-foreground transition-colors hover:bg-primary-soft hover:text-primary"
                title="Select all (Ctrl+A)"
              >
                <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden>
                  <rect x="0.5" y="0.5" width="10" height="10" stroke="currentColor" />
                  <path d="M0.5 3.8h10M3.8 3.8V10.5M7.2 3.8V10.5" stroke="currentColor" strokeWidth="0.8" />
                </svg>
              </button>
            </TableHead>
            {columns.map((c, i) => (
              <TableHead
                key={c.id}
                style={{ width: widths[c.id], minWidth: widths[c.id], height: LETTER_H }}
                className={cn(
                  "sticky top-0 z-30 border-b border-r border-border bg-muted px-0 text-center font-mono text-[10.5px] font-medium text-muted-foreground",
                  sel.f.c === i && "bg-primary-soft text-primary"
                )}
              >
                {grid.colLetter(i)}
              </TableHead>
            ))}
          </TableRow>
          {/* label row */}
          <TableRow>
            <TableHead
              className="sticky left-0 z-40 border-b border-r border-border bg-muted px-0"
              style={{ top: LETTER_H, height: LABEL_H, width: GUTTER_W, minWidth: GUTTER_W }}
            >
              {grid.filter.trim() && (
                <span className="flex h-full w-full items-center justify-center text-primary" title="Filter active">
                  <FilterX className="h-3.5 w-3.5" />
                </span>
              )}
            </TableHead>
            {columns.map((c, i) => (
              <TableHead
                key={c.id}
                style={{ top: LETTER_H, height: LABEL_H, width: widths[c.id], minWidth: widths[c.id] }}
                className={cn(
                  "group/label sticky z-30 border-b border-r border-border bg-muted px-0",
                  sel.f.c === i && "bg-primary-soft"
                )}
              >
                <div className="relative flex h-full items-center">
                  <button
                    onClick={() => grid.toggleSort(c.id)}
                    title={`Sort by ${c.label}`}
                    className={cn(
                      "flex h-full min-w-0 flex-1 items-center gap-1 px-2 text-left font-display text-[10.5px] font-semibold uppercase tracking-[0.07em] transition-colors hover:text-primary",
                      grid.sort?.colId === c.id ? "text-primary" : "text-foreground/65"
                    )}
                  >
                    <span className="truncate">{c.label}</span>
                    {grid.sort?.colId === c.id ? (
                      grid.sort.dir === "asc" ? <ArrowUp className="h-3 w-3 shrink-0" /> : <ArrowDown className="h-3 w-3 shrink-0" />
                    ) : (
                      <ArrowUpDown className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover/label:opacity-50" />
                    )}
                  </button>
                  <span className="mr-1.5 shrink-0 font-mono text-[9px] font-medium text-muted-foreground/70">
                    {TYPE_GLYPH[c.type]}
                  </span>
                  <span
                    onMouseDown={(e) => startResize(e, c.id)}
                    className="absolute right-[-2px] top-0 z-10 h-full w-[5px] cursor-col-resize transition-colors hover:bg-primary/50 active:bg-primary"
                    title="Drag to resize"
                  />
                </div>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>

        <TableBody>
          {visibleRows.map((rowId, r) => {
            const isActiveRow = sel.f.r === r;
            return (
              <TableRow key={rowId} className="row-in group" style={{ animationDelay: `${Math.min(r, 18) * 16}ms` }}>
                {/* row gutter */}
                <TableCell
                  style={{ width: GUTTER_W, minWidth: GUTTER_W }}
                  className={cn(
                    "sticky left-0 z-20 h-[26px] border-b border-r border-border bg-muted px-0 text-center font-mono text-[10.5px] text-muted-foreground",
                    isActiveRow && "bg-primary-soft font-semibold text-primary"
                  )}
                >
                  <span className="relative flex h-full w-full items-center justify-center">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        grid.deleteRow(r);
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="absolute inset-0 hidden items-center justify-center bg-danger/10 text-danger hover:bg-danger/20 group-hover:flex"
                      title={`Delete row ${r + 1}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                    {r + 1}
                  </span>
                </TableCell>

                {columns.map((c, ci) => {
                  const pos = { r, c: ci };
                  const d = grid.displayAt(pos);
                  const raw = grid.rawAt(pos);
                  const focused = sel.f.r === r && sel.f.c === ci;
                  const selected = inRect(pos, selRect);
                  const inFill = fillPreview ? inRect(pos, fillPreview) : false;
                  const align = c.align ?? (c.type === "text" || c.type === "select" || c.type === "date" ? "left" : c.type === "boolean" ? "center" : "right");
                  const isEditing = editing && editing.r === r && editing.c === ci;

                  return (
                    <TableCell
                      key={c.id}
                      data-pos={`${r}-${ci}`}
                      onMouseDown={(e) => onCellMouseDown(e, pos)}
                      onMouseOver={(e) => onCellMouseOver(e, pos)}
                      onDoubleClick={() => {
                        if (c.type !== "boolean") grid.startEdit(pos);
                      }}
                      style={{ height: 26, width: widths[c.id], minWidth: widths[c.id] }}
                      className={cn(
                        "group/cell relative cursor-cell border-b border-r border-gridline bg-surface px-2 font-mono text-[12.5px] leading-none text-foreground transition-colors duration-75",
                        !selected && sel.f.c === ci && "bg-primary/[0.045]",
                        !selected && sel.f.r === r && "bg-primary/[0.045]",
                        !selected && !focused && "hover:bg-muted/50",
                        selected && !focused && "bg-primary/[0.10]",
                        inFill && "bg-primary/[0.05] shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.55)]",
                        focused && "z-10 bg-surface shadow-[inset_0_0_0_2px_hsl(var(--primary))]",
                        align === "right" && "text-right",
                        align === "center" && "text-center",
                        d.error && "font-semibold text-danger"
                      )}
                    >
                      {!isEditing && (
                        <span className="flex h-full items-center gap-1.5 overflow-hidden whitespace-nowrap" style={{ justifyContent: align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start" }}>
                          <CellContent col={c} raw={raw} display={d.text} onToggle={() => grid.toggleBoolean(pos)} />
                        </span>
                      )}
                      {isEditing && (
                        <CellEditor grid={grid} pos={pos} commitRef={editorCommitRef} />
                      )}
                      {focused && !editing && (
                        <span
                          onMouseDown={startFill}
                          className="absolute -bottom-[3.5px] -right-[3.5px] z-20 h-[7px] w-[7px] cursor-crosshair border border-surface bg-primary"
                          title="Drag to fill"
                        />
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {visibleRows.length === 0 && (
        <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 px-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground">
            {grid.filter.trim() ? <FilterX className="h-6 w-6" /> : (
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
                <rect x="2.5" y="2.5" width="19" height="19" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
                <path d="M2.5 9h19M9 9v12.5M15.5 9v12.5" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            )}
          </div>
          {grid.filter.trim() ? (
            <>
              <p className="font-display text-[15px] font-semibold text-foreground">No rows match “{grid.filter.trim()}”</p>
              <Button variant="accent" size="sm" onClick={() => grid.setFilter("")}>
                <FilterX className="h-3.5 w-3.5" /> Clear filter
              </Button>
            </>
          ) : (
            <>
              <p className="font-display text-[15px] font-semibold text-foreground">This sheet is empty</p>
              <p className="max-w-[300px] font-sans text-[12.5px] leading-relaxed text-muted-foreground">
                Add a row to start the ledger, or restore the sample workbook from the toolbar menu.
              </p>
              <Button size="sm" onClick={grid.addRow}>
                <Plus className="h-3.5 w-3.5" /> Add first row
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** The far corner of `rect` closest to `p` — used to build the fill target range. */
function cornerOf(rect: Rect, p: Pos): Pos {
  return {
    r: Math.abs(p.r - rect.r1) <= Math.abs(p.r - rect.r2) ? rect.r2 : rect.r1,
    c: Math.abs(p.c - rect.c1) <= Math.abs(p.c - rect.c2) ? rect.c2 : rect.c1,
  };
}

/* ------------------------------ cell content ------------------------------ */

function CellContent({
  col,
  raw,
  display,
  onToggle,
}: {
  col: ColumnDef;
  raw: CellValue;
  display: string;
  onToggle: () => void;
}) {
  if (col.type === "boolean") {
    const checked = raw === true;
    return (
      <button
        role="switch"
        aria-checked={checked}
        aria-label={`${col.label}: ${checked ? "on" : "off"}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        onMouseDown={(e) => e.stopPropagation()}
        className={cn(
          "flex h-[15px] w-[15px] items-center justify-center rounded-[3px] border transition-all duration-100",
          checked
            ? "border-primary bg-primary text-primary-foreground shadow-sm"
            : "border-border bg-surface hover:border-primary/60"
        )}
      >
        {checked && <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}
      </button>
    );
  }
  if (display === "") return <span className="text-muted-foreground/40">·</span>;
  if (col.type === "select") {
    const dot = STATUS_DOT[display];
    return (
      <>
        {dot && <span className={cn("h-[7px] w-[7px] shrink-0 rounded-full", dot)} />}
        <span className="truncate">{display}</span>
      </>
    );
  }
  return <span className="truncate tabular-nums">{display}</span>;
}

/* ------------------------------ cell editor ------------------------------ */

function CellEditor({
  grid,
  pos,
  commitRef,
}: {
  grid: Spreadsheet;
  pos: Pos;
  commitRef: React.MutableRefObject<(() => void) | null>;
}) {
  const col = grid.columns[pos.c];
  const seed = grid.editSeed;
  const initial = grid.editRawAt(pos);
  const [draft, setDraft] = React.useState(seed?.replace ? seed.text : initial);
  const [optIdx, setOptIdx] = React.useState(() => {
    if (col.type !== "select") return 0;
    const i = (col.options ?? []).indexOf(initial);
    return i === -1 ? 0 : i;
  });
  const draftRef = React.useRef(draft);
  draftRef.current = draft;
  const doneRef = React.useRef(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const align = col.align ?? "left";

  const finish = React.useCallback(
    (text: string, move?: "down" | "up" | "left" | "right" | "stay") => {
      if (doneRef.current) return;
      doneRef.current = true;
      const ok = grid.commitAt(pos, text);
      grid.cancelEdit();
      if (ok && move && move !== "stay") {
        grid.selectCell({
          r: pos.r + (move === "down" ? 1 : move === "up" ? -1 : 0),
          c: pos.c + (move === "right" ? 1 : move === "left" ? -1 : 0),
        });
      }
    },
    [grid, pos.r, pos.c]
  );

  React.useEffect(() => {
    commitRef.current = () => finish(draftRef.current);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      commitRef.current = null;
      window.clearTimeout(t);
    };
  }, [commitRef, finish]);

  const filteredOptions = React.useMemo(() => {
    const opts = col.options ?? [];
    const q = draft.trim().toLowerCase();
    if (!q || opts.some((o) => o.toLowerCase() === q)) return opts;
    const f = opts.filter((o) => o.toLowerCase().includes(q));
    return f.length > 0 ? f : opts;
  }, [col.options, draft]);

  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      grid.cancelEdit();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (col.type === "select") finish(filteredOptions[optIdx] ?? draft, e.shiftKey ? "up" : "down");
      else finish(draftRef.current, e.shiftKey ? "up" : "down");
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      finish(col.type === "select" ? filteredOptions[optIdx] ?? draft : draftRef.current, e.shiftKey ? "left" : "right");
      return;
    }
    if (col.type === "select") {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setOptIdx((i) => Math.min(filteredOptions.length - 1, i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setOptIdx((i) => Math.max(0, i - 1));
      }
    }
  };

  const onBlur = () => {
    if (!doneRef.current) finish(col.type === "select" ? filteredOptions[optIdx] ?? draftRef.current : draftRef.current);
  };

  return (
    <>
      <div className="absolute inset-[-1px] z-30 border-2 border-primary bg-surface shadow-lg shadow-primary/25">
        {col.type === "date" ? (
          <input
            ref={inputRef}
            type="date"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            onBlur={onBlur}
            className="h-full w-full bg-transparent px-1.5 font-mono text-[12px] text-foreground outline-none"
          />
        ) : (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setOptIdx(0);
            }}
            onKeyDown={onKey}
            onBlur={onBlur}
            spellCheck={false}
            className={cn(
              "h-full w-full bg-transparent px-2 font-mono text-[12.5px] text-foreground outline-none",
              align === "right" && "text-right",
              align === "center" && "text-center"
            )}
          />
        )}
      </div>
      {col.type === "select" && (
        <div className="pop-in absolute left-[-2px] top-full z-50 mt-[1px] w-[calc(100%+4px)] min-w-[150px] overflow-hidden rounded-[4px] border border-border bg-surface shadow-xl shadow-chrome/20">
          <ul className="max-h-44 overflow-auto py-0.5">
            {filteredOptions.map((opt, i) => (
              <li key={opt}>
                <button
                  onMouseDown={(e) => {
                    e.preventDefault();
                    finish(opt, "stay");
                  }}
                  onMouseEnter={() => setOptIdx(i)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-2.5 py-[5px] text-left font-mono text-[12px]",
                    i === optIdx ? "bg-primary-soft text-primary" : "text-foreground"
                  )}
                >
                  <span className="truncate">{opt}</span>
                  {(i === optIdx || opt === initial) && <Check className="h-3 w-3 shrink-0" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <span className="pointer-events-none absolute -top-[18px] left-[-1px] z-30 flex items-center gap-0.5 rounded-t-[3px] border border-b-0 border-primary bg-primary px-1 py-[1px] font-mono text-[9px] font-semibold text-primary-foreground">
        {refOf(pos)} <ChevronDown className="h-2 w-2" />
      </span>
    </>
  );
}
