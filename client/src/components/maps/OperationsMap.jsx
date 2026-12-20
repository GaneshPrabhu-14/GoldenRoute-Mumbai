import { CircleMarker, MapContainer, Polyline, Popup, TileLayer } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

const mumbai = [19.076, 72.8777]

export default function OperationsMap({ hospitals = [], ambulances = [], emergencies = [], routeCoordinates = [] }) {
  const points = [
    ...hospitals
      .filter((item) => item.latitude != null && item.longitude != null && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)))
      .map((item) => ({
        key: `hospital-${item.id}`,
        kind: 'Hospital',
        name: item.facility_name,
        position: [Number(item.latitude), Number(item.longitude)],
        color: '#13845f',
      })),
    ...ambulances
      .filter((item) => item.current_latitude != null && item.current_longitude != null && Number.isFinite(Number(item.current_latitude)) && Number.isFinite(Number(item.current_longitude)))
      .map((item) => ({
        key: `ambulance-${item.id}`,
        kind: 'Ambulance',
        name: item.vehicle_number,
        position: [Number(item.current_latitude), Number(item.current_longitude)],
        color: '#2858d9',
      })),
    ...emergencies
      .filter((item) => item.latitude != null && item.longitude != null && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)))
      .map((item) => ({
        key: `emergency-${item.id}`,
        kind: 'Emergency pickup',
        name: item.emergency_type,
        position: [Number(item.latitude), Number(item.longitude)],
        color: '#d34a36',
      })),
  ]

  return (
    <div className="portal-map" aria-label="Operations map">
      <MapContainer center={mumbai} zoom={11} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {routeCoordinates.length > 1 && (
          <Polyline
            positions={routeCoordinates.map(([lng, lat]) => [lat, lng])}
            pathOptions={{ color: '#2858d9', weight: 5, opacity: 0.85 }}
          />
        )}
        {points.map((point) => (
          <CircleMarker
            key={point.key}
            center={point.position}
            radius={8}
            pathOptions={{ color: '#fff', weight: 2, fillColor: point.color, fillOpacity: 1 }}
          >
            <Popup>
              <strong>{point.kind}</strong>
              <br />
              {point.name || 'Unnamed'}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      <div className="map-legend">
        <span><i className="map-dot emergency" /> Pickup</span>
        <span><i className="map-dot ambulance" /> Ambulance</span>
        <span><i className="map-dot hospital" /> Hospital</span>
      </div>
    </div>
  )
}
