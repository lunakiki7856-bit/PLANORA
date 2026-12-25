import { Component } from 'react';

// If a screen crashes while rendering, show a calm message with a reload button instead of a blank page.
// Plain text on purpose: it must work even when the translation system is what failed.
export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error('Screen crashed:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    const am = document.documentElement.lang === 'am';
    return (
      <main className="page" role="alert">
        <div className="empty">
          <h3>{am ? 'የሆነ ችግር ተፈጠረ' : 'Something went wrong'}</h3>
          <p>{am ? 'እባክዎ መተግበሪያውን እንደገና ይጫኑ። መረጃዎ አልጠፋም።' : 'Please reload the app. Your data is safe.'}</p>
          <button className="btn" onClick={() => window.location.reload()}>{am ? 'እንደገና ጫን' : 'Reload'}</button>
        </div>
      </main>
    );
  }
}
