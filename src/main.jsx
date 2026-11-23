/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/wght.css'
import './index.css'
import App from './App.jsx'
import { installStaleBuildRecovery } from './lib/staleBuild.js'

// Reload once onto the new build if a page file from an older deployment is gone.
installStaleBuildRecovery()

createRoot(document.getElementById('root')).render(
  <App />
)
