import * as React from "react";
import { Link } from "react-router-dom";
import { getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { TableSheet, type DataSheetHandle, type ListEditor, type TableSheetColumn } from "../grid";
import { ThemeToggleButton } from "../lib/theme";

interface Member {
  id: string;
  name: string;
  team: string;
  mentor: string;
  city: string;
  hours: number;
}

const FIRST = ["Asha", "Bala", "Chen", "Divya", "Elena", "Farid", "Grace", "Hugo", "Ines", "Jonas"];
const LAST = ["Rao", "Silva", "Novak", "Khan", "Berg", "Okafor", "Mori", "Lund"];
const MEMBERS: Member[] = Array.from({ length: 5000 }, (_, i) => ({
  id: String(100001 + i),
  name: `${FIRST[(i * 7) % 10]} ${LAST[(i * 3) % 8]}`,
  team: ["Atlas", "Borealis", "Cobalt", "Delta"][i % 4],
  mentor: i % 9 === 0 ? "" : `${FIRST[(i * 3) % 10]} ${LAST[(i * 5) % 8]}`,
  city: ["Pune", "Lisbon", "Osaka", "Austin", "Kraków"][i % 5],
  hours: (i * 37) % 180,
}));

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const TABLE_COLUMNS: ColumnDef<Member>[] = (["id", "name", "team", "mentor", "city", "hours"] as const).map((k) => ({
  accessorKey: k,
}));

export function SheetPage() {
  const [members, setMembers] = React.useState(MEMBERS);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [opened, setOpened] = React.useState<Member | null>(null);
  const sheet = React.useRef<DataSheetHandle>(null);
  const search = React.useRef<HTMLInputElement>(null);

  const columns = React.useMemo<TableSheetColumn<Member>[]>(() => {
    // Stands in for a server: slow to answer, and it refuses one city.
    const save = async (id: string, patch: Partial<Member>) => {
      await wait(400);
      if (patch.city === "Atlantis") throw new Error("Atlantis has no office");
      setMembers((all) => all.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    };
    const mentorOf = (m: Member): ListEditor => ({
      kind: "list",
      value: m.mentor,
      placeholder: "Search mentors…",
      load: async (query) => {
        await wait(query ? 300 : 100);
        const names = FIRST.flatMap((f) => LAST.map((l) => `${f} ${l}`)).filter((n) => n !== m.name);
        const option = (n: string) => ({ value: n, label: n });
        if (query) return [{ options: names.filter((n) => n.toLowerCase().includes(query.toLowerCase())).slice(0, 20).map(option) }];
        return [
          {
            label: "Suggested",
            options: names
              .slice(Number(m.id) % 60, (Number(m.id) % 60) + 3)
              .map((n, i) => ({ ...option(n), badge: `${94 - i * 7}%`, detail: `${i + 1} of 5 assigned, same team` })),
          },
          { options: [{ value: "", label: "Unassigned" }] },
        ];
      },
      commit: (o) => save(m.id, { mentor: o.value }),
    });
    return [
      { id: "name", label: "Name", width: 200, text: (m) => m.name, activate: setOpened, activateLabel: "Open member" },
      { id: "id", label: "ID", width: 100, text: (m) => m.id },
      { id: "team", label: "Team", width: 130, text: (m) => m.team },
      { id: "mentor", label: "Mentor", width: 200, text: (m) => m.mentor, edit: mentorOf, editLabel: "Choose mentor" },
      { id: "city", label: "City", width: 130, text: (m) => m.city, edit: (m) => ({ kind: "text", value: m.city, check: (t) => (t ? null : "A city is needed"), commit: (city) => save(m.id, { city }) }) },
      { id: "hours", label: "Hours", width: 100, numeric: true, text: (m) => String(m.hours) },
    ];
  }, []);

  const table = useReactTable({
    data: members,
    columns: TABLE_COLUMNS,
    getRowId: (m) => m.id,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <header className="flex items-center gap-4">
        <h1 className="font-display text-xl font-semibold">Long lists</h1>
        <Link to="/" className="text-sm underline">Workbench</Link>
        <Link to="/component" className="text-sm underline">Component docs</Link>
        <span className="ml-auto"><ThemeToggleButton /></span>
      </header>
      <input
        ref={search}
        value={globalFilter}
        onChange={(e) => setGlobalFilter(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown") return;
          e.preventDefault();
          sheet.current?.focus();
        }}
        placeholder="Search members…"
        aria-label="Search members"
        className="h-9 w-72 rounded border border-border bg-surface px-3 text-sm"
      />
      <div className="overflow-hidden rounded border border-border">
        <TableSheet
          table={table}
          columns={columns}
          label="Members"
          selectable
          apiRef={sheet}
          onFind={() => search.current?.focus()}
          exportName="members"
          storageKey="demo"
          empty="No members match"
        />
      </div>
      <p className="text-sm" aria-live="polite">{opened && `Opened ${opened.name} (${opened.id})`}</p>
    </div>
  );
}
