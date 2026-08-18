import * as React from "react";
import { ToastProvider } from "./components/Toaster";
import { useSpreadsheet } from "./hooks/useSpreadsheet";
import { Toolbar } from "./components/Toolbar";
import { FormulaBar } from "./components/FormulaBar";
import { Grid } from "./components/Grid";
import { StatusBar } from "./components/StatusBar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./components/ui/dialog";

const SHORTCUTS: Array<[string, string[]]> = [
  ["Move between cells", ["↑", "↓", "←", "→"]],
  ["Extend selection", ["Shift", "arrows"]],
  ["Start editing", ["F2", "or type"]],
  ["Commit + move down", ["Enter"]],
  ["Commit + move right", ["Tab"]],
  ["Cancel editing", ["Esc"]],
  ["Clear cells", ["Del"]],
  ["Toggle checkbox", ["Space"]],
  ["Fill range", ["drag", "▪ handle"]],
  ["Copy / paste", ["Ctrl C", "Ctrl V"]],
  ["Undo / redo", ["Ctrl Z", "Ctrl Y"]],
  ["Save now", ["Ctrl S"]],
  ["Select all", ["Ctrl A"]],
  ["Jump to a cell", ["A1", "Enter"]],
];

function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Ledgerline behaves like a classic spreadsheet — click once to select, then drive everything from the keys.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-[7px] sm:grid-cols-2">
          {SHORTCUTS.map(([label, keys]) => (
            <div key={label} className="flex items-center justify-between gap-3 rounded-[4px] border border-border/70 bg-muted/30 px-2.5 py-[7px]">
              <span className="font-sans text-[12.5px] text-foreground/85">{label}</span>
              <span className="flex shrink-0 items-center gap-1">
                {keys.map((k, i) => (
                  <React.Fragment key={k + i}>
                    {i > 0 && <span className="text-[10px] text-muted-foreground">+</span>}
                    <kbd>{k}</kbd>
                  </React.Fragment>
                ))}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-4 font-mono text-[10.5px] text-muted-foreground">
          Tip: formulas like <kbd>=D2*E2</kbd> resolve against row numbers and evaluate live in the Margin and Stock Value columns.
        </p>
      </DialogContent>
    </Dialog>
  );
}

function Workbench() {
  const grid = useSpreadsheet();
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <Toolbar grid={grid} onOpenShortcuts={() => setShortcutsOpen(true)} />
      <FormulaBar grid={grid} />
      <main className="min-h-0 flex-1 p-2">
        <div className="h-full overflow-hidden rounded-[4px] border border-border bg-surface shadow-lg shadow-chrome/15">
          <Grid grid={grid} />
        </div>
      </main>
      <StatusBar grid={grid} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <Workbench />
    </ToastProvider>
  );
}
