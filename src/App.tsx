import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { HomePage } from "./pages/HomePage";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthProvider } from "./contexts/AuthProvider";
import { WorkspaceIcon } from "./components/WorkspaceIcon";

// The marketing page does not need DuckDB, parsing, analytics, or history UI.
const ToolPage = lazy(() => import("./pages/ToolPage").then(m => ({ default: m.ToolPage })));
const HistoryPage = lazy(() => import("./pages/HistoryPage").then(m => ({ default: m.HistoryPage })));

function RouteLoading() {
  return <div className="route-loading" role="status"><span className="route-loading-icon"><WorkspaceIcon name="logo" width={25} height={25}/></span><span>Loading workspace…</span><span className="route-loading-track" aria-hidden="true"><i/></span></div>;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ErrorBoundary>
          <Suspense fallback={<RouteLoading/>}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/app" element={<ToolPage />} />
              <Route path="/history" element={<HistoryPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}
export default App;
