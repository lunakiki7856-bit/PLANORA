import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/pages.css';
import './styles/features.css';
import { AppProvider } from './context.jsx';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode><ErrorBoundary><AppProvider><App /></AppProvider></ErrorBoundary></React.StrictMode>,
);
