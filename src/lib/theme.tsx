import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "./utils";

const THEME_KEY = "ledgerline.theme";
export type Theme = "light" | "dark";

function readInitial(): Theme {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) return "dark";
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    /* ignore */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

interface ThemeCtx {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggle: () => void;
}

const Ctx = React.createContext<ThemeCtx>({ theme: "light", setTheme: () => {}, toggle: () => {} });

export const useTheme = () => React.useContext(Ctx);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<Theme>(readInitial);

  const setTheme = React.useCallback((t: Theme) => {
    setThemeState(t);
    const root = document.documentElement;
    root.classList.toggle("dark", t === "dark");
    root.setAttribute("data-theme", t);
    // keep the pre-paint inline background in sync (visible on overscroll)
    root.style.backgroundColor = t === "dark" ? "#131a16" : "#eaece9";
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* ignore */
    }
  }, []);

  const toggle = React.useCallback(() => setTheme(theme === "dark" ? "light" : "dark"), [theme, setTheme]);

  // keep the class in sync on first mount (matches the pre-paint script)
  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.setAttribute("data-theme", theme);
    root.style.backgroundColor = theme === "dark" ? "#131a16" : "#eaece9";
  }, [theme]);

  return <Ctx.Provider value={{ theme, setTheme, toggle }}>{children}</Ctx.Provider>;
}

export function ThemeToggleButton({ className, variant = "light" }: { className?: string; variant?: "light" | "chrome" }) {
  const { theme, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "relative flex h-8 w-8 items-center justify-center rounded-[5px] outline-none transition-all duration-150 active:scale-90",
        "focus-visible:ring-2 focus-visible:ring-ring/60",
        variant === "chrome"
          ? "text-chrome-foreground/70 hover:bg-chrome-3/80 hover:text-white"
          : "border border-border bg-surface text-muted-foreground hover:border-primary/50 hover:text-foreground",
        className
      )}
    >
      <Sun
        className={cn(
          "absolute h-4 w-4 transition-all duration-300",
          theme === "dark" ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0"
        )}
      />
      <Moon
        className={cn(
          "absolute h-4 w-4 transition-all duration-300",
          theme === "dark" ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100"
        )}
      />
    </button>
  );
}
