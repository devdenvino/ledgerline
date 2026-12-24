import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFilters, colLetter, distinctValues, findPrefix, jumpEdge, parseRef, toCSV, toNumber, toTSV } from "./model.ts";

test("column letters run on after Z, and references read back", () => {
  assert.deepEqual([0, 25, 26, 701, 702].map(colLetter), ["A", "Z", "AA", "ZZ", "AAA"]);
  for (const c of [0, 25, 26, 701, 702]) assert.deepEqual(parseRef(`${colLetter(c)}7`, 0), { r: 6, c });
  assert.deepEqual(parseRef(" b12 ", 0), { r: 11, c: 1 });
  assert.deepEqual(parseRef("400", 3), { r: 399, c: 3 });
  for (const bad of ["", "B", "B0", "0", "1B", "B-1"]) assert.equal(parseRef(bad, 0), null);
});

test("Ctrl+arrow stops at the edges of filled runs", () => {
  const cells = [1, 1, 1, 0, 0, 1, 0, 1, 1];
  const at = (i: number) => !!cells[i];
  assert.equal(jumpEdge(at, 0, 1, 8), 2);
  assert.equal(jumpEdge(at, 2, 1, 8), 5);
  assert.equal(jumpEdge(at, 5, 1, 8), 7);
  assert.equal(jumpEdge(at, 7, 1, 8), 8);
  assert.equal(jumpEdge(at, 8, 1, 8), 8);
  assert.equal(jumpEdge(at, 8, -1, 8), 7);
  assert.equal(jumpEdge(at, 2, -1, 8), 0);
  assert.equal(jumpEdge(() => false, 3, 1, 8), 8);
});

test("typing finds the next match and wraps", () => {
  const names = ["Asha", "Bala", "Anil", "Chitra"];
  const at = (i: number) => names[i];
  assert.equal(findPrefix(at, 4, 1, "a"), 2);
  assert.equal(findPrefix(at, 4, 3, "a"), 0);
  assert.equal(findPrefix(at, 4, 0, "z"), -1);
});

test("copy and export quote separators and defuse formulas", () => {
  assert.equal(toTSV([["a", "b\tc"], ['say "hi"', "two\nlines"]]), 'a\t"b\tc"\n"say ""hi"""\t"two\nlines"');
  assert.equal(toCSV([["a,b", "-12.5"], ["=1+1", "@x"]]), '"a,b",-12.5\r\n\'=1+1,\'@x');
});

test("numbers are read with separators and symbols, text is not", () => {
  assert.equal(toNumber("1,250.50"), 1250.5);
  assert.equal(toNumber("-3%"), -3);
  for (const s of ["", "-", "12 USD", "1.2.3"]) assert.equal(toNumber(s), null);
});

const PEOPLE = [
  { name: "Rao, Asha", mentor: "Chen", skills: ["Go", "SQL"], days: "10" },
  { name: "Bala", mentor: "", skills: [], days: "9" },
  { name: "Chen", mentor: "Rao, Asha", skills: ["SQL"], days: "" },
];
type P = (typeof PEOPLE)[number];
const MENTOR = { id: "mentor", text: (p: P) => p.mentor };
const SKILLS = { id: "skills", text: (p: P) => p.skills.join(", "), filterValues: (p: P) => p.skills };
const DAYS = { id: "days", text: (p: P) => p.days };
const names = (rows: readonly P[]) => rows.map((p) => p.name);

test("filters combine, and handle commas, blanks and cells with several values", () => {
  const cols = [MENTOR, SKILLS, DAYS];
  assert.equal(applyFilters(PEOPLE, cols, {}), PEOPLE);
  assert.deepEqual(names(applyFilters(PEOPLE, cols, { mentor: ["Rao, Asha", ""] })), ["Bala", "Chen"]);
  assert.deepEqual(names(applyFilters(PEOPLE, cols, { skills: ["SQL"] })), ["Rao, Asha", "Chen"]);
  assert.deepEqual(names(applyFilters(PEOPLE, cols, { skills: [""] })), ["Bala"]);
  assert.deepEqual(names(applyFilters(PEOPLE, cols, { skills: ["SQL"], mentor: ["Chen"] })), ["Rao, Asha"]);
  assert.equal(applyFilters(PEOPLE, cols, { skills: ["SQL"] }, "skills").length, 3);
  assert.equal(applyFilters(PEOPLE, [DAYS], { mentor: ["Chen"] }).length, 3, "a hidden column does not filter");
});

test("filter values are counted once per row, by size, blanks last", () => {
  assert.deepEqual(distinctValues(PEOPLE, SKILLS), [
    { value: "Go", count: 1 },
    { value: "SQL", count: 2 },
    { value: "", count: 1 },
  ]);
  assert.deepEqual(distinctValues(PEOPLE, DAYS).map((v) => v.value), ["9", "10", ""]);
});
