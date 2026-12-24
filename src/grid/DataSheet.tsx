import * as React from "react";
import {
  applyFilters,
  clamp,
  colLetter,
  distinctValues,
  findPrefix,
  jumpEdge,
  parseRef,
  rectOf,
  refOf,
  toCSV,
  toNumber,
  toTSV,
  type Pos,
} from "./model";
import { ColumnMenu, ListPopup, TextPopup, type CellEditor, type CellOption, type Move } from "./popups";
import { arrangeRows, useSheetState, type SheetState } from "./state";

export type SortDirection = "asc" | "desc";

export interface SheetColumn<T> {
  id: string;
  label: string;
  /** Plain text of the cell: what is copied, exported, jumped to and shown in the value bar. "" when empty. */
  text: (row: T) => string;
  /** Single-line display. Defaults to the text. */
  render?: (row: T) => React.ReactNode;
  width?: number;
  align?: "left" | "right" | "center";
  /** Right-aligned, and added up in the status bar. */
  numeric?: boolean;
  sortable?: boolean;
  /** The cell holds controls, not data: left out of copy and export. Enter moves focus into it. */
  widget?: boolean;
  /** Runs on Enter, F2 and double-click. */
  activate?: (row: T) => void;
  /** Says what `activate` does, e.g. "Open profile". */
  activateLabel?: string;
  /**
   * Makes the cell editable: by Enter, F2, double-click or typing. Null leaves this row's cell read-only.
   * `activate` then moves to Ctrl+Enter.
   */
  edit?: (row: T) => CellEditor | null;
  /** Says what editing does, e.g. "Choose mentor". */
  editLabel?: string;
  /** False leaves the column out of the header filters. */
  filterable?: boolean;
  /** For cells that hold several values, e.g. skills: a row matches when any of them is picked. */
  filterValues?: (row: T) => readonly string[];
}

export interface DataSheetHandle {
  focus: () => void;
}

export interface DataSheetProps<T> {
  rows: readonly T[];
  columns: readonly SheetColumn<T>[];
  /** Must be unique. The selection follows it when rows are sorted, filtered or fetched again. */
  getRowId: (row: T) => string;
  /** Accessible name. */
  label: string;
  sort?: { columnId: string; direction: SortDirection } | null;
  onSortChange?: (columnId: string, direction: SortDirection | null) => void;
  /** Give both to show row checkboxes. */
  checkedIds?: ReadonlySet<string>;
  onCheckedChange?: (ids: string[], checked: boolean) => void;
  /** For columns without their own `activate`. */
  onRowActivate?: (row: T) => void;
  rowActivateLabel?: string;
  /** Ctrl+F while the sheet has focus, e.g. to focus the page's search box. */
  onFind?: () => void;
  /** Shows a CSV button that saves the rows under this name. */
  exportName?: string;
  /** Remembers column widths under this key, and header filters for this page until the tab is closed. */
  storageKey?: string;
  /** From `useSheetState`, to share the filters with another view. Without it the sheet keeps its own. */
  state?: SheetState;
  rowHeight?: number;
  /** Leading columns that stay in view when scrolling sideways. */
  frozenColumns?: number;
  /** Tallest the scroll area may get. Any CSS length. */
  maxHeight?: string;
  empty?: React.ReactNode;
  className?: string;
  /** From `useRef<DataSheetHandle>(null)`. A plain shape, so apps on another copy of React's types can pass theirs. */
  apiRef?: { current: DataSheetHandle | null };
}

/** A cell by identity, with the position it had, used if its row or column goes away. */
interface Cell extends Pos {
  row: string | undefined;
  col: string | undefined;
}

const LETTER_H = 20;
const LABEL_H = 30;
const HEADER_H = LETTER_H + LABEL_H;
const OVERSCAN = 8;
const NARROW = 480;
const TYPING_PAUSE = 800;
const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

const UNDO_LIMIT = 50;

const SHORTCUTS: [string, string][] = [
  ["Arrows", "Move"],
  ["Shift + arrows", "Extend the selection"],
  ["Ctrl + arrows", "Jump to the next filled or empty cell"],
  ["Ctrl + Home / End", "First / last cell"],
  ["Page Up / Down", "One screen"],
  ["Enter, F2", "Edit or open the cell"],
  ["Ctrl + Enter", "Open a cell that Enter edits"],
  ["Type", "Edit, or jump to the row that starts with it"],
  ["Ctrl + Z", "Undo your last edit"],
  ["Space", "Tick the selected rows"],
  ["Shift / Ctrl + Space", "Select the row / column"],
  ["Ctrl + C", "Copy, ready for Excel"],
  ["Alt + ↓", "Sort and filter this column"],
];

/** Whether the target is a link or button inside a cell. The sheet itself is focusable too. */
const inControl = (target: Element) => !!target.closest(FOCUSABLE)?.closest("[data-c]");

/**
 * Opening a cell usually shows a dialog, and dialogs opened from code leave the focus nowhere when they
 * close. Until the returned function is called, or the focus moves elsewhere in the page, take it back.
 */
function returnFocus(grid: () => HTMLElement | null): () => void {
  const check = () =>
    setTimeout(() => {
      if (document.activeElement === document.body) grid()?.focus({ preventScroll: true });
    }, 0);
  const observer = new MutationObserver(check);
  const onFocusIn = (e: FocusEvent) => {
    const el = e.target as Element;
    if (el !== grid() && !el.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) stop();
  };
  const stop = () => {
    observer.disconnect();
    document.removeEventListener("focusin", onFocusIn);
  };
  observer.observe(document.body, { childList: true });
  document.addEventListener("focusin", onFocusIn);
  return stop;
}

