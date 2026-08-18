import * as React from "react";

interface State {
  error: Error | null;
}

/** Catches render-phase errors so the app never degrades to a blank screen. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // surface the failure in the console as well
    console.error("[ledgerline] render error:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const err = this.state.error;
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-lg border border-danger/40 bg-surface p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md border border-danger/40 bg-danger/10 text-danger">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M12 3L2.5 20h19L12 3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M12 9.5v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="12" cy="17.2" r="1" fill="currentColor" />
              </svg>
            </span>
            <div>
              <h1 className="font-display text-[17px] font-bold text-foreground">The sheet hit an error</h1>
              <p className="font-mono text-[11px] text-muted-foreground">Ledgerline caught a render failure — details below.</p>
            </div>
          </div>
          <pre className="mt-4 max-h-40 overflow-auto rounded-md border border-border bg-muted/50 p-3 font-mono text-[11.5px] leading-relaxed text-danger">
            {err.name}: {err.message}
            {err.stack ? `\n\n${err.stack.split("\n").slice(1, 5).join("\n")}` : ""}
          </pre>
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={() => this.setState({ error: null })}
              className="inline-flex h-8 items-center rounded-[5px] bg-primary px-3 font-display text-[13px] font-medium text-primary-foreground transition-transform active:scale-[0.97]"
            >
              Try again
            </button>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex h-8 items-center rounded-[5px] border border-border bg-surface px-3 font-display text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              Reload app
            </button>
          </div>
        </div>
      </div>
    );
  }
}
