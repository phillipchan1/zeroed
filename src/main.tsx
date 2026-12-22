import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { registerServiceWorker } from './pwa'
import { watchFoldable } from './lib/foldable'

// Before the first render, so the nav never paints in the wrong place.
watchFoldable()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

registerServiceWorker()
