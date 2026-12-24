import * as React from "react";
import type { SortDirection } from "./DataSheet";
import { applyFilters, compareText, type Filters } from "./model";

export interface SheetSort {
  columnId: string;
  direction: SortDirection;
}

/** Header filters, and the sort on columns the app's table does not have. */
export interface SheetState {
  filters: Filters;
  sort: SheetSort | null;
  /** Rows edited since the filters were set. They stay, so that an edit does not make its row vanish. */
  kept: ReadonlySet<string>;
  setFilters: (next: Filters) => void;
  setSort: (next: SheetSort | null) => void;
  keep: (rowId: string) => void;
}

interface StateColumn<T> {
  id: string;
  label: string;
  text?: (row: T) => string;
  filterValues?: (row: T) => readonly string[];
}

/** Per page: the same table for another account or tribe has other values to filter by. */
const filterKey = (key: string | undefined) =>
  key && typeof location !== "undefined" ? `ledgerline:${key}:filters:${location.pathname}` : null;

function loadFilters(key: string | null): Filters {
  if (!key) return {};
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(key) ?? "{}");
    if (!v || typeof v !== "object") return {};
    return Object.fromEntries(
      Object.entries(v).filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((x) => typeof x === "string")),
    );
  } catch {
    return {};
  }
}

const start = (key: string | null) => ({
  key,
  filters: loadFilters(key),
  sort: null as SheetSort | null,
  kept: new Set<string>() as ReadonlySet<string>,
});

/**
 * Holds a sheet's filters and sort outside the sheet, so that another view of the same rows can follow
 * them with `arrangeRows`. Pass it to the sheet as `state`. Filters are kept per page until the tab closes.
 */
export function useSheetState(storageKey?: string): SheetState {
  const key = filterKey(storageKey);
  const [held, setHeld] = React.useState(() => start(key));
  if (held.key !== key) setHeld(start(key));
  const { filters, sort, kept } = held;

  return React.useMemo(
    () => ({
      filters,
      sort,
      kept,
      setFilters: (next) => {
        setHeld((h) => ({ ...h, filters: next, kept: new Set() }));
        if (!key) return;
        try {
          sessionStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* storage is full or blocked: the filters last until the page closes */
        }
      },
      setSort: (next) => setHeld((h) => (h.sort === next ? h : { ...h, sort: next })),
      keep: (rowId) =>
        setHeld((h) => (Object.keys(h.filters).length ? { ...h, kept: new Set(h.kept).add(rowId) } : h)),
    }),
    [filters, sort, kept, key],
  );
}

const textOf = <T,>(c: StateColumn<T>) => ({ id: c.id, text: (row: T) => c.text?.(row) ?? "", filterValues: c.filterValues });

/** The rows a sheet with this state shows, in its order. Pass only the columns that are visible. */
export function arrangeRows<T>(
  rows: readonly T[],
  columns: readonly StateColumn<T>[],
  { filters, kept, sort }: Pick<SheetState, "filters" | "kept" | "sort">,
  getRowId: (row: T) => string,
): readonly T[] {
  let out = applyFilters(rows, columns.map(textOf), filters);
  if (out !== rows && kept.size > 0) {
    const passing = new Set(out);
    out = rows.filter((row) => passing.has(row) || kept.has(getRowId(row)));
  }
  const text = sort && columns.find((c) => c.id === sort.columnId)?.text;
  if (!text) return out;
  const sign = sort.direction === "asc" ? 1 : -1;
  return out
    .map((row) => ({ row, key: text(row) }))
    .sort((a, b) => (a.key === "" || b.key === "" ? compareText(a.key, b.key) : sign * compareText(a.key, b.key)))
    .map((x) => x.row);
}

/** For the other view: which header filters and sort are active, each with a button to remove it. */
export function SheetStateBar<T>({
  state,
  columns,
  sort = state.sort,
  onClearSort = () => state.setSort(null),
}: {
  state: SheetState;
  columns: readonly StateColumn<T>[];
  /** A sort that the other view cannot show in its own headers. */
  sort?: SheetSort | null;
  onClearSort?: () => void;
}) {
  const active = columns.filter((c) => state.filters[c.id]);
  const sorted = sort && columns.find((c) => c.id === sort.columnId);
  if (active.length === 0 && !sorted) return null;
  return (
    <div className="ll-active" role="group" aria-label="Filters and sort from the sheet">
      {active.map((c) => {
        const values = state.filters[c.id];
        const what = values.length === 1 ? values[0] || "(Blanks)" : `${values.length.toLocaleString()} values`;
        return (
          <button
            key={c.id}
            type="button"
            className="ll-chip"
            title={values.slice(0, 20).map((v) => v || "(Blanks)").join("\n")}
            aria-label={`Remove filter ${c.label}: ${what}`}
            onClick={() => {
              const { [c.id]: _old, ...others } = state.filters;
              state.setFilters(others);
            }}
          >
            <span>{`${c.label}: ${what}`}</span>
            <Cross />
          </button>
        );
      })}
      {sorted && (
        <button type="button" className="ll-chip" aria-label={`Remove sort by ${sorted.label}`} onClick={onClearSort}>
          <span>{`Sorted by ${sorted.label}${sort.direction === "desc" ? ", descending" : ""}`}</span>
          <Cross />
        </button>
      )}
    </div>
  );
}

function Cross() {
  return (
    <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M1 1l6 6M7 1L1 7" />
    </svg>
  );
}
