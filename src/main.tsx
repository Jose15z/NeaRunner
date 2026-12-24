import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/game.css';

const root = createRoot(document.getElementById('root')!);
if (import.meta.env.DEV && location.search.includes('showroom')) {
  // dev-only model viewer
  import('./dev/Showroom').then(({ Showroom }) => root.render(<Showroom />));
} else {
  if (import.meta.env.DEV) import('./dev/tour').then(({ tour }) => Object.assign(window, { __tour: tour }));
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
