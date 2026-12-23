import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { PublicShareViewer } from './components/PublicShareViewer.tsx';
import './index.css';

function extractPublicShareToken(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('share')?.trim();
    if (fromQuery) return fromQuery;

    const match = window.location.pathname.match(/^\/s\/([A-Za-z0-9_-]+)\/?$/);
    if (match?.[1]) return match[1];
  } catch {
    return null;
  }
  return null;
}

const shareToken = extractPublicShareToken();

createRoot(document.getElementById('root')!).render(
  shareToken ? (
    <ErrorBoundary scopeLabel="a visualização compartilhada">
      <PublicShareViewer token={shareToken} />
    </ErrorBoundary>
  ) : (
    <ErrorBoundary scopeLabel="o VektorFunnel">
      <App />
    </ErrorBoundary>
  ),
);
