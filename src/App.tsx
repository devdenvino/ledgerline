import * as React from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ToastProvider } from "./components/Toaster";
import { ThemeProvider } from "./lib/theme";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Workbench } from "./pages/Workbench";
import { ComponentPage } from "./pages/ComponentPage";
import { SheetPage } from "./pages/SheetPage";

function ScrollToTop() {
  const { pathname } = useLocation();
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <HashRouter>
      <ErrorBoundary>
        <ThemeProvider>
          <ToastProvider>
            <ScrollToTop />
            <Routes>
              <Route path="/" element={<Workbench />} />
              <Route path="/component" element={<ComponentPage />} />
              <Route path="/sheet" element={<SheetPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ToastProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </HashRouter>
  );
}
