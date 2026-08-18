import * as React from "react";
import {
  COLUMNS,
  type Sheet,
  type CellValue,
  type ColumnDef,
  cellKey,
  colLetter,
  defaultAlign,
  evaluateFormula,
  formulaFor,
  formatValue,
  loadWorkbook,
  makeResolver,
  makeSampleSheet,
  nextId,
  parseInput,
  parseTSV,
  rawForEdit,
  saveWorkbook,
  shiftFormula,
  toCSV,
  toTSV,
  type WorkbookFile,
} from "../lib/sheet";
import { useToast } from "../components/Toaster";

export interface Pos {
  r: number;
  c: number;
}
export interface Rect {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}
export interface EditSeed {
  text: string;
  replace: boolean;
}

interface SortState {
  colId: string;
  dir: "asc" | "desc";
}

export const normRect = (a: Pos, f: Pos): Rect => ({
  r1: Math.min(a.r, f.r),
  c1: Math.min(a.c, f.c),
  r2: Math.max(a.r, f.r),
  c2: Math.max(a.c, f.c),
});

export const inRect = (p: Pos, r: Rect) => p.r >= r.r1 && p.r <= r.r2 && p.c >= r.c1 && p.c <= r.c2;

export const refOf = (p: Pos) => `${colLetter(p.c)}${p.r + 1}`;

function colValueNum(col: ColumnDef, v: CellValue | undefined, resolver: (ref: string) => CellValue | undefined, rowNum: number): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (col.type === "formula" && typeof v === "string" && v.startsWith("=")) {
    const r = evaluateFormula(v.slice(1), resolver);
    return r.ok ? r.value : null;
  }
  if (typeof v === "string") {
    if (v.startsWith("=")) {
      const r = evaluateFormula(v.slice(1), resolver);
      return r.ok ? r.value : null;
    }
    const n = parseFloat(v.replace(/[$,%\s]/g, ""));
    return Number.isNaN(n) ? null : n;
  }
  void rowNum;
  return null;
}

export interface SpreadsheetOptions {
  /** Initial workbook. Required when `persist` is false. */
  seed?: WorkbookFile;
  /** Persist to localStorage. Set false for disposable demo instances. */
  persist?: boolean;
}