function loadWidths(key: string | undefined): Record<string, number> {
  if (!key) return {};
  try {
    const v: unknown = JSON.parse(localStorage.getItem(`ledgerline:${key}:widths`) ?? "{}");
    if (!v || typeof v !== "object") return {};
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number"));
  } catch {
    return {};
  }
}

/** An open cell editor. It keeps the row it was opened on, whatever happens to the list meanwhile. */
interface Editing<T> {
  row: T;
  rowId: string;
  col: SheetColumn<T>;
  editor: CellEditor;
  initial: string | null;
  at: Pos;
}

interface Edit<T> {
  rowId: string;
  /** To name the row in a message when it is out of sight. */
  rowName: string;
  col: SheetColumn<T>;
  /** Bound to its row, so the edit can be undone after a filter in the page has hidden that row. */
  editor: CellEditor;
  from: CellOption;
  to: string;
}

const optionOf = (editor: CellEditor, text: string): CellOption => ({
  value: editor.value,
  label: editor.kind === "text" ? editor.value : text,
});

export function DataSheet<T>({
  rows: allRows,
  columns,
  getRowId,
  label,
  sort,
  onSortChange,
  checkedIds,
  onCheckedChange,
  onRowActivate,
  rowActivateLabel,
  onFind,
  exportName,
  storageKey,
  state,
  rowHeight = 30,
  frozenColumns = 1,
  maxHeight,
  empty = "No rows",
  className,
  apiRef,
}: DataSheetProps<T>) {
  const uid = React.useId();
  const scrollRef = React.useRef<HTMLDivElement>(null);

  /* -------------------------------- filters ------------------------------- */
  const own = useSheetState(state ? undefined : storageKey);
  const { filters, kept, setFilters, keep } = state ?? own;
  const filterColumn = (id: string, values: string[] | null) => {
    const { [id]: _old, ...others } = filters;
    setFilters(values ? { ...others, [id]: values } : others);
  };

  const filtered = columns.some((c) => filters[c.id]);
  const rows = React.useMemo(() => {
    return arrangeRows(allRows, columns, { filters, kept, sort: null }, getRowId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- getRowId is usually inline; the rows decide
  }, [allRows, columns, filters, kept]);
  const beforeRef = React.useRef<HTMLSpanElement>(null);
  const afterRef = React.useRef<HTMLSpanElement>(null);

  const lastR = rows.length - 1;
  const lastC = columns.length - 1;
  const checkable = !!onCheckedChange;
  const gutter = checkable ? 72 : 52;

  // eslint-disable-next-line react-hooks/exhaustive-deps -- getRowId is usually inline; the rows decide
  const rowIds = React.useMemo(() => rows.map(getRowId), [rows]);
  const rowIndex = React.useMemo(() => new Map(rowIds.map((id, i) => [id, i])), [rowIds]);

  /* ------------------------------- geometry ------------------------------- */
  const [widths, setWidths] = React.useState(() => loadWidths(storageKey));
  const [view, setView] = React.useState({ first: 0, height: 0, width: 0 });
  const colW = React.useMemo(() => columns.map((c) => widths[c.id] ?? c.width ?? 160), [columns, widths]);
  const colX = React.useMemo(() => {
    let x = gutter;
    return colW.map((w) => (x += w) - w);
  }, [colW, gutter]);
  const totalW = gutter + colW.reduce((a, b) => a + b, 0);
  // On a phone the frozen column would leave no room to scroll the others.
  const frozen = view.width > 0 && view.width < NARROW ? 0 : Math.min(frozenColumns, columns.length);
  const frozenW = gutter + colW.slice(0, frozen).reduce((a, b) => a + b, 0);

  const measure = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const next = { first: Math.floor(el.scrollTop / rowHeight), height: el.clientHeight, width: el.clientWidth };
    setView((v) => (v.first === next.first && v.height === next.height && v.width === next.width ? v : next));
  }, [rowHeight]);

  React.useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (scrollRef.current) ro.observe(scrollRef.current);
    return () => ro.disconnect();
  }, [measure]);

  React.useEffect(() => {
    if (!storageKey || Object.keys(widths).length === 0) return;
    try {
      localStorage.setItem(`ledgerline:${storageKey}:widths`, JSON.stringify(widths));
    } catch {
      /* storage is full or blocked: the widths last for this visit */
    }
  }, [storageKey, widths]);

  /* ------------------------------- selection ------------------------------ */
  const [sel, setSel] = React.useState<{ anchor: Cell; active: Cell }>(() => {
    const start: Cell = { r: 0, c: 0, row: undefined, col: undefined };
    return { anchor: start, active: start };
  });

  const locate = (p: Cell): Pos => {
    const c = columns.findIndex((col) => col.id === p.col);
    return {
      r: (p.row === undefined ? undefined : rowIndex.get(p.row)) ?? clamp(p.r, 0, Math.max(0, lastR)),
      c: c >= 0 ? c : clamp(p.c, 0, Math.max(0, lastC)),
    };
  };
  const active = locate(sel.active);
  const anchor = locate(sel.anchor);
  const rect = rectOf(anchor, active);
  const activeRow: T | undefined = rows[active.r];
  const activeCol: SheetColumn<T> | undefined = columns[active.c];
  const isRange = rect.r1 !== rect.r2 || rect.c1 !== rect.c2;

  // A range means "these rows". When sorting or new data puts other rows between its ends, drop it.
  const prevIds = React.useRef(rowIds);
  React.useLayoutEffect(() => {
    const prev = prevIds.current;
    prevIds.current = rowIds;
    if (prev === rowIds) return;
    setSel((s) => {
      if (s.anchor.row === s.active.row) return s;
      const between = (ids: string[]) => {
        const a = ids.indexOf(s.anchor.row ?? "");
        const b = ids.indexOf(s.active.row ?? "");
        return a < 0 || b < 0 ? null : ids.slice(Math.min(a, b), Math.max(a, b) + 1);
      };
      const before = between(prev);
      const now = between(rowIds);
      const same = !!before && !!now && before.length === now.length && before.every((id, i) => id === now[i]);
      return same ? s : { anchor: s.active, active: s.active };
    });
  }, [rowIds]);

  const cellAt = (p: Pos): Cell => {
    const r = clamp(p.r, 0, Math.max(0, lastR));
    const c = clamp(p.c, 0, Math.max(0, lastC));
    return { r, c, row: rowIds[r], col: columns[c]?.id };
  };

  const reveal = (p: Pos) => {
    const el = scrollRef.current;
    if (!el || rows.length === 0) return;
    const r = clamp(p.r, 0, lastR);
    const c = clamp(p.c, 0, lastC);
    const top = r * rowHeight;
    const bodyH = el.clientHeight - HEADER_H;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + rowHeight > el.scrollTop + bodyH) el.scrollTop = top + rowHeight - bodyH;
    if (c >= frozen) {
      if (colX[c] < el.scrollLeft + frozenW) el.scrollLeft = colX[c] - frozenW;
      else if (colX[c] + colW[c] > el.scrollLeft + el.clientWidth) el.scrollLeft = colX[c] + colW[c] - el.clientWidth;
    }
    measure(); // draw the target now, not after the scroll event
  };

  const go = (p: Pos, extend = false) => {
    const next = cellAt(p);
    setSel((s) => ({ anchor: extend ? pinned(s.anchor) : next, active: next }));
    reveal(p);
  };
  // The first range starts from a cell that was never clicked, so it has no identity yet.
  const pinned = (p: Cell): Cell => (p.row === undefined ? cellAt(p) : p);

  // For whole rows and columns `to` is their start, so extending them does not scroll to the far end.
  const select = (from: Pos, to: Pos) => setSel({ anchor: cellAt(from), active: cellAt(to) });

  const focusGrid = () => scrollRef.current?.focus({ preventScroll: true });
  React.useImperativeHandle(apiRef, () => ({ focus: focusGrid }), []);

  /* -------------------------------- actions ------------------------------- */
  const [message, setText] = React.useState({ text: "", bad: false });
  const setMessage = (text: string, bad = false) => setText({ text, bad });
  const [showKeys, setShowKeys] = React.useState(false);
  React.useEffect(() => {
    if (!message.text) return;
    const t = setTimeout(() => setText({ text: "", bad: false }), message.bad ? 8000 : 3500);
    return () => clearTimeout(t);
  }, [message]);

  const opens = activeCol?.activate ?? (activeCol?.widget ? undefined : onRowActivate);
  const opensLabel = activeCol?.activate ? (activeCol.activateLabel ?? "Open") : opens ? (rowActivateLabel ?? "Open") : null;

  const stopReturn = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => stopReturn.current?.(), []);

  /* -------------------------------- editing ------------------------------- */
  const [editing, setEditing] = React.useState<Editing<T> | null>(null);
  /** New text of cells being saved: row id → column id → text. */
  const [saving, setSaving] = React.useState<Readonly<Record<string, Readonly<Record<string, string>>>>>({});
  const undo = React.useRef<Edit<T>[]>([]);

  // The saved values arrive with later props, and saving outlives the render that started it.
  const latest = React.useRef({ allRows, columns, getRowId });
  React.useLayoutEffect(() => {
    latest.current = { allRows, columns, getRowId };
  });
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** False when the cell cannot be edited. */
  const startEdit = (at: Pos, initial: string | null): boolean => {
    const row = rows[at.r];
    const col = columns[at.c];
    const editor = row === undefined ? null : col?.edit?.(row);
    if (!editor) return false;
    if (saving[rowIds[at.r]]?.[col.id] !== undefined) {
      setMessage("This cell is still being saved");
      return true;
    }
    stopReturn.current?.();
    reveal(at);
    setEditing({ row, rowId: rowIds[at.r], col, editor, initial, at });
    return true;
  };
  const editRef = React.useRef(startEdit);
  React.useLayoutEffect(() => {
    editRef.current = startEdit;
  });
  const onEdit = React.useCallback((r: number, c: number) => void editRef.current({ r, c }, null), []);

  const save = async (edit: Omit<Edit<T>, "to">, to: CellOption, undoing: false | string) => {
    const { rowId, col, editor } = edit;
    const mark = (text: string | null) =>
      setSaving((all) => {
        const { [col.id]: _old, ...cells } = all[rowId] ?? {};
        const { [rowId]: _row, ...others } = all;
        const next = text === null ? cells : { ...cells, [col.id]: text };
        return Object.keys(next).length ? { ...others, [rowId]: next } : others;
      });
    mark(to.label && to.value !== "" ? to.label : "");
    keep(rowId);
    try {
      await (editor.kind === "text" ? editor.commit(to.value) : editor.commit(to));
      if (!undoing) undo.current = [...undo.current, { ...edit, to: to.value }].slice(-UNDO_LIMIT);
      if (mounted.current) setMessage(undoing ? undoing : `${col.label} saved. Ctrl+Z to undo`);
    } catch (e) {
      if (mounted.current) setMessage(`${col.label} was not saved: ${e instanceof Error && e.message ? e.message : "unknown error"}`, true);
    } finally {
      if (mounted.current) mark(null);
    }
  };

  const undoLast = () => {
    // The edit being saved is not on the list yet, so the last entry is an earlier one.
    if (Object.keys(saving).length > 0) return setMessage("Still saving. Press Ctrl+Z again in a moment");
    const last: Edit<T> | undefined = undo.current[undo.current.length - 1];
    if (!last) return setMessage("Nothing to undo");
    undo.current = undo.current.slice(0, -1);
    const now = latest.current;
    const row = now.allRows.find((x) => now.getRowId(x) === last.rowId);
    if (row === undefined) {
      void save(last, last.from, `${last.col.label} of ${last.rowName} put back`);
      return;
    }
    const col = now.columns.find((c) => c.id === last.col.id) ?? last.col;
    const editor = col.edit?.(row);
    if (!editor) return setMessage("That cell can no longer be edited", true);
    // Someone else may have changed it since: their value is not ours to overwrite.
    if (editor.value !== last.to) return setMessage(`Not undone: ${col.label} has changed again since`, true);
    const shown = rowIndex.get(last.rowId);
    const c = columns.findIndex((x) => x.id === col.id);
    if (shown !== undefined && c >= 0) go({ r: shown, c });
    void save({ ...last, col, editor }, last.from, `${col.label} put back`);
  };

  const endEdit = (move: Move) => {
    setEditing(null);
    if (move === "leave" || !editing) return; // a click elsewhere decides where the focus goes
    focusGrid();
    const r = rowIndex.get(editing.rowId);
    const c = columns.findIndex((col) => col.id === editing.col.id);
    const [dr, dc] = { down: [1, 0], up: [-1, 0], left: [0, -1], right: [0, 1], stay: [0, 0] }[move];
    if (r !== undefined && c >= 0) go({ r: r + dr, c: c + dc });
  };
  const saveEdit = (to: CellOption, move: Move) => {
    if (!editing) return;
    const { rowId, col, editor, row } = editing;
    endEdit(move);
    void save({ rowId, rowName: columns[0].text(row), col, editor, from: optionOf(editor, col.text(row)) }, to, false);
  };

  // The row is gone from the data, not just filtered or sorted away: there is nothing left to edit.
  const editGone = React.useMemo(
    () => !!editing && !allRows.some((row) => getRowId(row) === editing.rowId),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [editing, allRows],
  );
  React.useEffect(() => {
    if (!editGone) return;
    setEditing(null);
    setMessage("That row is no longer in the list. Nothing was changed.", true);
    focusGrid();
  }, [editGone]);

  /* ------------------------------ column menu ----------------------------- */
  const [menu, setMenu] = React.useState<string | null>(null);
  const menuC = menu === null ? -1 : columns.findIndex((c) => c.id === menu);
  const menuCol: SheetColumn<T> | undefined = columns[menuC];
  const hasMenu = (c: SheetColumn<T>) => !c.widget && (c.filterable !== false || (!!c.sortable && !!onSortChange));
  // What the other filters leave, as in Excel.
  const menuValues = React.useMemo(
    () =>
      menuCol && menuCol.filterable !== false
        ? distinctValues(applyFilters(allRows, columns, filters, menuCol.id), menuCol)
        : null,
    [menuCol, allRows, columns, filters],
  );
  const closeMenu = (refocus: boolean) => {
    setMenu(null);
    if (refocus) focusGrid();
  };

  /** On screen, clamped to the visible part of the sheet. */
  const boxOf = (c: number, top: number, height: number) => {
    const el = scrollRef.current;
    if (!el || colX[c] === undefined) return null;
    const box = el.getBoundingClientRect();
    const left = c < frozen ? colX[c] : clamp(colX[c] - el.scrollLeft, frozenW, Math.max(frozenW, el.clientWidth - 40));
    return { left: box.left + left, top: box.top + top, width: colW[c], height };
  };
  const editBox = () => {
    const el = scrollRef.current;
    if (!el || !editing) return null;
    const r = rowIndex.get(editing.rowId) ?? editing.at.r;
    const top = HEADER_H + clamp(r * rowHeight - el.scrollTop, 0, Math.max(0, el.clientHeight - HEADER_H - rowHeight));
    return boxOf(columns.findIndex((c) => c.id === editing.col.id), top, rowHeight);
  };

  const open = () => {
    if (opens && activeRow !== undefined) {
      stopReturn.current?.();
      stopReturn.current = returnFocus(() => scrollRef.current);
      opens(activeRow);
    }
  };

  const activate = () => {
    if (startEdit(active, null)) return;
    if (activeCol?.widget) {
      const cell = document.getElementById(`${uid}-${active.r}-${active.c}`);
      cell?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    } else if (opens) open();
    else go({ r: active.r + 1, c: active.c });
  };

  const rangeText = () => {
    const cols = columns.slice(rect.c1, rect.c2 + 1).filter((c) => !c.widget);
    return rows.slice(rect.r1, rect.r2 + 1).map((row) => cols.map((c) => c.text(row)));
  };

  /** Handled through the copy event because navigator.clipboard is missing on plain http. */
  const copy = () => {
    const cells = rangeText();
    if (!cells.length || !cells[0].length) return;
    const text = toTSV(cells);
    const done = () => setMessage(`Copied ${cells.length} × ${cells[0].length}`);
    let handled = false;
    const onCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.clipboardData?.setData("text/plain", text);
      handled = true;
      done();
    };
    document.addEventListener("copy", onCopy, true);
    setTimeout(() => {
      document.removeEventListener("copy", onCopy, true);
      if (!handled) {
        const written = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("no clipboard"));
        written.then(done, () => setMessage("Copy was blocked by the browser"));
      }
    }, 0);
  };

  const exportCSV = () => {
    const cols = columns.filter((c) => !c.widget);
    const csv = toCSV([cols.map((c) => c.label), ...rows.map((row) => cols.map((c) => c.text(row)))]);
    // The byte order mark makes Excel read the file as UTF-8.
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exportName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage(`Exported ${rows.length.toLocaleString()} rows`);
  };

  const lastToggled = React.useRef<string | null>(null);
  const toggleRow = (id: string, checked: boolean, extend: boolean) => {
    const from = extend && lastToggled.current !== null ? rowIndex.get(lastToggled.current) : undefined;
    const to = rowIndex.get(id);
    lastToggled.current = id;
    if (from === undefined || to === undefined) onCheckedChange?.([id], checked);
    else onCheckedChange?.(rowIds.slice(Math.min(from, to), Math.max(from, to) + 1), checked);
  };
  const toggleRef = React.useRef(toggleRow);
  React.useLayoutEffect(() => {
    toggleRef.current = toggleRow;
  });
  const onToggle = React.useCallback(
    (id: string, checked: boolean, extend: boolean) => toggleRef.current(id, checked, extend),
    [],
  );

  const cycleSort = (id: string) => {
    const now = sort?.columnId === id ? sort.direction : null;
    onSortChange?.(id, now === null ? "asc" : now === "asc" ? "desc" : null);
  };

  /* ------------------------------- keyboard ------------------------------- */
  const typed = React.useRef({ text: "", at: 0 });

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as Node;
    // React also delivers keys from menus and dialogs that cells open elsewhere in the page.
    if (!e.currentTarget.contains(target)) return;
    if (target !== e.currentTarget) {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        focusGrid();
      }
      return;
    }
    stopReturn.current?.();
    if (columns.length === 0) return;
    if (e.altKey && e.key === "ArrowDown") {
      e.preventDefault();
      if (activeCol && hasMenu(activeCol)) setMenu(activeCol.id);
      return;
    }
    if (rows.length === 0) return;

    const { r, c } = active;
    const mod = e.ctrlKey || e.metaKey;
    const act = (fn: () => void) => {
      e.preventDefault();
      typed.current.text = "";
      fn();
    };

    if (e.altKey && !e.ctrlKey) return; // Ctrl+Alt is AltGr, which types characters

    const rowJump = (dir: 1 | -1) => jumpEdge((i) => !!activeCol && activeCol.text(rows[i]) !== "", r, dir, lastR);
    const colJump = (dir: 1 | -1) => jumpEdge((i) => columns[i].text(rows[r]) !== "", c, dir, lastC);
    const page = Math.max(1, Math.floor((view.height - HEADER_H) / rowHeight) - 1);

    switch (e.key) {
      case "ArrowUp":
        return act(() => go({ r: mod ? rowJump(-1) : r - 1, c }, e.shiftKey));
      case "ArrowDown":
        return act(() => go({ r: mod ? rowJump(1) : r + 1, c }, e.shiftKey));
      case "ArrowLeft":
        return act(() => go({ r, c: mod ? colJump(-1) : c - 1 }, e.shiftKey));
      case "ArrowRight":
        return act(() => go({ r, c: mod ? colJump(1) : c + 1 }, e.shiftKey));
      case "Home":
        return act(() => go({ r: mod ? 0 : r, c: 0 }, e.shiftKey));
      case "End":
        return act(() => go({ r: mod ? lastR : r, c: lastC }, e.shiftKey));
      case "PageUp":
      case "PageDown":
        if (mod) return; // switches browser tabs
        return act(() => go({ r: r + (e.key === "PageUp" ? -page : page), c }, e.shiftKey));
      case "Tab": {
        const next = c + (e.shiftKey ? -1 : 1);
        if (next >= 0 && next <= lastC) return act(() => go({ r, c: next }));
        // At the end of the row Tab leaves the sheet, skipping the controls inside its cells.
        (e.shiftKey ? beforeRef : afterRef).current?.focus({ preventScroll: true });
        return;
      }
      case "Enter":
        return act(mod ? open : activate);
      case "F2":
        return act(activate);
      case "Escape":
        if (isRange) act(() => select(active, active));
        return;
      default:
        break;
    }

    if (e.key === " " && (mod || e.shiftKey || !typed.current.text || Date.now() - typed.current.at > TYPING_PAUSE)) {
      return act(() => {
        if (mod) select({ r: lastR, c }, { r: 0, c });
        else if (e.shiftKey) select({ r, c: lastC }, { r, c: 0 });
        else if (onCheckedChange) {
          const ids = rowIds.slice(rect.r1, rect.r2 + 1);
          onCheckedChange(ids, !ids.every((id) => checkedIds?.has(id)));
        }
      });
    }

    if (mod && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === "a") act(() => select({ r: lastR, c: lastC }, { r: 0, c: 0 }));
      else if (key === "c" && !e.shiftKey) copy(); // not prevented: the browser must raise its copy event
      else if (key === "z" && !e.shiftKey) act(undoLast);
      else if (key === "f" && onFind) act(onFind);
      return;
    }

    if (e.key.length === 1 && activeCol) {
      e.preventDefault();
      if (startEdit(active, e.key)) return;
      const t = typed.current;
      t.text = Date.now() - t.at > TYPING_PAUSE ? e.key : t.text + e.key;
      t.at = Date.now();
      const from = t.text.length === 1 ? r + 1 : r;
      const hit = findPrefix((i) => activeCol.text(rows[i]), rows.length, from, t.text);
      if (hit >= 0) go({ r: hit, c });
      else setMessage(`Nothing in ${activeCol.label} starts with “${t.text}”`);
    }
  };

  /* --------------------------------- mouse -------------------------------- */
  const hit = (x: number, y: number): Pos => {
    const el = scrollRef.current!;
    const box = el.getBoundingClientRect();
    const dx = x - box.left;
    const sheetX = dx < frozenW ? dx : dx + el.scrollLeft;
    let c = 0;
    while (c < lastC && sheetX >= colX[c + 1]) c++;
    return { r: clamp(Math.floor((y - box.top - HEADER_H + el.scrollTop) / rowHeight), 0, Math.max(0, lastR)), c };
  };

  const stopDrag = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => stopDrag.current?.(), []);

  // The drag outlives the render that started it, so it calls the latest version of these.
  const live = React.useRef({ hit, select, reveal });
  React.useLayoutEffect(() => {
    live.current = { hit, select, reveal };
  });

  const track = (onMove: (x: number, y: number) => void, repeat: boolean) => {
    stopDrag.current?.();
    let at: [number, number] | null = null;
    const move = (e: MouseEvent) => {
      at = [e.clientX, e.clientY];
      onMove(...at);
    };
    // Keeps scrolling while the pointer rests outside the sheet.
    const timer = repeat ? setInterval(() => at && onMove(...at), 60) : undefined;
    const stop = () => {
      clearInterval(timer);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", stop);
      stopDrag.current = null;
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", stop);
    stopDrag.current = stop;
  };

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (e.button !== 0 || !e.currentTarget.contains(target) || rows.length === 0) return;
    const tick = target.closest(".ll-check");
    const cell = target.closest<HTMLElement>("[data-r]");
    const letter = target.closest<HTMLElement>("[data-letter]");

    if (tick || letter || target.closest("[data-corner]")) {
      e.preventDefault(); // keep the focus on the sheet
      focusGrid();
    }
    if (tick) return;
    if (target.closest("[data-corner]")) return select({ r: lastR, c: lastC }, { r: 0, c: 0 });
    if (letter) {
      const c = Number(letter.dataset.letter);
      const from = e.shiftKey ? anchor.c : c;
      select({ r: lastR, c: from }, { r: 0, c });
      return track((x, y) => {
        live.current.select({ r: lastR, c: from }, { r: 0, c: live.current.hit(x, y).c });
      }, false);
    }
    if (!cell) return;

    const r = Number(cell.dataset.r);
    const c = cell.dataset.c === undefined ? null : Number(cell.dataset.c);
    if (c !== null && inControl(target)) {
      select({ r, c }, { r, c });
      return; // the control in the cell takes the click
    }
    e.preventDefault();
    focusGrid();
    const from: Pos = e.shiftKey ? anchor : { r, c: c ?? 0 };
    if (c === null) select({ r: from.r, c: lastC }, { r, c: 0 });
    else {
      select(from, { r, c });
      reveal({ r, c });
    }
    track((x, y) => {
      const to = live.current.hit(x, y);
      if (c === null) {
        live.current.select({ r: from.r, c: lastC }, { r: to.r, c: 0 });
        live.current.reveal({ r: to.r, c: 0 });
      } else {
        live.current.select(from, to);
        live.current.reveal(to);
      }
    }, true);
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (!e.currentTarget.contains(target) || inControl(target)) return;
    if (target.closest("[data-c]") && !activeCol?.widget && (activeCol?.edit || opens)) activate();
  };

  const startResize = (e: React.MouseEvent, c: number) => {
    e.preventDefault();
    e.stopPropagation();
    const { clientX } = e;
    const id = columns[c].id;
    const w = colW[c];
    track((x) => setWidths((all) => ({ ...all, [id]: clamp(Math.round(w + x - clientX), 56, 800) })), false);
  };

  /* -------------------------------- render -------------------------------- */
  const first = clamp(view.first - OVERSCAN, 0, Math.max(0, lastR));
  const last = Math.min(lastR, view.first + Math.ceil(view.height / rowHeight) + OVERSCAN);
  const windowed = rows.slice(first, last + 1);
  const activeShown = active.r >= first && active.r <= last && rows.length > 0;
  const activeText =
    activeRow !== undefined && activeCol ? (saving[rowIds[active.r]]?.[activeCol.id] ?? activeCol.text(activeRow)) : "";
  const editable = activeRow !== undefined && !!activeCol?.edit?.(activeRow);
  const hint = editable
    ? [`Enter: ${activeCol?.editLabel ?? "Edit"}`, opensLabel && `Ctrl+Enter: ${opensLabel}`].filter(Boolean).join(" · ")
    : opensLabel && `Enter: ${opensLabel}`;

  const stats = React.useMemo(() => {
    if (!isRange) return null;
    let count = 0;
    let sum = 0;
    let numbers = 0;
    for (let c = rect.c1; c <= rect.c2; c++) {
      const col = columns[c];
      if (!col || col.widget) continue;
      for (let r = rect.r1; r <= rect.r2 && r < rows.length; r++) {
        const text = col.text(rows[r]);
        if (text === "") continue;
        count++;
        const n = col.numeric ? toNumber(text) : null;
        if (n !== null) {
          sum += n;
          numbers++;
        }
      }
    }
    return { count, sum, numbers };
  }, [isRange, rect.r1, rect.r2, rect.c1, rect.c2, rows, columns]);

  const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  return (
    <div className={className ? `ll-sheet ${className}` : "ll-sheet"}>
      <div className="ll-bar">
        <NameBox
          value={rows.length ? refOf(active) : ""}
          onGo={(text) => {
            const p = parseRef(text, active.c);
            if (!p || p.r > lastR || p.c > lastC) return false;
            go(p);
            focusGrid();
            return true;
          }}
          onLeave={focusGrid}
        />
        <span className="ll-value" title={activeText}>
          {activeText}
        </span>
      </div>

      <span ref={beforeRef} tabIndex={-1} />
      <div
        ref={scrollRef}
        className="ll-scroll"
        style={maxHeight ? { maxHeight } : undefined}
        role="grid"
        tabIndex={0}
        aria-label={label}
        aria-multiselectable
        aria-rowcount={rows.length + 1}
        aria-colcount={columns.length + 1}
        aria-activedescendant={activeShown ? `${uid}-${active.r}-${active.c}` : undefined}
        onScroll={measure}
        onKeyDown={onKeyDown}
        onMouseDown={onMouseDown}
        onDoubleClick={onDoubleClick}
      >
        <div className="ll-head" style={{ width: totalW, height: HEADER_H }} role="row" aria-rowindex={1}>
          <div className="ll-corner" data-corner style={{ width: gutter }} role="columnheader" aria-colindex={1} title="Select all (Ctrl+A)">
            #
          </div>
          {columns.map((col, c) => {
            const dir = sort?.columnId === col.id ? sort.direction : null;
            const canSort = !!col.sortable && !!onSortChange;
            return (
              <div
                key={col.id}
                className="ll-th"
                role="columnheader"
                aria-colindex={c + 2}
                aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                data-on={(c >= rect.c1 && c <= rect.c2) || undefined}
                data-frozen={c < frozen || undefined}
                data-edge={c === frozen - 1 || undefined}
                style={{ width: colW[c], left: c < frozen ? colX[c] : undefined }}
              >
                <div className="ll-letter" data-letter={c} style={{ height: LETTER_H }} aria-hidden>
                  {colLetter(c)}
                </div>
                {canSort ? (
                  <button type="button" tabIndex={-1} className="ll-label" title={`Sort by ${col.label}`} onClick={() => cycleSort(col.id)}>
                    <span>{col.label}</span>
                    {dir && <SortArrow down={dir === "desc"} />}
                  </button>
                ) : (
                  <div className="ll-label">
                    <span>{col.label}</span>
                  </div>
                )}
                {hasMenu(col) && (
                  <button
                    type="button"
                    tabIndex={-1}
                    className="ll-menu"
                    aria-label={`Sort and filter ${col.label}`}
                    aria-haspopup="dialog"
                    aria-expanded={menu === col.id}
                    title={filters[col.id] ? "Filtered" : "Sort and filter"}
                    data-filtered={!!filters[col.id] || undefined}
                    onClick={() => setMenu(menu === col.id ? null : col.id)}
                  >
                    <MenuIcon filtered={!!filters[col.id]} />
                  </button>
                )}
                <div className="ll-resize" onMouseDown={(e) => startResize(e, c)} aria-hidden />
              </div>
            );
          })}
        </div>

        {rows.length === 0 ? (
          <div className="ll-empty">
            {filtered && allRows.length > 0 ? (
              <>
                No rows match the column filters.{" "}
                <button type="button" className="ll-button" onClick={() => setFilters({})}>
                  Clear filters
                </button>
              </>
            ) : (
              empty
            )}
          </div>
        ) : (
          <div className="ll-body" role="rowgroup" style={{ width: totalW, height: rows.length * rowHeight }}>
            {windowed.map((row, i) => {
              const r = first + i;
              const inRange = r >= rect.r1 && r <= rect.r2;
              return (
                <Row
                  key={rowIds[r]}
                  uid={uid}
                  id={rowIds[r]}
                  row={row as unknown}
                  r={r}
                  columns={columns as readonly SheetColumn<unknown>[]}
                  colW={colW}
                  colX={colX}
                  gutter={gutter}
                  height={rowHeight}
                  frozen={frozen}
                  activeC={r === active.r ? active.c : -1}
                  c1={inRange ? rect.c1 : -1}
                  c2={inRange ? rect.c2 : -1}
                  checked={checkable ? !!checkedIds?.has(rowIds[r]) : null}
                  onToggle={onToggle}
                  onEdit={onEdit}
                  saving={saving[rowIds[r]]}
                />
              );
            })}
          </div>
        )}
      </div>
      <span ref={afterRef} tabIndex={-1} />

      <div className="ll-status">
        <span className="ll-count">
          {rows.length.toLocaleString()}
          {filtered && ` of ${allRows.length.toLocaleString()}`} {(filtered ? allRows : rows).length === 1 ? "row" : "rows"}
          {checkable && checkedIds && checkedIds.size > 0 && ` · ${checkedIds.size.toLocaleString()} ticked`}
        </span>
        {filtered && rows.length > 0 && (
          <button type="button" className="ll-button" onClick={() => setFilters({})}>
            Clear filters
          </button>
        )}
        <span className="ll-hint">
          <span role="status" data-bad={message.bad || undefined}>
            {message.text}
          </span>
          {!message.text && rows.length > 0 && hint}
        </span>
        {stats && (
          <span className="ll-stats">
            Count {fmt(stats.count)}
            {stats.numbers > 1 && ` · Sum ${fmt(stats.sum)} · Average ${fmt(stats.sum / stats.numbers)}`}
          </span>
        )}
        {exportName && (
          <button type="button" className="ll-button" onClick={exportCSV} disabled={rows.length === 0}>
            Save as CSV
          </button>
        )}
        <button type="button" className="ll-button" aria-expanded={showKeys} onClick={() => setShowKeys(!showKeys)}>
          Shortcuts
        </button>
      </div>
      {showKeys && (
        <dl className="ll-keys">
          {SHORTCUTS.filter(([keys]) => checkable || keys !== "Space").map(([keys, what]) => (
            <div key={keys}>
              <dt>{keys}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      )}

      {menuCol && (
        <ColumnMenu
          key={menuCol.id}
          label={menuCol.label}
          numeric={menuCol.numeric}
          values={menuValues}
          current={filters[menuCol.id]}
          sort={sort?.columnId === menuCol.id ? sort.direction : null}
          anchor={() => boxOf(menuC, LETTER_H, LABEL_H)}
          onSort={
            menuCol.sortable && onSortChange
              ? (dir) => {
                  onSortChange(menuCol.id, dir);
                  closeMenu(true);
                }
              : undefined
          }
          onApply={(values) => {
            filterColumn(menuCol.id, values);
            closeMenu(true);
          }}
          onClose={closeMenu}
        />
      )}
      {editing &&
        !editGone &&
        (editing.editor.kind === "text" ? (
          <TextPopup
            key={`${editing.rowId}:${editing.col.id}`}
            editor={editing.editor}
            initial={editing.initial}
            label={editing.col.label}
            anchor={editBox}
            onSave={(text, move) => saveEdit({ value: text, label: text }, move)}
            onClose={endEdit}
          />
        ) : (
          <ListPopup
            key={`${editing.rowId}:${editing.col.id}`}
            editor={editing.editor}
            initial={editing.initial}
            label={editing.col.editLabel ?? editing.col.label}
            title={`${editing.col.label} · ${columns[0].text(editing.row)}`}
            anchor={editBox}
            onSave={(option) => saveEdit(option, "down")}
            onClose={endEdit}
          />
        ))}
    </div>
  );
}

interface RowProps {
  uid: string;
  id: string;
  row: unknown;
  r: number;
  columns: readonly SheetColumn<unknown>[];
  colW: number[];
  colX: number[];
  gutter: number;
  height: number;
  frozen: number;
  /** Column of the active cell when it is in this row, else -1. */
  activeC: number;
  c1: number;
  c2: number;
  /** Null when rows have no checkbox. */
  checked: boolean | null;
  onToggle: (id: string, checked: boolean, extend: boolean) => void;
  onEdit: (r: number, c: number) => void;
  /** New text of this row's cells that are being saved, by column. */
  saving: Readonly<Record<string, string>> | undefined;
}

/** Memoised: moving the selection redraws only the rows it touches. */
const Row = React.memo(function Row(p: RowProps) {
  return (
    <div
      className="ll-row"
      role="row"
      aria-rowindex={p.r + 2}
      data-checked={p.checked || undefined}
      style={{ top: p.r * p.height, height: p.height }}
    >
      <div className="ll-num" role="rowheader" aria-colindex={1} data-r={p.r} data-on={p.c1 >= 0 || undefined} style={{ width: p.gutter }}>
        {p.checked !== null && (
          <input
            type="checkbox"
            className="ll-check"
            tabIndex={-1}
            checked={p.checked}
            aria-label={`Select row ${p.r + 1}`}
            onChange={(e) => p.onToggle(p.id, e.target.checked, (e.nativeEvent as MouseEvent).shiftKey === true)}
          />
        )}
        <span>{p.r + 1}</span>
      </div>
      {p.columns.map((col, c) => {
        const pending = p.saving?.[col.id];
        const text = pending ?? col.text(p.row);
        const editor = col.edit?.(p.row);
        return (
          <div
            key={col.id}
            id={`${p.uid}-${p.r}-${c}`}
            className="ll-cell"
            role="gridcell"
            aria-colindex={c + 2}
            aria-selected={c >= p.c1 && c <= p.c2}
            data-r={p.r}
            data-c={c}
            data-active={c === p.activeC || undefined}
            data-widget={col.widget || undefined}
            data-opens={(!!col.activate && !col.edit) || undefined}
            data-saving={pending !== undefined || undefined}
            aria-busy={pending !== undefined || undefined}
            aria-readonly={col.edit ? !editor : undefined}
            data-frozen={c < p.frozen || undefined}
            data-edge={c === p.frozen - 1 || undefined}
            data-align={col.align ?? (col.numeric ? "right" : undefined)}
            title={col.widget ? undefined : text || undefined}
            style={{ width: p.colW[c], left: c < p.frozen ? p.colX[c] : undefined }}
          >
            {col.render && pending === undefined ? col.render(p.row) : <span className="ll-text">{text}</span>}
            {editor?.kind === "list" && (
              <button type="button" tabIndex={-1} className="ll-caret" aria-label={col.editLabel ?? `Choose ${col.label}`} onClick={() => p.onEdit(p.r, c)}>
                <Chevron />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
});

function NameBox({ value, onGo, onLeave }: { value: string; onGo: (text: string) => boolean; onLeave: () => void }) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const [bad, setBad] = React.useState(false);
  const reset = () => {
    setDraft(null);
    setBad(false);
  };
  return (
    <input
      className="ll-name"
      aria-label="Go to cell"
      title="Type a cell or row, e.g. B120, then Enter"
      aria-invalid={bad || undefined}
      spellCheck={false}
      value={draft ?? value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setDraft(e.target.value);
        setBad(false);
      }}
      onBlur={reset}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (onGo(draft ?? value)) reset();
          else setBad(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          reset();
          onLeave();
        }
      }}
    />
  );
}

function SortArrow({ down }: { down: boolean }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d={down ? "M5 1.5v7M2 5.5l3 3 3-3" : "M5 8.5v-7M2 4.5l3-3 3 3"} />
    </svg>
  );
}

function Chevron() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M2 3.5l3 3 3-3" />
    </svg>
  );
}

function MenuIcon({ filtered }: { filtered: boolean }) {
  if (!filtered) return <Chevron />;
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
      <path d="M1 1.5h10L7.2 6.2v4.3L4.8 9V6.2z" />
    </svg>
  );
}
