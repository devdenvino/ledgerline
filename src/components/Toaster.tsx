import * as React from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "../lib/utils";

export type ToastKind = "success" | "error" | "info";
interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  detail?: string;
}

interface ToastCtx {
  notify: (kind: ToastKind, title: string, detail?: string) => void;
}

const Ctx = React.createContext<ToastCtx>({ notify: () => {} });
export const useToast = () => React.useContext(Ctx);

let seq = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([]);

  const dismiss = React.useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const notify = React.useCallback(
    (kind: ToastKind, title: string, detail?: string) => {
      const id = seq++;
      setToasts((t) => [...t.slice(-3), { id, kind, title, detail }]);
      window.setTimeout(() => dismiss(id), 3400);
    },
    [dismiss]
  );

  return (
    <Ctx.Provider value={{ notify }}>
      {children}
      <div className="pointer-events-none fixed bottom-14 right-4 z-[90] flex w-[300px] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "toast-in pointer-events-auto flex items-start gap-2.5 rounded-md border bg-surface px-3 py-2.5 shadow-lg shadow-chrome/15",
              t.kind === "success" && "border-primary/35",
              t.kind === "error" && "border-danger/45",
              t.kind === "info" && "border-border"
            )}
          >
            {t.kind === "success" && <CheckCircle2 className="mt-px h-4 w-4 shrink-0 text-primary" />}
            {t.kind === "error" && <AlertTriangle className="mt-px h-4 w-4 shrink-0 text-danger" />}
            {t.kind === "info" && <Info className="mt-px h-4 w-4 shrink-0 text-muted-foreground" />}
            <div className="min-w-0 flex-1">
              <p className="font-display text-[12.5px] font-semibold leading-tight text-foreground">{t.title}</p>
              {t.detail && <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{t.detail}</p>}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