export function useSpreadsheet(opts: SpreadsheetOptions = {}) {
  const { notify } = useToast();
  const persist = opts.persist ?? true;
  const seedRef = React.useRef(opts.seed);
  const [initial] = React.useState<WorkbookFile>(() =>
    persist ? loadWorkbook() : seedRef.current ?? loadWorkbook()
  );

  const [sheets, setSheets] = React.useState<Sheet[]>(initial.sheets);
  const [activeId, setActiveId] = React.useState(initial.activeId);
  const [widths, setWidths] = React.useState<Record<string, number>>(initial.widths);
  const [sorts, setSorts] = React.useState<Record<string, SortState | undefined>>({});
  const [filters, setFilters] = React.useState<Record<string, string>>({});
  const [sel, setSel] = React.useState<{ a: Pos; f: Pos }>({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } });
  const [editing, setEditing] = React.useState<Pos | null>(null);
  const [editSeed, setEditSeed] = React.useState<EditSeed | null>(null);
  const [savedAt, setSavedAt] = React.useState<number | null>(null);
  const [saveFlash, setSaveFlash] = React.useState(0);
  const [undoStack, setUndoStack] = React.useState<Sheet[][]>([]);
  const [redoStack, setRedoStack] = React.useState<Sheet[][]>([]);
  const skippedFirstSave = React.useRef(false);

  const sheet = React.useMemo(() => sheets.find((s) => s.id === activeId) ?? sheets[0], [sheets, activeId]);
  const resolver = React.useMemo(() => makeResolver(sheet), [sheet]);
  const filter = filters[activeId] ?? "";
  const sort = sorts[activeId];

  /* ---------------- derived: visible row order (filter → sort) ---------------- */
  const visibleRows = React.useMemo(() => {
    let rows = sheet.rows;
    const q = filter.trim().toLowerCase();
    if (q) {
      rows = rows.filter((rid) =>
        COLUMNS.some((c) => {
          const v = sheet.cells[cellKey(rid, c.id)];
          return v !== null && v !== undefined && String(v).toLowerCase().includes(q);
        })
      );
    }
    if (sort) {
      const col = COLUMNS.find((c) => c.id === sort.colId);
      if (col) {
        const dir = sort.dir === "asc" ? 1 : -1;
        rows = [...rows].sort((a, b) => {
          const va = sheet.cells[cellKey(a, col.id)];
          const vb = sheet.cells[cellKey(b, col.id)];
          const na = colValueNum(col, va, resolver, 0);
          const nb = colValueNum(col, vb, resolver, 0);
          if (na !== null && nb !== null) return dir * (na - nb);
          if (na !== null) return dir;
          if (nb !== null) return -dir;
          const sa = va === null || va === undefined ? "" : String(va);
          const sb = vb === null || vb === undefined ? "" : String(vb);
          return dir * sa.localeCompare(sb);
        });
      }
    }
    return rows;
  }, [sheet, filter, sort, resolver]);

  /* ------------------------------- mutations ------------------------------- */
  const mutate = React.useCallback(
    (fn: (s: Sheet[]) => Sheet[]) => {
      setUndoStack((u) => [...u.slice(-59), sheets]);
      setRedoStack([]);
      setSheets(fn(sheets));
    },
    [sheets]
  );

  const undo = React.useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, sheets]);
    setSheets(prev);
    setEditing(null);
  }, [undoStack, sheets]);

  const redo = React.useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, sheets]);
    setSheets(next);
    setEditing(null);
  }, [redoStack, sheets]);

  /* keep selection inside bounds when rows shrink */
  React.useEffect(() => {
    const maxR = Math.max(0, visibleRows.length - 1);
    setSel((s) => {
      const f = { r: Math.min(s.f.r, maxR), c: Math.min(s.f.c, COLUMNS.length - 1) };
      const a = { r: Math.min(s.a.r, maxR), c: Math.min(s.a.c, COLUMNS.length - 1) };
      if (f.r === s.f.r && f.c === s.f.c && a.r === s.a.r && a.c === s.a.c) return s;
      return { a, f };
    });
    setEditing((e) => (e && e.r > maxR ? null : e));
  }, [visibleRows]);

  /* ------------------------------ cell access ------------------------------ */
  const rawAt = React.useCallback(
    (p: Pos): CellValue | null => {
      const rowId = visibleRows[p.r];
      if (!rowId) return null;
      return sheet.cells[cellKey(rowId, COLUMNS[p.c].id)] ?? null;
    },
    [visibleRows, sheet]
  );

  /** What a cell shows. Formula columns are evaluated live. */
  const displayAt = React.useCallback(
    (p: Pos): { text: string; error: boolean; formula: string | null } => {
      const col = COLUMNS[p.c];
      const rowId = visibleRows[p.r];
      if (!rowId) return { text: "", error: false, formula: null };
      if (col.type === "formula") {
        const storageNum = sheet.rows.indexOf(rowId) + 1;
        const formula = formulaFor(col, storageNum);
        const r = evaluateFormula(formula.slice(1), resolver);
        return r.ok
          ? { text: formatValue(col, r.value), error: false, formula }
          : { text: r.code, error: true, formula };
      }
      const v = sheet.cells[cellKey(rowId, col.id)] ?? null;
      return { text: formatValue(col, v), error: false, formula: null };
    },
    [visibleRows, sheet, resolver]
  );

  /** Raw editor text for the formula bar / in-cell editor. */
  const editRawAt = React.useCallback(
    (p: Pos): string => {
      const col = COLUMNS[p.c];
      const rowId = visibleRows[p.r];
      if (!rowId) return "";
      if (col.type === "formula") {
        const storageNum = sheet.rows.indexOf(rowId) + 1;
        return formulaFor(col, storageNum);
      }
      return rawForEdit(col, sheet.cells[cellKey(rowId, col.id)] ?? null);
    },
    [visibleRows, sheet]
  );

  /* -------------------------------- actions -------------------------------- */
  const selectCell = React.useCallback((p: Pos, extend = false) => {
    const clamp = (p: Pos): Pos => ({
      r: Math.max(0, Math.min(p.r, Math.max(0, visibleRows.length - 1))),
      c: Math.max(0, Math.min(p.c, COLUMNS.length - 1)),
    });
    const f = clamp(p);
    setEditing(null);
    setSel((s) => (extend ? { a: s.a, f } : { a: f, f }));
  }, [visibleRows.length]);

  const startEdit = React.useCallback(
    (p: Pos, seed?: EditSeed) => {
      const col = COLUMNS[p.c];
      if (col.type === "formula") {
        notify("info", "Calculated column", `${col.label} evaluates ${(col.formula ?? "").split("{r}").join("row")} — edit its source cells instead.`);
        return;
      }
      selectCell(p);
      setEditSeed(seed ?? null);
      setEditing(p);
    },
    [selectCell, notify]
  );

  const cancelEdit = React.useCallback(() => {
    setEditing(null);
    setEditSeed(null);
  }, []);

  const commitAt = React.useCallback(
    (p: Pos, raw: string): boolean => {
      const col = COLUMNS[p.c];
      const rowId = visibleRows[p.r];
      if (!rowId || col.type === "formula") return false;
      const res = parseInput(col, raw);
      if (!res.ok) {
        notify("error", "Invalid value", res.message);
        return false;
      }
      const key = cellKey(rowId, col.id);
      const prev = sheet.cells[key] ?? null;
      if (prev === res.value) return true;
      mutate((all) =>
        all.map((sh) => (sh.id !== sheet.id ? sh : { ...sh, cells: { ...sh.cells, [key]: res.value } }))
      );
      return true;
    },
    [visibleRows, sheet, mutate, notify]
  );

  const toggleBoolean = React.useCallback(
    (p: Pos) => {
      const col = COLUMNS[p.c];
      const rowId = visibleRows[p.r];
      if (!rowId || col.type !== "boolean") return;
      const key = cellKey(rowId, col.id);
      const next = !(sheet.cells[key] === true);
      selectCell(p);
      mutate((all) => all.map((sh) => (sh.id !== sheet.id ? sh : { ...sh, cells: { ...sh.cells, [key]: next } })));
    },
    [visibleRows, sheet, mutate, selectCell]
  );

  const clearRect = React.useCallback(
    (rect: Rect) => {
      let cleared = 0;
      mutate((all) =>
        all.map((sh) => {
          if (sh.id !== sheet.id) return sh;
          const cells = { ...sh.cells };
          for (let r = rect.r1; r <= rect.r2; r++) {
            const rowId = visibleRows[r];
            if (!rowId) continue;
            for (let c = rect.c1; c <= rect.c2; c++) {
              const col = COLUMNS[c];
              if (col.type === "formula") continue;
              const key = cellKey(rowId, col.id);
              if (cells[key] !== null && cells[key] !== undefined) {
                cells[key] = col.type === "boolean" ? false : null;
                cleared++;
              }
            }
          }
          return { ...sh, cells };
        })
      );
      if (cleared > 0) notify("success", `Cleared ${cleared} cell${cleared === 1 ? "" : "s"}`, "Press Ctrl+Z to undo");
    },
    [sheet.id, visibleRows, mutate, notify]
  );

  const fillRect = React.useCallback(
    (source: Rect, target: Rect) => {
      const srcRowId = visibleRows[sel.f.r];
      const srcCol = COLUMNS[sel.f.c];
      if (!srcRowId || srcCol.type === "formula") return;
      const srcVal = sheet.cells[cellKey(srcRowId, srcCol.id)] ?? null;
      let filled = 0;
      mutate((all) =>
        all.map((sh) => {
          if (sh.id !== sheet.id) return sh;
          const cells = { ...sh.cells };
          for (let r = target.r1; r <= target.r2; r++) {
            const rowId = visibleRows[r];
            if (!rowId) continue;
            for (let c = target.c1; c <= target.c2; c++) {
              if (inRect({ r, c }, source)) continue;
              const col = COLUMNS[c];
              if (col.type === "formula") continue;
              let v: CellValue = srcVal;
              if (typeof srcVal === "string" && srcVal.startsWith("=")) {
                v = shiftFormula(srcVal, r - sel.f.r, c - sel.f.c);
              }
              if (col.type !== srcCol.type && v !== null) {
                const parsed = parseInput(col, rawForEdit(srcCol, v));
                v = parsed.ok ? parsed.value : rawForEdit(srcCol, v);
              }
              cells[cellKey(rowId, col.id)] = v;
              filled++;
            }
          }
          return { ...sh, cells };
        })
      );
      if (filled > 0) notify("success", `Filled ${filled} cell${filled === 1 ? "" : "s"}`, `${refOf(sel.f)} → ${refOf({ r: target.r2, c: target.c2 })}`);
    },
    [visibleRows, sheet, sel.f, mutate, notify]
  );

  const addRow = React.useCallback(() => {
    const id = nextId("r");
    const visRowId = visibleRows[sel.f.r];
    const storageIdx = visRowId ? sheet.rows.indexOf(visRowId) : sheet.rows.length - 1;
    const insertAt = storageIdx === -1 ? sheet.rows.length : storageIdx + 1;
    const cells: Record<string, CellValue> = {};
    for (const c of COLUMNS) if (c.type === "boolean") cells[cellKey(id, c.id)] = false;
    mutate((all) =>
      all.map((sh) => {
        if (sh.id !== sheet.id) return sh;
        const rows = [...sh.rows];
        rows.splice(insertAt, 0, id);
        return { ...sh, rows, cells: { ...sh.cells, ...cells } };
      })
    );
    const noView = !filter.trim() && !sort;
    if (noView) selectCell({ r: insertAt, c: sel.f.c });
    notify("success", `Row ${insertAt + 1} inserted`, id);
  }, [visibleRows, sheet, sel.f.c, mutate, selectCell, notify, filter, sort]);

  const deleteRow = React.useCallback(
    (visibleR: number) => {
      const rowId = visibleRows[visibleR];
      if (!rowId) return;
      mutate((all) =>
        all.map((sh) => {
          if (sh.id !== sheet.id) return sh;
          const cells = { ...sh.cells };
          for (const c of COLUMNS) delete cells[cellKey(rowId, c.id)];
          return { ...sh, rows: sh.rows.filter((r) => r !== rowId), cells };
        })
      );
      notify("success", `Row ${visibleR + 1} deleted`, "Press Ctrl+Z to undo");
    },
    [visibleRows, sheet.id, mutate, notify]
  );

  const toggleSort = React.useCallback(
    (colId: string) => {
      setSorts((s) => {
        const cur = s[activeId];
        const next = !cur || cur.colId !== colId ? { colId, dir: "asc" as const } : cur.dir === "asc" ? { colId, dir: "desc" as const } : undefined;
        return { ...s, [activeId]: next };
      });
    },
    [activeId]
  );

  const setFilter = React.useCallback(
    (text: string) => setFilters((f) => ({ ...f, [activeId]: text })),
    [activeId]
  );

  const resizeCol = React.useCallback((colId: string, w: number) => {
    setWidths((ws) => ({ ...ws, [colId]: Math.max(64, Math.min(420, Math.round(w))) }));
  }, []);

  const gotoRef = React.useCallback(
    (ref: string): boolean => {
      const m = ref.trim().toUpperCase().match(/^([A-Z]{1,3})(\d+)$/);
      if (!m) return false;
      let c = 0;
      for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
      c -= 1;
      const r = Number(m[2]) - 1;
      if (c < 0 || c >= COLUMNS.length || r < 0 || r >= visibleRows.length) return false;
      selectCell({ r, c });
      return true;
    },
    [visibleRows.length, selectCell]
  );

  /* ------------------------------- clipboard ------------------------------- */
  const copyRect = React.useCallback(
    (rect: Rect): string => {
      const rows: string[][] = [];
      for (let r = rect.r1; r <= rect.r2; r++) {
        const row: string[] = [];
        for (let c = rect.c1; c <= rect.c2; c++) row.push(displayAt({ r, c }).text);
        rows.push(row);
      }
      return toTSV(rows);
    },
    [displayAt]
  );

  const pasteText = React.useCallback(
    (text: string, at: Pos): { rows: number; cols: number; added: number } | null => {
      const grid = parseTSV(text);
      if (grid.length === 0) return null;
      const cols = Math.max(...grid.map((g) => g.length));
      const newIds: string[] = [];
      for (let i = 0; i < grid.length; i++) {
        if (at.r + i >= visibleRows.length) newIds.push(nextId("r"));
      }
      let added = 0;
      mutate((all) =>
        all.map((sh) => {
          if (sh.id !== sheet.id) return sh;
          const cells = { ...sh.cells };
          const rows = [...sh.rows];
          grid.forEach((line, i) => {
            const tr = at.r + i;
            let rowId = visibleRows[tr];
            if (!rowId) {
              rowId = newIds[added] ?? nextId("r");
              added++;
              rows.push(rowId);
              for (const c of COLUMNS) if (c.type === "boolean") cells[cellKey(rowId, c.id)] = false;
            }
            line.forEach((raw, j) => {
              const col = COLUMNS[at.c + j];
              if (!col || col.type === "formula") return;
              const parsed = parseInput(col, raw);
              cells[cellKey(rowId!, col.id)] = parsed.ok ? parsed.value : raw;
            });
          });
          return { ...sh, rows, cells };
        })
      );
      return { rows: grid.length, cols, added };
    },
    [visibleRows, sheet.id, mutate]
  );

  const exportCSV = React.useCallback(() => {
    if (visibleRows.length === 0) {
      notify("error", "Nothing to export", "This sheet has no rows.");
      return;
    }
    const header = COLUMNS.map((c) => c.label);
    const body: string[][] = [];
    visibleRows.forEach((_rid, r) => {
      body.push(COLUMNS.map((_c, c) => displayAt({ r, c }).text));
    });
    const blob = new Blob([toCSV(header, body)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ledgerline-${sheet.name.toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify("success", `Exported ${visibleRows.length} rows`, a.download);
  }, [visibleRows, displayAt, sheet.name, notify]);

  /* --------------------------------- sheets -------------------------------- */
  const addSheet = React.useCallback(() => {
    const id = nextId("sheet");
    const name = `Sheet ${sheets.length + 1}`;
    mutate((all) => [...all, { id, name, rows: [], cells: {} }]);
    setActiveId(id);
    setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } });
    setEditing(null);
    notify("success", `Created ${name}`, "Empty sheet ready");
  }, [sheets.length, mutate, notify]);

  const switchSheet = React.useCallback((id: string) => {
    setActiveId(id);
    setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } });
    setEditing(null);
  }, []);

  const resetSample = React.useCallback(() => {
    const sample = makeSampleSheet();
    mutate((all) => all.map((sh) => (sh.id !== sheet.id ? sh : { ...sample, id: sh.id, name: sh.name })));
    setFilters((f) => ({ ...f, [activeId]: "" }));
    setSorts((s) => ({ ...s, [activeId]: undefined }));
    setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } });
    notify("success", "Sample data restored", "Ctrl+Z reverts this");
  }, [sheet.id, activeId, mutate, notify]);

  const clearSheet = React.useCallback(() => {
    mutate((all) => all.map((sh) => (sh.id !== sheet.id ? sh : { ...sh, rows: [], cells: {} })));
    setSel({ a: { r: 0, c: 0 }, f: { r: 0, c: 0 } });
    notify("success", "Sheet cleared", "Ctrl+Z reverts this");
  }, [sheet.id, mutate, notify]);

  /* -------------------------------- autosave ------------------------------- */
  React.useEffect(() => {
    if (!persist) return;
    const t = window.setTimeout(() => {
      const ok = saveWorkbook({ v: 1, sheets, activeId, widths });
      if (ok) {
        setSavedAt(Date.now());
        if (skippedFirstSave.current) setSaveFlash((k) => k + 1);
        skippedFirstSave.current = true;
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [sheets, activeId, widths, persist]);

  const flushSave = React.useCallback(() => {
    if (!persist) {
      notify("info", "Demo instance", "Persistence is disabled — edits live only in memory");
      return;
    }
    const ok = saveWorkbook({ v: 1, sheets, activeId, widths });
    if (ok) {
      setSavedAt(Date.now());
      setSaveFlash((k) => k + 1);
      notify("success", "All changes saved locally", "Stored in your browser");
    } else {
      notify("error", "Couldn’t save", "Browser storage is unavailable");
    }
  }, [sheets, activeId, widths, notify, persist]);

  /* global shortcuts that work even when focus is outside the grid */
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const tgt = e.target as HTMLElement | null;
      const inField = !!tgt?.closest("input, textarea, select, [contenteditable=true]");
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        flushSave();
        return;
      }
      if (inField) return;
      if (mod && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      } else if ((mod && e.key.toLowerCase() === "y") || (mod && e.shiftKey && e.key.toLowerCase() === "z")) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, flushSave]);

  /* --------------------------------- stats --------------------------------- */
  const stats = React.useMemo(() => {
    const rect = normRect(sel.a, sel.f);
    let count = 0;
    let sum = 0;
    let numCount = 0;
    for (let r = rect.r1; r <= rect.r2; r++) {
      for (let c = rect.c1; c <= rect.c2; c++) {
        const col = COLUMNS[c];
        const rowId = visibleRows[r];
        if (!rowId) continue;
        const v = sheet.cells[cellKey(rowId, col.id)] ?? null;
        const d = displayAt({ r, c });
        if (d.text !== "" && !(col.type === "boolean" && v === false && d.text === "FALSE")) {
          if (d.text !== "") count++;
        }
        const n = colValueNum(col, v, resolver, r);
        if (col.type === "formula" && typeof v !== "string") {
          const ev = evaluateFormula(d.formula?.slice(1) ?? "", resolver);
          if (ev.ok) {
            sum += ev.value;
            numCount++;
          }
        } else if (n !== null) {
          sum += n;
          numCount++;
        }
      }
    }
    return { count, sum, numCount, avg: numCount ? sum / numCount : null };
  }, [sel, visibleRows, sheet, resolver, displayAt]);

  const selRect = normRect(sel.a, sel.f);
  const isMulti = selRect.r1 !== selRect.r2 || selRect.c1 !== selRect.c2;

  return {
    columns: COLUMNS,
    colLetter,
    defaultAlign,
    sheet,
    sheets,
    activeId,
    widths,
    visibleRows,
    filter,
    sort,
    sel,
    selRect,
    isMulti,
    editing,
    editSeed,
    savedAt,
    saveFlash,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    stats,
    refOf,
    normRect,
    inRect,
    rawAt,
    displayAt,
    editRawAt,
    selectCell,
    startEdit,
    cancelEdit,
    commitAt,
    toggleBoolean,
    clearRect,
    fillRect,
    addRow,
    deleteRow,
    toggleSort,
    setFilter,
    resizeCol,
    gotoRef,
    copyRect,
    pasteText,
    exportCSV,
    addSheet,
    switchSheet,
    resetSample,
    clearSheet,
    undo,
    redo,
    flushSave,
    notify,
  };
}

export type Spreadsheet = ReturnType<typeof useSpreadsheet>;
