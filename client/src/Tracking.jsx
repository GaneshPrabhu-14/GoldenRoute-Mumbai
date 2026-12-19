import { useEffect, useEffectEvent, useState } from 'react'
import { LocateFixed } from 'lucide-react'

export default function Tracking({ c, act }) {
  const [tracking, toggle] = useState(false)
  const refresh = useEffectEvent(async () => {
    if (!document.hidden) return act(c, 'Locate')
  })
  useEffect(() => {
    if (!tracking) return
    let stopped = false,
      timer
    async function tick() {
      try {
        if ((await refresh()) === false) {
          if (!stopped) toggle(false)
          return
        }
      } catch {
        if (!stopped) toggle(false)
        return
      }
      if (!stopped) timer = setTimeout(tick, 30000)
    }
    tick()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [tracking])
  return (
    <>
      <button className="secondary" onClick={() => act(c, 'Locate')}>
        <LocateFixed />
        {c.site ? 'Update GPS & ETA' : 'Update GPS for matching'}
      </button>
      <label className="check">
        <input
          type="checkbox"
          checked={tracking}
          onChange={(e) => toggle(e.target.checked)}
        />
        Refresh GPS every 30s while this case is visible
      </label>
      <small>
        GPS updates share coordinates with OSRM for a new route. Keep this
        screen open.
      </small>
    </>
  )
}
