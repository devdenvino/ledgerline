/* ------------------------------------------------------------------ */
/* Ledgerline core model: columns, cells, formulas, formats, storage   */
/* ------------------------------------------------------------------ */

export type ColType =
  | "text"
  | "number"
  | "currency"
  | "percent"
  | "date"
  | "select"
  | "boolean"
  | "formula";

export interface ColumnDef {
  id: string;
  label: string;
  type: ColType;
  width: number;
  options?: string[];
  /** formula template, `{r}` replaced with the cell's own storage row number */
  formula?: string;
  align?: "left" | "right" | "center";
}

export type CellValue = string | number | boolean | null;

export interface Sheet {
  id: string;
  name: string;
  rows: string[]; // ordered row ids (storage order — formula refs resolve here)
  cells: Record<string, CellValue>; // key: `${rowId}|${colId}`
}

export const cellKey = (rowId: string, colId: string) => `${rowId}|${colId}`;

export const COLUMNS: ColumnDef[] = [
  { id: "sku", label: "SKU", type: "text", width: 104 },
  { id: "product", label: "Product", type: "text", width: 196 },
  {
    id: "category",
    label: "Category",
    type: "select",
    width: 128,
    options: ["Brewers", "Grinders", "Kettles", "Filters", "Accessories"],
  },
  { id: "units", label: "Units", type: "number", width: 84, align: "right" },
  { id: "cost", label: "Unit Cost", type: "currency", width: 108, align: "right" },
  { id: "price", label: "Price", type: "currency", width: 100, align: "right" },
  { id: "margin", label: "Margin", type: "formula", width: 88, formula: "=(F{r}-E{r})/F{r}", align: "right" },
  { id: "value", label: "Stock Value", type: "formula", width: 120, formula: "=D{r}*E{r}", align: "right" },
  {
    id: "status",
    label: "Status",
    type: "select",
    width: 124,
    options: ["In Stock", "Low Stock", "Out of Stock"],
  },
  { id: "reorder", label: "Reorder Date", type: "date", width: 122 },
  { id: "active", label: "Active", type: "boolean", width: 72, align: "center" },
];

export const colLetter = (i: number): string => {
  let n = i;
  let s = "";
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
};

export const defaultAlign = (t: ColType) =>
  t === "number" || t === "currency" || t === "percent" || t === "formula"
    ? "right"
    : t === "boolean"
      ? "center"
      : "left";

/* ------------------------------- sample ------------------------------- */

