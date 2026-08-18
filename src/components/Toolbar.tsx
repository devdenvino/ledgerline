import * as React from "react";
import { NavLink } from "react-router-dom";
import { Download, Eraser, Keyboard, MoreVertical, Plus, Redo2, RotateCcw, Search, Undo2, X } from "lucide-react";
import type { Spreadsheet } from "../hooks/useSpreadsheet";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { ThemeToggleButton } from "../lib/theme";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export function Toolbar({ grid, onOpenShortcuts }: { grid: Spreadsheet; onOpenShortcuts: () => void }) {
  return (
    <header className="flex h-[46px] shrink-0 items-center gap-2 border-b border-chrome-3/70 bg-chrome px-3">
      {/* brand */}
      <div className="flex items-center gap-2.5 pr-1">
        <span className="flex h-[26px] w-[26px] items-center justify-center rounded-[5px] bg-primary shadow-[inset_0_-2px_0_hsl(152_62%_20%)]">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
            <rect x="1" y="1" width="12" height="12" rx="1" stroke="hsl(140 25% 98%)" strokeWidth="1.4" />
            <path d="M1 5.4h12M5.4 5.4V13M9.6 5.4V13" stroke="hsl(140 25% 98%)" strokeWidth="1.1" />
          </svg>
        </span>
        <div className="leading-none">
          <h1 className="font-display text-[15px] font-bold tracking-tight text-white">
            Ledgerline
          </h1>
          <p className="mt-[3px] font-mono text-[9px] uppercase tracking-[0.14em] text-chrome-foreground/45">
            spreadsheet workbench
          </p>
        </div>
        <Badge variant="chrome" className="ml-1 hidden xl:inline-flex">
          <span className="h-[5px] w-[5px] rounded-full bg-primary" /> autosave · local
        </Badge>
        <NavLink
          to="/component"
          className="ml-1 hidden items-center gap-1.5 rounded-[5px] border border-chrome-3 bg-chrome-2 px-2.5 py-[5px] font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-chrome-foreground/75 transition-colors duration-150 hover:border-primary/60 hover:text-white sm:inline-flex"
          title="Open the component documentation page"
        >
          <svg width="11" height="11" viewBox="0 0 14 14" fill="none" aria-hidden>
            <rect x="1" y="1" width="12" height="12" rx="1" stroke="currentColor" strokeWidth="1.4" />
            <path d="M1 5.4h12M5.4 5.4V13M9.6 5.4V13" stroke="currentColor" strokeWidth="1.1" />
          </svg>
          Component
        </NavLink>
      </div>

      <div className="mx-1 h-5 w-px bg-chrome-3/80" />

      {/* filter */}
      <div className="relative hidden w-60 items-center md:flex">
        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-chrome-foreground/40" />
        <input
          value={grid.filter}
          onChange={(e) => grid.setFilter(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") grid.setFilter("");
          }}
          placeholder={`Find in ${grid.sheet.name}…`}
          aria-label="Filter rows"
          className="h-8 w-full rounded-[5px] border border-chrome-3 bg-chrome-2 pl-8 pr-7 font-sans text-[12.5px] text-chrome-foreground outline-none transition-colors placeholder:text-chrome-foreground/35 focus:border-primary/70 focus:bg-chrome-2 focus:ring-2 focus:ring-primary/30"
        />
        {grid.filter && (
          <button
            onClick={() => grid.setFilter("")}
            className="absolute right-1.5 rounded p-0.5 text-chrome-foreground/50 transition-colors hover:bg-chrome-3 hover:text-white"
            aria-label="Clear filter"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex-1" />

      {/* edit actions */}
      <div className="flex items-center gap-0.5">
        <Button variant="chromeGhost" size="iconSm" onClick={grid.undo} disabled={!grid.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button variant="chromeGhost" size="iconSm" onClick={grid.redo} disabled={!grid.canRedo} title="Redo (Ctrl+Y)" aria-label="Redo">
          <Redo2 className="h-4 w-4" />
        </Button>
      </div>

      <div className="mx-1 h-5 w-px bg-chrome-3/80" />

      <Button size="sm" onClick={grid.addRow} title="Insert a row below the active cell">
        <Plus className="h-3.5 w-3.5" /> Row
      </Button>
      <Button variant="chrome" size="sm" onClick={grid.exportCSV} title="Download this sheet as CSV">
        <Download className="h-3.5 w-3.5" /> CSV
      </Button>

      <ThemeToggleButton variant="chrome" />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="chromeGhost" size="iconSm" aria-label="Workbook menu" title="Workbook menu">
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Workbook</DropdownMenuLabel>
          <DropdownMenuItem onSelect={grid.resetSample}>
            <RotateCcw /> Restore sample data
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={grid.clearSheet} className="text-danger focus:bg-danger/10 focus:text-danger">
            <Eraser /> Clear this sheet
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onOpenShortcuts}>
            <Keyboard /> Keyboard shortcuts
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
