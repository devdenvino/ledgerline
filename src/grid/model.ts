/* Pure helpers behind the grid: no React and no DOM, so they are tested directly. */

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

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

export const rectOf = (a: Pos, b: Pos): Rect => ({
  r1: Math.min(a.r, b.r),
  c1: Math.min(a.c, b.c),
  r2: Math.max(a.r, b.r),
  c2: Math.max(a.c, b.c),
});

/** 0 → A, 25 → Z, 26 → AA. */
export const colLetter = (i: number): string => {
  let n = i;
  let s = "";
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
};

export const refOf = (p: Pos) => `${colLetter(p.c)}${p.r + 1}`;

/** "C40" → a cell, "40" → that row in the current column. Null when it is not a reference. */
export function parseRef(ref: string, currentCol: number): Pos | null {
  const m = ref.trim().toUpperCase().match(/^([A-Z]{0,3})(\d{1,9})$/);
  if (!m || Number(m[2]) < 1) return null;
  let c = 0;
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
  return { r: Number(m[2]) - 1, c: m[1] ? c - 1 : currentCol };
}

/**
 * Where Ctrl+arrow lands, as in Excel: the end of the current run of filled cells, or the next
 * filled cell when the neighbour is empty, or the edge of the sheet.
 */
export function jumpEdge(filled: (i: number) => boolean, from: number, dir: 1 | -1, last: number): number {
  const end = dir > 0 ? last : 0;
  if (from === end) return from;
  let i = from + dir;
  if (filled(from) && filled(i)) {
    while (i !== end && filled(i + dir)) i += dir;
    return i;
  }
  while (i !== end && !filled(i)) i += dir;
  return i;
}

/** The next row, wrapping around, whose text starts with what was typed. -1 when there is none. */
export function findPrefix(textAt: (r: number) => string, count: number, from: number, typed: string): number {
  const q = typed.toLowerCase();
  for (let i = 0; i < count; i++) {
    const r = (from + i) % count;
    if (textAt(r).toLowerCase().startsWith(q)) return r;
  }
  return -1;
}

export function toNumber(text: string): number | null {
  const s = text.replace(/[,\s%$€£₹]/g, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return Number(s);
}

/** A cell that starts like a formula would run when opened in a spreadsheet, so make it plain text. */
const inert = (s: string) => (/^[=+\-@\t\r]/.test(s) && toNumber(s) === null ? `'${s}` : s);

const quoteIf = (special: RegExp) => (s: string) => {
  const v = inert(s);
  return special.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};
const tsvCell = quoteIf(/["\t\r\n]/);
const csvCell = quoteIf(/[",\r\n]/);

export const toTSV = (rows: string[][]) => rows.map((r) => r.map(tsvCell).join("\t")).join("\n");
export const toCSV = (rows: string[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

/* -------------------------------- filters --------------------------------- */

/** By column id: the values to keep. "" stands for blank cells. */
export type Filters = Readonly<Record<string, readonly string[]>>;

interface FilterColumn<T> {
  id: string;
  text: (row: T) => string;
  filterValues?: (row: T) => readonly string[];
}

/** What a cell counts as in its column's filter. Never empty: a cell without values is a blank. */
export function valuesOf<T>(col: FilterColumn<T>, row: T): readonly string[] {
  const values = col.filterValues?.(row) ?? [col.text(row)];
  return values.length ? values : [""];
}

/** Rows that pass every filter. A filter on a column that is not shown has no effect. */
export function applyFilters<T>(
  rows: readonly T[],
  columns: readonly FilterColumn<T>[],
  filters: Filters,
  except?: string,
): readonly T[] {
  const tests = columns
    .filter((c) => filters[c.id] && c.id !== except)
    .map((c) => ({ c, keep: new Set(filters[c.id]) }));
  if (tests.length === 0) return rows;
  return rows.filter((row) => tests.every(({ c, keep }) => valuesOf(c, row).some((v) => keep.has(v))));
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Text order with numbers by size, and blanks last. */
export const compareText = (a: string, b: string) =>
  a === "" || b === "" ? Number(a === "") - Number(b === "") : collator.compare(a, b);

/** Each different value in a column with the number of rows that have it. */
export function distinctValues<T>(rows: readonly T[], col: FilterColumn<T>): { value: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) for (const v of new Set(valuesOf(col, row))) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => compareText(a.value, b.value));
}
