import * as React from "react";
import { DataSheet, type DataSheetProps, type SheetColumn, type SortDirection } from "./DataSheet";
import { arrangeRows, useSheetState } from "./state";

/* The parts of a TanStack Table v8 instance that are used. Declared here so that this package neither
   depends on it nor clashes with the app's copy of its types. */

interface TableColumnLike {
  id: string;
  columnDef: { cell?: unknown };
  getIsVisible(): boolean;
  getCanSort(): boolean;
  getIsSorted(): false | SortDirection;
  toggleSorting(desc?: boolean): void;
  clearSorting(): void;
}

interface TableRowLike<T> {
  id: string;
  original: T;
  getAllCells(): { column: { id: string }; getContext(): unknown }[];
}

export interface TableLike<T> {
  getPrePaginationRowModel(): { rows: TableRowLike<T>[] };
  getAllLeafColumns(): TableColumnLike[];
  getState(): { rowSelection: Record<string, boolean> };
  setRowSelection(updater: (old: Record<string, boolean>) => Record<string, boolean>): void;
}

/**
 * A sheet column. When `id` is also a column of the table, sorting and visibility follow the table;
 * otherwise it appears in the sheet only, and the sheet sorts it by its text.
 */
export interface TableSheetColumn<T> extends Omit<SheetColumn<T>, "text" | "sortable"> {
  /** Required, except for a `widget`, which draws the table column's own cell. */
  text?: (row: T) => string;
}

export interface TableSheetProps<T>
  extends Omit<
    DataSheetProps<T>,
    "rows" | "columns" | "getRowId" | "sort" | "onSortChange" | "checkedIds" | "onCheckedChange"
  > {
  table: TableLike<T>;
  /** In sheet order. Table columns that are not listed do not appear. */
  columns: readonly TableSheetColumn<T>[];
  /** Tick boxes that drive the table's row selection. Give the table a `getRowId` too. */
  selectable?: boolean;
}

/** Shows a TanStack table as a sheet: all filtered and sorted rows, without pages. */
export function TableSheet<T>({ table, columns, selectable, onRowActivate, ...rest }: TableSheetProps<T>) {
  const { rows: tableRows } = table.getPrePaginationRowModel();
  const { rowSelection } = table.getState();
  const leaf = table.getAllLeafColumns();
  const hidden = leaf.filter((c) => !c.getIsVisible()).map((c) => c.id).join("\0");

  const sheetColumns = React.useMemo(() => {
    const byId = new Map(leaf.map((c) => [c.id, c]));
    return columns
      .filter((c) => byId.get(c.id)?.getIsVisible() ?? true)
      .map((c): SheetColumn<TableRowLike<T>> => {
        const { text, render, activate, edit, filterValues, ...common } = c;
        const source = byId.get(c.id);
        const own = c.widget && !render ? source?.columnDef.cell : undefined;
        return {
          ...common,
          sortable: !c.widget && (source ? source.getCanSort() : true),
          text: (row) => text?.(row.original) ?? "",
          activate: activate && ((row) => activate(row.original)),
          edit: edit && ((row) => edit(row.original)),
          filterValues: filterValues && ((row) => filterValues(row.original)),
          render: render
            ? (row) => render(row.original)
            : typeof own === "function"
              ? (row) => {
                  const cell = row.getAllCells().find((x) => x.column.id === c.id);
                  return cell && React.createElement(own as React.ComponentType<object>, cell.getContext() as object);
                }
              : undefined,
        };
      });
    // `leaf` is derived from the table; its visibility is what can change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, columns, hidden]);

  const checkedIds = React.useMemo(
    () => new Set(Object.keys(rowSelection).filter((id) => rowSelection[id])),
    [rowSelection],
  );

  const sorted = leaf.find((c) => c.getIsSorted());
  const direction = sorted?.getIsSorted();

  // For columns the table does not know. A sort set on the table wins.
  const fallback = useSheetState(rest.state ? undefined : rest.storageKey);
  const state = rest.state ?? fallback;
  const own = sorted ? null : state.sort;
  const rows = React.useMemo(
    () =>
      arrangeRows(
        tableRows,
        columns.map((c) => ({ id: c.id, label: c.label, text: c.text && ((row: TableRowLike<T>) => c.text!(row.original)) })),
        { filters: {}, kept: new Set(), sort: own },
        (row) => row.id,
      ),
    [tableRows, columns, own],
  );

  return (
    <DataSheet<TableRowLike<T>>
      {...rest}
      state={state}
      rows={rows}
      columns={sheetColumns}
      getRowId={(row) => row.id}
      onRowActivate={onRowActivate && ((row) => onRowActivate(row.original))}
      sort={sorted && direction ? { columnId: sorted.id, direction } : own}
      onSortChange={(id, dir) => {
        const col = table.getAllLeafColumns().find((c) => c.id === id);
        state.setSort(!col && dir ? { columnId: id, direction: dir } : null);
        if (!col) table.getAllLeafColumns().forEach((c) => c.getIsSorted() && c.clearSorting());
        else if (dir) col.toggleSorting(dir === "desc");
        else col.clearSorting();
      }}
      checkedIds={selectable ? checkedIds : undefined}
      onCheckedChange={
        selectable
          ? (ids, checked) =>
              table.setRowSelection((old) => {
                const next = { ...old };
                for (const id of ids) {
                  if (checked) next[id] = true;
                  else delete next[id];
                }
                return next;
              })
          : undefined
      }
    />
  );
}
