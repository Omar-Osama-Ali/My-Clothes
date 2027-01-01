import { Component } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-800.css';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import './styles.css';
import App from './App.jsx';
document.documentElement.dataset.build = __BUILD__;

// A crash shows its message instead of a blank page.
class Guard extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="loading">
        <p>MY CLOSET hit an error: {String(this.state.error.message || this.state.error)}</p>
        <button className="btn primary" onClick={() => location.reload()}>Reload</button>
      </main>
    );
  }
}
createRoot(document.getElementById('root')).render(<Guard><App /></Guard>);

// GitHub Pages lets phones keep an old page for a while. If a newer build is live, load it once.
async function checkForUpdate() {
  try {
    const { build } = await (await fetch('./build.json', { cache: 'no-store' })).json();
    if (!build || build === __BUILD__ || sessionStorage.getItem('mc:reloaded') === build) return;
    sessionStorage.setItem('mc:reloaded', build);
    const url = new URL(location.href);
    url.searchParams.set('v', build);
    location.replace(url);
  } catch { /* offline: keep the current page */ }
}
checkForUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
