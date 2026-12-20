# GoldenRoute API documentation

Responses use:

```json
{
  "success": true,
  "message": "Success",
  "data": {}
}
```

Errors use `success: false` and a message.

## Health

### GET /api/health
Authentication: none.

## Authentication

### POST /api/auth/register
Request: `name`, `email`, `password`, optional development `role`, optional `hospitalId`, optional `ambulanceId`.

### POST /api/auth/register-family
Creates a family account in any environment. Request: `name`, `email`, `password`. Limited to 10 attempts per IP per 15 minutes.

### POST /api/auth/login
Request: `email`, `password`.

### GET /api/auth/me
Authentication: Bearer JWT.

## Hospitals

- `GET /api/hospitals` - optional `facilityType`, `ownership`, `ward`, `emergency=true`
- `GET /api/hospitals/:id`
- `GET /api/hospitals/nearby?latitude=...&longitude=...&radiusKm=...`
- `PATCH /api/hospitals/:id/status` - hospital/admin only

Status body:

```json
{
  "availableBeds": 4,
  "availableIcuBeds": 1,
  "emergencyAvailable": true,
  "acceptanceStatus": "Available"
}
```

## Ambulances

- `POST /api/ambulances` - ambulance/dispatcher/admin
- `GET /api/ambulances` - ambulance/dispatcher/admin
- `GET /api/ambulances/:id`
- `PATCH /api/ambulances/:id/location`
- `PATCH /api/ambulances/:id/status`

Location body:

```json
{"latitude":19.076,"longitude":72.8777}
```

## Emergencies

- `POST /api/emergencies` - family, ambulance, dispatcher or admin. Family requests require `contactPhone`; they are visible only to that family account and dispatcher/admin.
- `GET /api/emergencies` - family receives only their own cases; ambulance receives assigned cases; dispatcher/admin receive all cases.
- `GET /api/emergencies/:id`
- `POST /api/emergencies/:id/assign-nearest` - dispatcher/admin only; atomically assigns the closest available ambulance with a location reported in the last 30 minutes.
- `PATCH /api/emergencies/:id/status`
- `POST /api/emergencies/:id/match`

Emergency body:

```json
{
  "emergencyType": "Cardiac Emergency",
  "severity": 4,
  "patientAge": 55,
  "patientNotes": "Brief operational note",
  "contactPhone": "+91 98765 43210",
  "ambulanceId": "uuid",
  "latitude": 19.076,
  "longitude": 72.8777
}
```

## Hospital requests

- `POST /api/hospital-requests`
- `GET /api/hospital-requests`
- `POST /api/hospital-requests/:id/respond`

Respond body:

```json
{"response":"Decline","declineReason":"No specialist currently available"}
```

## External services

- `GET /api/routes/estimate?originLatitude=&originLongitude=&destinationLatitude=&destinationLongitude=`
- `GET /api/geocoding/search?address=`
- `GET /api/weather/current?latitude=&longitude=`

Provider failures return HTTP 503 with an unavailable status. Weather and failed routing are never used to invent a route or flood warning.

## Notifications

- `GET /api/notifications`
- `PATCH /api/notifications/:id/read`
- `POST /api/notifications` - dispatcher/admin

## Analytics

All analytics endpoints require dispatcher or admin authentication:

- `GET /api/analytics/overview`
- `GET /api/analytics/emergencies`
- `GET /api/analytics/hospital-performance`
- `GET /api/analytics/ambulances`

## Socket.IO events

Send `auth.token` or `Authorization: Bearer <token>` when connecting.

- `ambulance:location_updated`
- `emergency:created`
- `emergency:status_updated`
- `hospital:request_received`
- `hospital:accepted`
- `hospital:declined`
- `ambulance:trip_updated`
- `notification:new`
