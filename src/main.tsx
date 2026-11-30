import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './immersive.css';

// index.html carries a static first screen (written at build time); the app takes over from it in place
(window as Window & { __heroPrerendered?: boolean }).__heroPrerendered = !!document.getElementById('hero-prerender');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
