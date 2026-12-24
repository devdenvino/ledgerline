import * as React from "react";
import { createPortal } from "react-dom";
import type { SortDirection } from "./DataSheet";

/* ------------------------------ editor contract ----------------------------- */

export interface CellOption {
  /** Identity of the choice. "" means nothing chosen. */
  value: string;
  label: string;
  /** Second line, e.g. why it is suggested. */
  detail?: string;
  /** Short text on the right, e.g. a score. */
  badge?: string;
}

export interface OptionGroup {
  label?: string;
  options: CellOption[];
  /** Shown under the group, e.g. when there is nothing to suggest. */
  note?: string;
}

/** Picks from a list. Nothing is highlighted until the user types or moves, so opening it is harmless. */
export interface ListEditor {
  kind: "list";
  /** The `value` of the current choice. */
  value: string;
  /** Called with "" when the list opens, then as the user types. Late answers are dropped. */
  load: (query: string, signal: AbortSignal) => OptionGroup[] | Promise<OptionGroup[]>;
  /** Resolve once the row holds the new value; reject with an Error to put the old one back. */
  commit: (option: CellOption) => Promise<unknown>;
  placeholder?: string;
}

export interface TextEditor {
  kind: "text";
  value: string;
  /** Tidies what was typed before it is checked and saved. Trims by default. */
  clean?: (text: string) => string;
  /** What is wrong with the text, or null. */
  check?: (text: string) => string | null;
  commit: (text: string) => Promise<unknown>;
}

export type CellEditor = ListEditor | TextEditor;

/** Where to go after an edit. */
export type Move = "down" | "up" | "left" | "right" | "stay" | "leave";

