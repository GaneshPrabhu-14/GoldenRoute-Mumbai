import { moving } from './api'
import { useEffect, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  Tooltip,
  Marker,
  Popup,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import { divIcon, latLngBounds } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed } from 'lucide-react'

const icon = (type) =>
  divIcon({
    className: 'pin ' + type,
    html:
      type === 'origin'
        ? '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linejoin="round"><path d="M4 18H2V5H14V18H8M14 9H19L22 14V18H20M14 18H16M5 11H11M8 8V14"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg>'
        : '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round"><path d="M5 12H19M12 5V19"/></svg>',
    iconSize: [30, 30],
  })
function View({ bounds, onPick, reset }) {
  const map = useMap()
  useMapEvents({
    click(e) {
      onPick?.({ lat: +e.latlng.lat.toFixed(5), lng: +e.latlng.lng.toFixed(5) })
    },
  })
  useEffect(() => {
    const box = latLngBounds(JSON.parse(bounds))
    if (!box.isValid()) return
    const resize = () => {
      map.invalidateSize()
      map.fitBounds(box, { padding: [30, 30], maxZoom: 15, animate: false })
    }
    const observer = new ResizeObserver(resize)
    observer.observe(map.getContainer())
    resize()
    return () => observer.disconnect()
  }, [map, bounds, reset])
  return null
}
export default function Network({
  point = {},
  sites,
  onPick,
  trip,
  units = [],
  controls,
  show,
  title,
  compact,
}) {
  const [reset, recenter] = useState(0)
  const [failed, set] = useState(false)
  const pos = [+point.lat, +point.lng]
  const valid =
    pos[0] >= 18.8 && pos[0] <= 19.4 && pos[1] >= 72.7 && pos[1] <= 73.1
  const bounds = JSON.stringify([
    ...(valid ? [pos] : []),
    ...units.map((u) => [u.lat, u.lng]),
    ...sites.map((h) => [h.lat, h.lng]),
    ...(trip?.line || []),
  ])
  return (
    <section className={compact ? 'compact network' : 'card network'}>
      {!compact && (
        <div className="paneltitle">
          <h2>{title || (trip ? 'Destination route' : 'Mumbai network')}</h2>
          <div className="buttons">
            <button
              type="button"
              className="square"
              aria-label="Recenter map"
              title="Recenter map"
              onClick={() => recenter((n) => n + 1)}
            >
              <LocateFixed />
            </button>
            {controls}
          </div>
        </div>
      )}
      <MapContainer
        center={[19.018, 72.842]}
        zoom={12}
        zoomSnap={0.25}
        scrollWheelZoom={false}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          eventHandlers={{ tileerror: () => set(true) }}
        />
        <View reset={reset} bounds={bounds} onPick={onPick} />
        {valid && (
          <Marker position={pos} icon={icon('origin')}>
            <Popup>Last reported position</Popup>
          </Marker>
        )}
        {units.map((u) => (
          <Marker
            key={u.id}
            position={[u.lat, u.lng]}
            icon={icon('origin')}
            zIndexOffset={100}
          >
            <Tooltip
              direction="top"
              offset={[0, -13]}
              permanent={units.length <= 3}
              className="unit-label"
            >
              {u.unit}
            </Tooltip>
            <Popup>
              <strong>
                {u.unit} ·{' '}
                {moving(u) && u.status !== 'En route' ? 'En route · ' : ''}
                {u.status}
              </strong>
              <p>
                {sites.find((h) => h.id === u.site)?.name ||
                  'Awaiting destination'}
              </p>
              {show && (
                <button className="link" onClick={() => show(u.id)}>
                  Open case
                </button>
              )}
            </Popup>
          </Marker>
        ))}
        {units
          .filter((u) => u.trip?.line?.length)
          .map((u) => (
            <Polyline
              key={'route-' + u.id}
              dashArray={u.status === 'Pending' ? '7 8' : undefined}
              positions={u.trip.line}
              color={u.status === 'Pending' ? '#b3640c' : '#275eef'}
              weight={4}
            />
          ))}
        {sites.map((h) => (
          <Marker
            key={h.id}
            position={[h.lat, h.lng]}
            icon={icon(h.open && h.beds ? 'available' : 'closed')}
          >
            <Popup>
              {h.name} · {h.open ? h.beds + ' free beds' : 'Paused'}
            </Popup>
          </Marker>
        ))}
        {trip?.line.length > 0 && (
          <Polyline positions={trip.line} color="#235ae4" weight={5} />
        )}
      </MapContainer>
      {!compact && (
        <div className="legend">
          <span>Ambulance</span>
          <span>Hospital</span>
          <span>Paused / full</span>
        </div>
      )}
      {failed && <small>Some map tiles unavailable</small>}
    </section>
  )
}
