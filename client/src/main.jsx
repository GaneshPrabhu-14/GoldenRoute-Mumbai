import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/manrope/index.css'
import './index.css'
import './App.css'

const path = location.pathname.split('/')[1]
const mobile = import.meta.env.MODE === 'mobile'
const portal = ['portal', 'login'].includes(path)
const family =
  !mobile && (path === 'family' || location.hash.startsWith('#family/'))
const ambulance = mobile || (!family && path === 'ambulance')
const hospital = path === 'hospital'
export const App = lazy(() =>
  mobile
    ? import('./Ambulance')
    : portal
      ? import('./portal/PortalApp')
    : family
      ? import('./Family')
      : ambulance
        ? import('./Ambulance')
        : import('./App'),
)
document.title =
  (portal
    ? 'Operations portal'
    : ambulance
    ? 'Ambulance'
    : family
      ? location.hash.startsWith('#family/')
        ? 'Family updates'
        : 'Family portal'
      : hospital
        ? 'Hospital'
        : 'Dispatch') + ' · GoldenRoute'
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={<p className="loading">Opening GoldenRoute…</p>}>
      <App hospital={hospital} />
    </Suspense>
  </StrictMode>,
)
