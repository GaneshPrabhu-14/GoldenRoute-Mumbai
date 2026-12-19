import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/manrope/index.css'
import './index.css'
import './App.css'

const path = location.pathname.split('/')[1]
const mobile = import.meta.env.MODE === 'mobile'
const family =
  !mobile && (path === 'family' || location.hash.startsWith('#family/'))
const ambulance = mobile || (!family && path === 'ambulance')
const hospital = path === 'hospital'
export const App = lazy(() =>
  mobile
    ? import('./Ambulance')
    : family
      ? import('./Family')
      : ambulance
        ? import('./Ambulance')
        : import('./App'),
)
document.title =
  (ambulance
    ? 'Ambulance'
    : family
      ? 'Family updates'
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
