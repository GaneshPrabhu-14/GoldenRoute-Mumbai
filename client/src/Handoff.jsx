import { useEffect, useState, useRef } from 'react'
import {
  Clock3,
  X,
  TriangleAlert,
  Check,
  Hospital,
  Ambulance,
  MapPinned,
  RadioTower,
} from 'lucide-react'
import { time } from './api'
export function Elapsed({ since }) {
  const [now, set] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return (
    <time className="elapsed" title={'Sent at ' + time(since)}>
      <Clock3 />
      {seconds >= 3600 ? Math.floor(seconds / 3600) + 'h ' : ''}
      {Math.floor(seconds / 60) % 60}m {String(seconds % 60).padStart(2, '0')}s
    </time>
  )
}
export function Confirm({ label, question, description, accept, action }) {
  const box = useRef()
  return (
    <>
      <button
        className="link danger"
        type="button"
        onClick={() => box.current.showModal()}
      >
        {label}
      </button>
      <dialog className="confirm" ref={box} aria-label={question}>
        <div className="stack">
          <div className="row">
            <TriangleAlert />
            <button
              type="button"
              className="square"
              aria-label="Close"
              onClick={() => box.current.close()}
            >
              <X />
            </button>
          </div>
          <h2>{question}</h2>
          <p>{description}</p>
          <div className="buttons">
            <button
              className="secondary"
              type="button"
              onClick={() => box.current.close()}
            >
              Go back
            </button>
            <button
              type="button"
              onClick={() => {
                box.current.close()
                action()
              }}
            >
              {accept}
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
export function JourneyBar({ status, travelling }) {
  const stages = [
    ['Matching', 'Match', MapPinned],
    ['Pending', 'Alert', RadioTower],
    ['Accepted', 'Confirmed', Hospital],
    ['En route', 'En route', Ambulance],
    ['Arrived', 'Arrived', Check],
  ]
  const earlyDeparture = travelling && status === 'Pending'
  if (earlyDeparture) [stages[2], stages[3]] = [stages[3], stages[2]]
  const at = stages.findIndex(
    ([s]) => s === (earlyDeparture ? 'En route' : status),
  )
  if (at < 0) return null
  return (
    <ol className="journeybar" aria-label="Journey progress">
      {stages.map(([s, name, Icon], i) => (
        <li
          key={s}
          aria-current={at === i ? 'step' : undefined}
          className={at >= i ? 'done' : ''}
        >
          <span>{at > i ? <Check /> : <Icon />}</span>
          {name}
        </li>
      ))}
    </ol>
  )
}
export function Estimate({ eta, asOf, km, lookup }) {
  const [now, set] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  if (lookup)
    return (
      <div className="route-estimate" role="status">
        <Clock3 />
        Calculating route…
      </div>
    )
  const old = now - asOf > 300000
  return (
    <div className={'route-estimate ' + (old ? 'stale' : '')}>
      <Clock3 />
      <div>
        <strong>
          {eta === null ? 'Road estimate unavailable' : eta + ' min drive'}
          {km != null ? ' · ' + km.toFixed(1) + ' km' : ''}
        </strong>
        <small>
          {old ? 'Older estimate · ' : ''}As of {time(asOf)} IST
        </small>
      </div>
    </div>
  )
}
