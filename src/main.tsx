import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Conversation } from './lib/conversation';
import { useStore } from './lib/store';
import { randomCode } from './lib/util';
import { Lobby } from './components/Lobby';
import { Live } from './components/Live';
import { Solo } from './components/Solo';
import '@fontsource-variable/inter-tight';
import './styles.css';

// Room comes from the URL (/r/<code>); opening the bare site creates a new room.
function resolveRoom(): string {
  const params = new URLSearchParams(location.search);
  const access = params.get('code');
  if (access) {
    localStorage.setItem('tolmacs.accessCode', access.trim());
    params.delete('code');
  }
  const query = params.toString() ? `?${params}` : '';
  const m = location.pathname.match(/^\/r\/([a-z0-9]{4,16})\/?$/i);
  const room = m ? m[1].toLowerCase() : randomCode(6);
  history.replaceState(null, '', `/r/${room}${query}`);
  return room;
}

const conv = new Conversation(resolveRoom());

function App() {
  const s = useStore(conv.store);
  useEffect(() => {
    void conv.loadConfig();
  }, []);
  useEffect(() => {
    document.documentElement.lang = conv.ui;
  }, [s.settings.lang]);
  if (s.phase === 'lobby') return <Lobby conv={conv} />;
  return s.settings.mode === 'one' ? <Solo conv={conv} /> : <Live conv={conv} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Handy for debugging from the console.
(window as unknown as { tolmacs: Conversation }).tolmacs = conv;
