import { createRoot } from 'react-dom/client';
import { App, currentGame } from './App';
import './styles.css';

interface Hot { ready?: (fn: (d: { save?: unknown }) => void) => void; snapshot?: (fn: () => unknown) => void; data?: { save?: unknown } }
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;

function start(data: { save?: unknown } = {}) {
  createRoot(document.getElementById('root')!).render(<App initial={data?.save} />);
}
hot?.snapshot?.(() => ({ save: currentGame()?.saved() ?? null }));
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