let uid = 0;
export const nextId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(uid++).toString(36)}`;

const SAMPLE: Array<
  [string, string, string, number, number, number, string, string, boolean]
> = [
  ["CL-1001", "V60 Ceramic Dripper 02", "Brewers", 148, 11.4, 24.0, "In Stock", "2026-04-12", true],
  ["CL-1002", "Hario Paper Filters ×100", "Filters", 620, 2.1, 6.5, "In Stock", "2026-03-28", true],
  ["CL-1014", "Comandante C40 Grinder", "Grinders", 26, 189.0, 259.0, "Low Stock", "2026-03-02", true],
  ["CL-1020", "Fellow Stagg EKG Kettle", "Kettles", 41, 95.0, 149.5, "In Stock", "2026-05-01", true],
  ["CL-1023", "Acaia Pearl Scale", "Accessories", 18, 118.0, 174.0, "Low Stock", "2026-02-20", true],
  ["CL-1031", "Chemex Classic 6-Cup", "Brewers", 73, 24.5, 44.9, "In Stock", "2026-06-15", true],
  ["CL-1036", "Baratza Encore ESP", "Grinders", 34, 148.0, 199.95, "In Stock", "2026-04-30", true],
  ["CL-1040", "Kalita Wave 185 SS", "Brewers", 57, 21.0, 38.0, "In Stock", "2026-05-22", true],
  ["CL-1042", "Able Kone Reusable Filter", "Filters", 0, 16.0, 29.99, "Out of Stock", "2026-02-14", false],
  ["CL-1055", "Fellow Prismo Attachment", "Accessories", 89, 17.0, 29.0, "In Stock", "2026-07-04", true],
  ["CL-1061", "Timemore Chestnut C3", "Grinders", 64, 44.0, 64.0, "In Stock", "2026-04-08", true],
  ["CL-1068", "Hario Buono Kettle 1.2L", "Kettles", 22, 32.0, 48.5, "Low Stock", "2026-03-11", true],
  ["CL-1075", "Origami Dripper S (AS)", "Brewers", 95, 14.5, 27.0, "In Stock", "2026-08-01", true],
  ["CL-1082", "Aeropress XL Bundle", "Brewers", 112, 28.0, 49.95, "In Stock", "2026-05-17", true],
];

const DEMO_ROASTERS: Array<[string, string, string, number, number, number, string, string, boolean]> = [
  ["RB-201", "Hario V60 Starter Kit", "Brewers", 64, 9.8, 19.5, "In Stock", "2026-03-19", true],
  ["RB-202", "Brewista Gooseneck Kettle 1L", "Kettles", 38, 26.0, 44.0, "In Stock", "2026-04-02", true],
  ["RB-214", "Clever Dripper L + Filters", "Brewers", 52, 13.5, 26.0, "In Stock", "2026-05-11", true],
  ["RB-221", "1Zpresso K-Ultra Grinder", "Grinders", 11, 148.0, 209.0, "Low Stock", "2026-02-27", true],
  ["RB-230", "Fellow Prismo + AeroPress", "Brewers", 3, 39.0, 59.0, "Low Stock", "2026-06-01", false],
  ["RB-233", "Brewista Ratio Scale", "Accessories", 47, 34.0, 59.0, "In Stock", "2026-04-25", true],
  ["RB-240", "Melitta Paper #4 ×360", "Filters", 210, 3.4, 8.99, "In Stock", "2026-03-30", true],
  ["RB-248", "Bialetti Moka Express 6-cup", "Brewers", 0, 21.0, 34.5, "Out of Stock", "2026-02-18", false],
];

const DEMO_TEA: Array<[string, string, string, number, number, number, string, string, boolean]> = [
  ["TH-01", "Gaiwan + Cha Hai Set", "Brewers", 84, 11.0, 22.0, "In Stock", "2026-04-05", true],
  ["TH-02", "Cast Iron Tetsubin 900ml", "Kettles", 29, 55.0, 96.0, "Low Stock", "2026-03-08", true],
  ["TH-03", "Matcha Whisk Chasen Set", "Accessories", 16, 12.0, 24.0, "In Stock", "2026-07-12", true],
  ["TH-04", "Glass Teapot w/ Infuser", "Kettles", 12, 18.0, 32.0, "In Stock", "2026-05-28", true],
  ["TH-05", "Porcelain Gaiwan 150ml", "Brewers", 0, 9.0, 18.0, "Out of Stock", "2026-02-22", false],
  ["TH-06", "Tea Filter Papers ×200", "Filters", 41, 3.2, 7.5, "In Stock", "2026-04-17", true],
];

export type DemoKind = "roasters" | "tea" | "empty";

export function makeDemoWorkbook(kind: DemoKind): WorkbookFile {
  const src = kind === "roasters" ? DEMO_ROASTERS : kind === "tea" ? DEMO_TEA : [];
  const rows: string[] = [];
  const cells: Record<string, CellValue> = {};
  src.forEach((r, i) => {
    const rowId = `d${i + 1}`;
    rows.push(rowId);
    const [sku, product, category, units, cost, price, status, reorder, active] = r;
    cells[cellKey(rowId, "sku")] = sku;
    cells[cellKey(rowId, "product")] = product;
    cells[cellKey(rowId, "category")] = category;
    cells[cellKey(rowId, "units")] = units;
    cells[cellKey(rowId, "cost")] = cost;
    cells[cellKey(rowId, "price")] = price;
    cells[cellKey(rowId, "status")] = status;
    cells[cellKey(rowId, "reorder")] = reorder;
    cells[cellKey(rowId, "active")] = active;
  });
  const name = kind === "roasters" ? "Roaster Stock" : kind === "tea" ? "Tea House" : "Blank Sheet";
  return {
    v: 1,
    sheets: [{ id: "demo_1", name, rows, cells }],
    activeId: "demo_1",
    widths: Object.fromEntries(COLUMNS.map((c) => [c.id, c.width])),
  };
}

export function makeSampleSheet(): Sheet {
  const rows: string[] = [];
  const cells: Record<string, CellValue> = {};
  SAMPLE.forEach((r, i) => {
    const rowId = `r${i + 1}`;
    rows.push(rowId);
    const [sku, product, category, units, cost, price, status, reorder, active] = r;
    cells[cellKey(rowId, "sku")] = sku;
    cells[cellKey(rowId, "product")] = product;
    cells[cellKey(rowId, "category")] = category;
    cells[cellKey(rowId, "units")] = units;
    cells[cellKey(rowId, "cost")] = cost;
    cells[cellKey(rowId, "price")] = price;
    cells[cellKey(rowId, "status")] = status;
    cells[cellKey(rowId, "reorder")] = reorder;
    cells[cellKey(rowId, "active")] = active;
  });
  return { id: "sheet_1", name: "Inventory", rows, cells };
}

/* ------------------------------ formulas ------------------------------ */

export class FormulaError extends Error {}

export type EvalResult = { ok: true; value: number } | { ok: false; code: string };

const LETTERS: Record<string, string> = {};
for (const c of COLUMNS) LETTERS[colLetter(COLUMNS.indexOf(c))] = c.id;

/** Resolve refs like `F2` against storage row order. Return undefined for #REF!. */
export function makeResolver(sheet: Sheet) {
  return (ref: string): CellValue | undefined => {
    const m = ref.match(/^([A-Z]+)(\d+)$/);
    if (!m) return undefined;
    const colId = LETTERS[m[1]];
    const rowId = sheet.rows[Number(m[2]) - 1];
    if (!colId || !rowId) return undefined;
    return sheet.cells[cellKey(rowId, colId)] ?? null;
  };
}

export function evaluateFormula(expr: string, resolve: (ref: string) => CellValue | undefined, depth = 0): EvalResult {
  if (depth > 30) return { ok: false, code: "#CYCLE!" };
  let i = 0;
  const skip = () => {
    while (expr[i] === " ") i++;
  };
  function parseExpr(): number {
    let v = parseTerm();
    for (;;) {
      skip();
      const ch = expr[i];
      if (ch !== "+" && ch !== "-") return v;
      i++;
      const r = parseTerm();
      v = ch === "+" ? v + r : v - r;
    }
  }
  function parseTerm(): number {
    let v = parseFactor();
    for (;;) {
      skip();
      const ch = expr[i];
      if (ch !== "*" && ch !== "/") return v;
      i++;
      const r = parseFactor();
      if (ch === "/") {
        if (r === 0) throw new FormulaError("#DIV/0!");
        v = v / r;
      } else v = v * r;
    }
  }
  function parseFactor(): number {
    skip();
    const ch = expr[i];
    if (ch === "(") {
      i++;
      const v = parseExpr();
      skip();
      if (expr[i] !== ")") throw new FormulaError("#ERR");
      i++;
      return v;
    }
    if (ch === "-") {
      i++;
      return -parseFactor();
    }
    const rest = expr.slice(i);
    const m = rest.match(/^([A-Za-z]{1,3}[1-9]\d*)|^(\d+(?:\.\d+)?)/);
    if (!m) throw new FormulaError("#ERR");
    i += m[0].length;
    if (m[2] !== undefined) return parseFloat(m[2]);
    const ref = m[1].toUpperCase();
    const val = resolve(ref);
    if (val === undefined) throw new FormulaError("#REF!");
    if (val === null || val === "") return 0;
    if (typeof val === "number") return val;
    if (typeof val === "boolean") return val ? 1 : 0;
    if (typeof val === "string" && val.startsWith("=")) {
      const r = evaluateFormula(val.slice(1), resolve, depth + 1);
      if (!r.ok) throw new FormulaError(r.code);
      return r.value;
    }
    const n = parseFloat(String(val).replace(/[$,%\s]/g, ""));
    if (Number.isNaN(n)) throw new FormulaError("#VALUE!");
    return n;
  }
  try {
    const v = parseExpr();
    skip();
    if (i < expr.length) return { ok: false, code: "#ERR" };
    return Number.isFinite(v) ? { ok: true, value: v } : { ok: false, code: "#DIV/0!" };
  } catch (e) {
    return { ok: false, code: e instanceof FormulaError ? e.message : "#ERR" };
  }
}

/** Shift row numbers in refs by `dr` and letters by `dc` (for drag-fill). */
export function shiftFormula(expr: string, dr: number, dc: number): string {
  return expr.replace(/[A-Za-z]{1,3}[1-9]\d*/g, (ref) => {
    const m = ref.match(/^([A-Za-z]+)(\d+)$/)!;
    let colIdx = 0;
    for (const ch of m[1].toUpperCase()) colIdx = colIdx * 26 + (ch.charCodeAt(0) - 64);
    colIdx = Math.max(1, colIdx - 1 + dc);
    const row = Math.max(1, Number(m[2]) + dr);
    let s = "";
    let n = colIdx - 1;
    do {
      s = String.fromCharCode(65 + (n % 26)) + s;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return s + row;
  });
}

export function formulaFor(col: ColumnDef, storageRowNumber: number): string {
  return (col.formula ?? "").split("{r}").join(String(storageRowNumber));
}

/* ----------------------------- formatting ----------------------------- */

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatValue(col: ColumnDef, v: CellValue): string {
  if (v === null || v === "") return "";
  switch (col.type) {
    case "currency":
      return typeof v === "number" ? usd.format(v) : String(v);
    case "number":
      return typeof v === "number" ? num.format(v) : String(v);
    case "percent":
      return typeof v === "number"
        ? `${num.format(Math.round(v * 10000) / 100)}%`
        : String(v);
    case "date": {
      const d = new Date(`${v}T00:00:00`);
      if (Number.isNaN(d.getTime())) return String(v);
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
    case "boolean":
      return v ? "TRUE" : "FALSE";
    default:
      return String(v);
  }
}

/** Raw string used to seed the in-cell editor. */
export function rawForEdit(col: ColumnDef, v: CellValue): string {
  if (v === null || v === "") return "";
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (col.type === "percent") return String(Math.round(v * 10000) / 100);
  return String(v);
}

/* ------------------------------- parsing ------------------------------ */

export type ParseResult = { ok: true; value: CellValue } | { ok: false; message: string };

export function parseInput(col: ColumnDef, raw: string): ParseResult {
  const t = raw.trim();
  if (t === "") return { ok: true, value: null };
  switch (col.type) {
    case "number":
    case "currency": {
      const n = Number(t.replace(/[$,\s]/g, ""));
      if (t !== "" && Number.isNaN(n)) return { ok: false, message: `“${t}” isn’t a number` };
      return { ok: true, value: n };
    }
    case "percent": {
      const n = Number(t.replace(/[%\s]/g, ""));
      if (Number.isNaN(n)) return { ok: false, message: `“${t}” isn’t a percentage` };
      return { ok: true, value: n / 100 };
    }
    case "date": {
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : new Date(t).toISOString().slice(0, 10);
      if (Number.isNaN(new Date(iso).getTime())) return { ok: false, message: `“${t}” isn’t a valid date` };
      return { ok: true, value: iso };
    }
    case "boolean":
      return { ok: true, value: /^(1|true|yes|y)$/i.test(t) };
    case "select":
      return { ok: true, value: t };
    default:
      return { ok: true, value: t };
  }
}

/* ------------------------------ clipboard ----------------------------- */

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function toCSV(header: string[], rows: string[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function toTSV(rows: string[][]): string {
  return rows.map((r) => r.join("\t")).join("\n");
}

export function parseTSV(text: string): string[][] {
  return text
    .replace(/\r/g, "")
    .replace(/\n$/, "")
    .split("\n")
    .filter((l) => l.length > 0)
    .map((l) => l.split("\t"));
}

/* ------------------------------- storage ------------------------------ */

export interface WorkbookFile {
  v: number;
  sheets: Sheet[];
  activeId: string;
  widths: Record<string, number>;
}

const LS_KEY = "ledgerline.workbook.v1";

export function loadWorkbook(): WorkbookFile {
  const fallback: WorkbookFile = {
    v: 1,
    sheets: [makeSampleSheet()],
    activeId: "sheet_1",
    widths: Object.fromEntries(COLUMNS.map((c) => [c.id, c.width])),
  };
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as WorkbookFile;
    if (!parsed?.sheets?.length || !parsed.sheets.every((s) => Array.isArray(s.rows) && s.cells)) return fallback;
    return {
      ...fallback,
      ...parsed,
      widths: { ...fallback.widths, ...(parsed.widths ?? {}) },
    };
  } catch {
    return fallback;
  }
}

export function saveWorkbook(file: WorkbookFile): boolean {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(file));
    return true;
  } catch {
    return false;
  }
}
