import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './duo-design.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)


if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/DUO-ai/sw.js', { scope: '/DUO-ai/' })
      .catch((error) => console.error('DUO offline support could not be enabled:', error));
  });
}
