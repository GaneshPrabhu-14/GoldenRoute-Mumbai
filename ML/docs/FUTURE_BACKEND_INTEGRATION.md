# Future Express Backend Integration

## Architecture

```text
React frontend -> Node.js/Express backend -> Python FastAPI ML service
                                         -> OSRM
                                         -> Open-Meteo
                                         -> PostgreSQL/PostGIS (live status)
```

The FastAPI service is currently independent and does not connect to a database.

## Future Express responsibilities

1. Authenticate and validate ambulance requests.
2. Read static facilities from PostgreSQL/PostGIS.
3. Read live operational status from hospital status tables.
4. Obtain road routes and ETA from OSRM.
5. Send candidate and request features to FastAPI.
6. Receive ranking results.
7. Return results to React.
8. Use Socket.IO for future real-time updates.

## Example Axios call

```javascript
const response = await axios.post(
  `${process.env.ML_SERVICE_URL}/rank-hospitals`,
  requestData,
  {
    timeout: 10000,
    headers: {
      Authorization: `Bearer ${process.env.ML_SERVICE_TOKEN}`,
    },
  },
);
```

## Live status

The Express backend must supply verified live fields such as emergency availability, available beds, available ICU beds and freshness timestamps. It must not derive them from static processed beds or synthetic capacity.

## Private deployment

Keep FastAPI on a private network or service mesh. Authenticate service-to-service requests, restrict source IPs, use HTTPS at the reverse proxy and do not expose arbitrary filesystem or model management endpoints.

## Error handling

If the ML service is unavailable, use the rule-based ranking fallback. Routing failures must be returned as routing-unavailable, not replaced by straight-line distance. Missing live status must remain unknown and must fail or warn in eligibility checks.