/* ----------------------------------- popup ---------------------------------- */

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Attached to the page body, because the sheet clips what is inside it. */
function Popup({
  anchor,
  over,
  label,
  className,
  onOutside,
  onKeyDown,
  children,
}: {
  anchor: () => Box | null;
  /** Covers the anchor instead of opening beside it. */
  over?: boolean;
  label: string;
  className?: string;
  onOutside: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef({ anchor, onOutside });

  const place = () => {
    const el = ref.current;
    const at = latest.current.anchor();
    if (!el || !at) return;
    const { innerWidth, innerHeight } = window;
    if (over) el.style.width = `${Math.max(at.width, 180)}px`;
    const below = innerHeight - at.top - at.height;
    const flip = !over && el.offsetHeight > below - 8 && at.top > below;
    const top = over ? at.top : flip ? at.top - el.offsetHeight - 2 : at.top + at.height + 2;
    el.style.left = `${Math.max(8, Math.min(at.left, innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(8, top)}px`;
  };

  // After every render: the row may have moved, and the list may have grown.
  React.useLayoutEffect(() => {
    latest.current = { anchor, onOutside };
    place();
  });

  React.useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element;
      // The button that opened a menu closes it itself.
      if (!ref.current?.contains(target) && !target.closest('.ll-menu[aria-expanded="true"]')) latest.current.onOutside();
    };
    const onMove = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) place();
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", place);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the latest values through the ref
  }, []);

  return createPortal(
    <div
      ref={ref}
      className={`ll-pop ${className ?? ""}`}
      role="dialog"
      aria-label={label}
      onKeyDown={(e) => {
        e.stopPropagation(); // React passes events on to the page around the sheet
        onKeyDown?.(e);
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

const composing = (e: React.KeyboardEvent) => e.nativeEvent.isComposing;

/* -------------------------------- text editor ------------------------------- */

export function TextPopup({
  editor,
  initial,
  label,
  anchor,
  onSave,
  onClose,
}: {
  editor: TextEditor;
  /** The key that opened the editor. It replaces the old text. */
  initial: string | null;
  label: string;
  anchor: () => Box | null;
  onSave: (text: string, move: Move) => void;
  onClose: (move: Move) => void;
}) {
  const [text, setText] = React.useState(initial ?? editor.value);
  const [problem, setProblem] = React.useState<string | null>(null);

  const save = (move: Move) => {
    const next = editor.clean ? editor.clean(text) : text.trim();
    if (next === editor.value) return onClose(move);
    const wrong = editor.check?.(next) ?? null;
    if (wrong) setProblem(wrong);
    else onSave(next, move);
  };

  return (
    <Popup
      anchor={anchor}
      over
      label={label}
      className="ll-pop-text"
      onOutside={() => save("leave")}
      onKeyDown={(e) => {
        if (composing(e)) return;
        const move: Move | null =
          e.key === "Enter" ? (e.shiftKey ? "up" : "down") : e.key === "Tab" ? (e.shiftKey ? "left" : "right") : null;
        if (move) {
          e.preventDefault();
          save(move);
        } else if (e.key === "Escape") {
          e.preventDefault();
          onClose("stay");
        }
      }}
    >
      <input
        className="ll-edit"
        autoFocus
        aria-label={label}
        aria-invalid={problem ? true : undefined}
        value={text}
        onFocus={(e) => initial === null && e.target.select()}
        onChange={(e) => {
          setText(e.target.value);
          setProblem(null);
        }}
      />
      {problem && (
        <div className="ll-problem" role="alert">
          {problem}
        </div>
      )}
    </Popup>
  );
}

/* -------------------------------- list editor ------------------------------- */

export function ListPopup({
  editor,
  initial,
  label,
  title,
  anchor,
  onSave,
  onClose,
}: {
  editor: ListEditor;
  initial: string | null;
  label: string;
  title: string;
  anchor: () => Box | null;
  onSave: (option: CellOption) => void;
  onClose: (move: Move) => void;
}) {
  const uid = React.useId();
  const [query, setQuery] = React.useState(initial ?? "");
  const [loaded, setLoaded] = React.useState<{ query: string | null; groups: OptionGroup[]; error?: string }>({
    query: null,
    groups: [],
  });
  const [at, setAt] = React.useState(-1);
  const listRef = React.useRef<HTMLDivElement>(null);

  const q = query.trim();
  const pending = loaded.query !== q;

  React.useEffect(() => {
    const ctl = new AbortController();
    const timer = setTimeout(
      () => {
        const done = (groups: OptionGroup[], error?: string) => {
          if (ctl.signal.aborted) return;
          setLoaded({ query: q, groups, error });
          setAt(q ? 0 : -1);
        };
        Promise.resolve()
          .then(() => editor.load(q, ctl.signal))
          .then(done, (e: unknown) => done([], e instanceof Error ? e.message : "The list could not be loaded"));
      },
      q ? 200 : 0,
    );
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [editor, q]);

  const options = loaded.groups.flatMap((g) => g.options);
  const move = (to: number) => {
    const next = Math.max(0, Math.min(to, options.length - 1));
    setAt(next);
    listRef.current?.querySelectorAll('[role="option"]')[next]?.scrollIntoView({ block: "nearest" });
  };
  const choose = (option: CellOption) => (option.value === editor.value ? onClose("stay") : onSave(option));

  let index = -1;
  return (
    <Popup
      anchor={anchor}
      label={label}
      className="ll-pop-list"
      onOutside={() => onClose("leave")}
      onKeyDown={(e) => {
        if (composing(e)) return;
        const act = (fn: () => void) => {
          e.preventDefault();
          fn();
        };
        if (e.key === "ArrowDown") act(() => move(at + 1));
        else if (e.key === "ArrowUp") act(() => move(at - 1));
        else if (e.key === "Escape") act(() => onClose("stay"));
        else if (e.key === "Tab") act(() => onClose(e.shiftKey ? "left" : "right"));
        else if (e.key === "Enter")
          act(() => {
            // What is on screen still answers the previous query: wait for the right list.
            if (pending) return;
            if (options[at]) choose(options[at]);
            else if (!q) onClose("stay");
          });
      }}
    >
      <div className="ll-pop-title">{title}</div>
      <input
        className="ll-search"
        autoFocus
        role="combobox"
        aria-expanded
        aria-controls={`${uid}-list`}
        aria-activedescendant={!pending && at >= 0 && options[at] ? `${uid}-${at}` : undefined}
        aria-label={label}
        placeholder={editor.placeholder ?? "Search…"}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div ref={listRef} id={`${uid}-list`} className="ll-options" role="listbox" aria-label={label} aria-busy={pending}>
        {loaded.groups.map((g, gi) => (
          <div key={gi} role="group" aria-label={g.label}>
            {g.label && <div className="ll-group">{g.label}</div>}
            {g.options.map((o) => {
              const i = ++index;
              return (
                <div
                  key={o.value}
                  id={`${uid}-${i}`}
                  className="ll-option"
                  role="option"
                  aria-selected={i === at}
                  data-current={o.value === editor.value || undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(o)}
                >
                  <span className="ll-option-text">
                    <span>{o.label}</span>
                    {o.detail && (
                      <small title={o.detail}>{o.detail}</small>
                    )}
                  </span>
                  {o.badge && <span className="ll-badge">{o.badge}</span>}
                </div>
              );
            })}
            {g.note && <div className="ll-note">{g.note}</div>}
          </div>
        ))}
        {!pending && loaded.error && <div className="ll-problem">{loaded.error}</div>}
        {!pending && !loaded.error && options.length === 0 && !loaded.groups.some((g) => g.note) && (
          <div className="ll-note">No matches</div>
        )}
      </div>
      <div className="ll-note" role="status" hidden={!pending}>
        {pending ? "Loading…" : ""}
      </div>
    </Popup>
  );
}

/* -------------------------------- column menu ------------------------------- */

/** More than this is not drawn; ticks and "Select all" still cover every value. */
const MAX_SHOWN = 200;

export function ColumnMenu({
  label,
  numeric,
  values,
  current,
  sort,
  anchor,
  onSort,
  onApply,
  onClose,
}: {
  label: string;
  numeric?: boolean;
  /** Null when the column cannot be filtered. */
  values: { value: string; count: number }[] | null;
  current: readonly string[] | undefined;
  sort: SortDirection | null;
  anchor: () => Box | null;
  /** Missing when the column cannot be sorted. */
  onSort?: (direction: SortDirection | null) => void;
  onApply: (values: string[] | null) => void;
  onClose: (refocus: boolean) => void;
}) {
  const all = values ?? [];
  const start = () => new Set(current ? all.filter((v) => current.includes(v.value)).map((v) => v.value) : all.map((v) => v.value));
  const [query, setQuery] = React.useState("");
  const [ticked, setTicked] = React.useState(start);

  const matching = (text: string) => {
    const q = text.trim().toLowerCase();
    return q ? all.filter((v) => (v.value || "(blanks)").toLowerCase().includes(q)) : all;
  };
  const shown = matching(query);
  const searching = query.trim() !== "";
  const tickedShown = shown.filter((v) => ticked.has(v.value)).length;

  const toggle = (list: string[], on: boolean) =>
    setTicked((old) => {
      const next = new Set(old);
      for (const v of list) {
        if (on) next.add(v);
        else next.delete(v);
      }
      return next;
    });

  const apply = () => {
    if (tickedShown === 0) return;
    if (!searching && tickedShown === all.length) return onApply(null);
    const picked = shown.filter((v) => ticked.has(v.value)).map((v) => v.value);
    // Values that another column's filter hides from this list stay part of the filter.
    const unseen = searching ? [] : (current ?? []).filter((v) => !all.some((x) => x.value === v));
    onApply([...picked, ...unseen]);
  };

  const [az, za] = numeric ? ["Sort smallest to largest", "Sort largest to smallest"] : ["Sort A to Z", "Sort Z to A"];

  return (
    <Popup
      anchor={anchor}
      label={`Sort and filter ${label}`}
      className="ll-pop-menu"
      onOutside={() => onClose(false)}
      onKeyDown={(e) => {
        if (composing(e)) return;
        const target = e.target as HTMLElement;
        if (e.key === "Escape") {
          e.preventDefault();
          onClose(true);
        } else if (e.key === "Enter" && target.tagName === "INPUT") {
          e.preventDefault();
          apply();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Tab") {
          e.preventDefault();
          const items = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input")];
          const step = e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey) ? -1 : 1;
          items[(items.indexOf(target) + step + items.length) % items.length]?.focus();
        }
      }}
    >
      {onSort && (
        <div className="ll-menu-sorts">
          <button type="button" className="ll-item" autoFocus={!values} aria-pressed={sort === "asc"} onClick={() => onSort("asc")}>
            {az}
          </button>
          <button type="button" className="ll-item" aria-pressed={sort === "desc"} onClick={() => onSort("desc")}>
            {za}
          </button>
          {sort && (
            <button type="button" className="ll-item" onClick={() => onSort(null)}>
              Clear sort
            </button>
          )}
        </div>
      )}
      {values && (
        <>
          <input
            className="ll-search"
            autoFocus
            aria-label={`Search ${label} values`}
            placeholder="Search values…"
            value={query}
            onChange={(e) => {
              const text = e.target.value;
              setQuery(text);
              // As in Excel, a search picks everything it finds: type, then Enter.
              setTicked(text.trim() ? new Set(matching(text).map((v) => v.value)) : start());
            }}
          />
          <div className="ll-values" role="group" aria-label={`${label} values`}>
            {shown.length > 0 && (
              <label className="ll-value-row">
                <input
                  type="checkbox"
                  className="ll-check"
                  checked={tickedShown === shown.length}
                  ref={(el) => {
                    if (el) el.indeterminate = tickedShown > 0 && tickedShown < shown.length;
                  }}
                  onChange={(e) => toggle(shown.map((v) => v.value), e.target.checked)}
                />
                <span>{searching ? "(Select all found)" : "(Select all)"}</span>
              </label>
            )}
            {shown.slice(0, MAX_SHOWN).map((v) => (
              <label key={v.value} className="ll-value-row">
                <input
                  type="checkbox"
                  className="ll-check"
                  checked={ticked.has(v.value)}
                  onChange={(e) => toggle([v.value], e.target.checked)}
                />
                <span title={v.value || undefined}>{v.value || "(Blanks)"}</span>
                <small>{v.count.toLocaleString()}</small>
              </label>
            ))}
            {shown.length > MAX_SHOWN && (
              <div className="ll-note">{(shown.length - MAX_SHOWN).toLocaleString()} more. Search to narrow the list.</div>
            )}
            {shown.length === 0 && <div className="ll-note">No matches</div>}
          </div>
          <div className="ll-menu-foot">
            <button type="button" className="ll-button" disabled={!current} onClick={() => onApply(null)}>
              Clear filter
            </button>
            <button type="button" className="ll-primary" disabled={tickedShown === 0} onClick={apply}>
              Apply
            </button>
          </div>
        </>
      )}
    </Popup>
  );
}
