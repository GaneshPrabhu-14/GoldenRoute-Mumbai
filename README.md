# 🚑 GoldenRoute Mumbai
### Taking Every Patient to the Ready Hospital, Not Just the Nearest.

GoldenRoute is an emergency ambulance routing and hospital coordination platform designed to help ambulance crews identify medically suitable hospitals based on patient requirements, hospital readiness, and estimated travel time.

Unlike conventional navigation systems that primarily prioritize distance, GoldenRoute focuses on **clinical suitability and hospital availability**. It aims to connect ambulances, hospitals, dispatchers, and patients' families through a unified platform.

---

## 📌 Table of Contents

- [Problem Statement](#-problem-statement)
- [Our Solution](#-our-solution)
- [Key Features](#-key-features)
- [How It Works](#-how-it-works)
- [System Architecture](#-system-architecture)
- [Technology Stack](#-technology-stack)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [Database Design](#-database-design)
- [API Structure](#-api-structure)
- [External Services](#-external-services)
- [Future Scope](#-future-scope)
- [Safety and Limitations](#-safety-and-limitations)
- [Team](#-team)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🚨 Problem Statement

During medical emergencies, ambulances may face difficulties identifying the most appropriate hospital for a patient.

Choosing the nearest hospital does not necessarily mean choosing the right hospital.

A hospital may lack:
- Available ICU beds.
- Required medical specialists.
- Emergency treatment facilities.
- Essential equipment.
- Capacity to accept another emergency patient.

This can result in unnecessary hospital transfers, delays in treatment, and communication gaps between ambulance crews and hospitals.

There is a need for a coordinated system that considers both **hospital readiness and road travel time** when supporting emergency hospital selection.

---

## 💡 Our Solution

GoldenRoute provides an intelligent emergency coordination platform that connects ambulance crews with suitable hospitals.

The platform evaluates patient requirements, hospital capabilities, reported availability, and estimated travel time to recommend suitable destinations.

It also enables hospitals to receive advance emergency alerts, confirm their ability to accept patients, and communicate with ambulance teams.

**Our goal is simple: Help ambulances reach the hospital that is ready to treat the patient, not just the hospital that is closest.**

---

## ✨ Key Features

### 🚑 1. Ambulance Management
- Register emergency cases.
- Capture patient emergency details.
- Obtain the ambulance's current GPS location.
- View recommended hospitals and routes.
- Track emergency status.

### 🏥 2. Hospital Readiness Management
- Maintain hospital location and contact information.
- Track reported ICU bed availability.
- Store specialist and facility information.
- Manage emergency acceptance requests.
- Update hospital readiness information.

### 🧠 3. Intelligent Hospital Matching
- Identify the medical requirements of an emergency case.
- Filter hospitals based on required facilities and specialists.
- Consider reported bed and resource availability.
- Rank suitable hospitals using clinical suitability, data freshness, and travel time.

### 🗺️ 4. Geospatial Search and Navigation
- Locate nearby hospitals using geographical coordinates.
- Calculate road routes using OpenStreetMap-based routing.
- Estimate travel time and distance.
- Display ambulance routes on an interactive map.

### 🌧️ 5. Weather and Rainfall Awareness
- Retrieve rainfall and weather information.
- Identify weather conditions that may affect emergency travel.
- Provide additional context for route planning.

*Weather information is not equivalent to verified street-level flood detection.*

### 📢 6. Hospital Pre-Alert System
- Send emergency information to selected hospitals.
- Share estimated ambulance arrival time.
- Allow hospitals to accept or decline an incoming case.
- Recommend another suitable hospital if the selected hospital declines.

### ⚡ 7. Real-Time Communication
- Live emergency status updates.
- Ambulance location updates.
- Hospital acceptance notifications.
- Dispatcher and hospital communication using Socket.IO.

### 👨‍👩‍👧 8. Family Tracking
- Provide authorized family members with emergency updates.
- Display the selected destination hospital.
- Show estimated arrival time.
- Provide verified emergency guidance.

---

## 🔄 How It Works

1. **Emergency Registration:** The ambulance crew registers an emergency and enters the patient's condition.
2. **Location Detection:** The application obtains the ambulance's current GPS coordinates.
3. **Hospital Matching:** GoldenRoute identifies hospitals that meet the patient's medical requirements.
4. **Route Calculation:** The routing system calculates road routes and estimated travel times.
5. **Hospital Pre-Alert:** The selected hospital receives an advance emergency notification.
6. **Hospital Confirmation:** The hospital accepts or declines the incoming patient.
7. **Alternative Recommendation:** If the hospital declines, another suitable destination is recommended.
8. **Live Tracking:** Dispatchers and authorized family members receive relevant emergency updates.

---

## 🏗️ System Architecture

The system architecture illustrates how the ambulance application, backend services, hospital database, matching engine, routing services, and real-time communication work together.

### Architecture Diagram

**[View GoldenRoute System Architecture on Figma](https://www.figma.com/board/5KFce27QUmdl4zEWOJ2YLU/GoldenRoute-System-Architecture?node-id=0-1&t=4QufsQ9PV96h7UtS-1)**

The architecture covers the major components and their interactions within the GoldenRoute platform.

### Core Workflow

```text
Emergency Reported
        |
        v
Patient Details + GPS Location
        |
        v
Hospital Matching Engine
        |
        v
Hospital Suitability Evaluation
        |
        v
Route Calculation
        |
        v
Hospital Pre-Alert
        |
        v
Hospital Confirmation
        |
   +----+----+
   |         |
 Accept    Decline
   |         |
   v         v
Ambulance  Alternative
Dispatch   Recommendation
   |
   v
Live Tracking & Notifications
```

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Vite |
| Mobile Application | Capacitor |
| Styling | Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | PostgreSQL |
| Geospatial Database | PostGIS |
| Real-Time Communication | Socket.IO |
| Authentication | JWT, bcryptjs |
| Input Validation | Zod |
| Maps | Leaflet, OpenStreetMap |
| Road Routing | OSRM |
| Weather Data | Open-Meteo |
| Machine Learning | Python, Scikit-learn |
| Data Processing | Pandas, NumPy |
| Development Tools | VS Code, Android Studio |
| Version Control | Git, GitHub |

---

## 📁 Project Structure

```text
GoldenRoute/
│
├── client/                     # React + Capacitor frontend
│   ├── android/
│   ├── public/
│   └── src/
│       ├── assets/
│       ├── components/
│       ├── pages/
│       │   ├── ambulance/
│       │   ├── dispatcher/
│       │   ├── hospital/
│       │   └── family/
│       ├── layouts/
│       ├── services/
│       ├── hooks/
│       ├── context/
│       ├── routes/
│       ├── utils/
│       ├── styles/
│       ├── App.jsx
│       └── main.jsx
│
├── server/                     # Node.js backend
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── middleware/
│   │   ├── sockets/
│   │   └── utils/
│   │   
│   ├── server.js   
│   ├── .env.example
│   └── package.json
│
├── ml/                         # Machine learning components
│   ├── datasets/
│   ├── notebooks/
│   ├── models/
│   └── scripts/
│
├── docs/
│   ├── architecture/
│   ├── api-documentation.md
│   ├── database-design.md
│   └── setup-guide.md
└── README.md
```

*The structure represents the intended project organization. Some directories and modules may be added as development progresses.*

---

## ⚙️ Getting Started

### Prerequisites

Install the following before running the project:

- Node.js (LTS version recommended)
- npm
- Git
- PostgreSQL with PostGIS support
- Android Studio (for Android development)
- Python 3 (for machine learning components)

### 1. Clone the Repository

```bash
git clone https://github.com/rushi147311/GoldenRoute

cd GoldenRoute
```

### 2. Frontend Setup

```bash
cd client

npm install

npm run dev
```

Frontend development server:

```text
http://localhost:5173
```

### 3. Backend Setup

Open another terminal:

```bash
cd server

npm install
```

Create a `.env` file inside the `server` directory and configure the environment variables.

Start the backend:

```bash
npm run dev
```

Backend server:

```text
http://localhost:5000
```

### 4. Database Setup

Create a PostgreSQL database and enable PostGIS.

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
```

Execute the database schema:

```bash
psql -d your_database_name -f database/schema.sql
```

Configure your PostgreSQL connection string in the backend `.env` file.

### 5. Android Application Setup

From the client directory:

```bash
npm run build

npx cap sync android

npx cap open android
```

Android Studio will open the native Android project.

Start an Android emulator, select the emulator as the target device, and click **Run**.

---

## 🔐 Environment Variables

Create `server/.env`:

```env
PORT=5000
NODE_ENV=development

CLIENT_URL=http://localhost:5173

DATABASE_URL=your_postgresql_connection_string

JWT_SECRET=your_secure_jwt_secret

OSRM_URL=https://router.project-osrm.org

WEATHER_API_URL=https://api.open-meteo.com/v1/forecast
```

### Important

- Never commit `.env` files to GitHub.
- Never expose database credentials or JWT secrets.
- Use `.env.example` to document required variables.
- Configure proper SSL certificate verification for production database connections.

---

## 🗄️ Database Design

GoldenRoute uses PostgreSQL with PostGIS to store application data and perform geographical queries.

### Planned Core Entities

| Entity | Purpose |
|---|---|
| Users | Authentication and user roles |
| Ambulances | Ambulance details and current location |
| Hospitals | Hospital information and geographical location |
| Hospital Resources | Beds, specialists, facilities, and equipment |
| Emergencies | Patient emergency records |
| Dispatches | Ambulance and hospital assignments |
| Hospital Alerts | Hospital pre-alert requests and responses |
| Location Updates | Ambulance location history |
| Notifications | Emergency-related notifications |

### Why PostgreSQL + PostGIS?

PostgreSQL provides relational data storage, while PostGIS adds spatial data types and geographical operations.

PostGIS helps GoldenRoute:

- Store hospital and ambulance coordinates.
- Search for hospitals within a geographical radius.
- Calculate geographical distances.
- Perform location-based filtering.

**Example geographical query:**

```sql
SELECT
    name,
    ST_Distance(
        location,
        ST_SetSRID(
            ST_MakePoint(72.8777, 19.0760),
            4326
        )::geography
    ) AS distance_meters
FROM hospitals
ORDER BY distance_meters;
```

*This example assumes a geography-compatible `location` column and uses sample Mumbai coordinates.*

---

## 🔌 API Structure

The backend is organized around REST API endpoints.

| Module | Endpoint | Purpose |
|---|---|---|
| Authentication | `/api/auth` | User registration and login |
| Emergencies | `/api/emergencies` | Register and manage emergencies |
| Hospitals | `/api/hospitals` | Hospital information and availability |
| Ambulances | `/api/ambulances` | Ambulance information and locations |
| Dispatch | `/api/dispatch` | Hospital matching and dispatch |
| Health | `/api/health` | Backend health check |

### Example Health Check

```http
GET http://localhost:5000/api/health
```

Expected response:

```json
{
  "success": true,
  "status": "healthy",
  "service": "GoldenRoute Backend"
}
```

*These are planned API routes; only implemented and tested routes should be considered operational.*

---

## 🌐 External Services

| Service | Usage |
|---|---|
| OpenStreetMap | Map data |
| Leaflet | Interactive map display |
| OSRM | Road routing and estimated travel time |
| Open-Meteo | Weather and rainfall information |
| Aiven | Managed PostgreSQL hosting |

### OSRM
Provides road-network routing and estimated travel times.

### Open-Meteo
Provides weather forecasts and rainfall information that can help identify potentially adverse weather conditions.

### PostGIS
Enables geographical storage and location-based database queries.

---

## 🚀 Future Scope

GoldenRoute can be expanded with the following capabilities:

- AI-assisted hospital suitability and resource prediction.
- Predictive hospital demand analysis.
- Real-time traffic and verified road-closure integration.
- Flood-risk intelligence using reliable local data sources.
- Multilingual voice assistance for ambulance crews.
- Integration with hospital management systems.
- Integration with emergency response services.
- Advanced ambulance fleet management.
- Historical emergency analytics and geographical heatmaps.
- Improved offline support for network disruptions.

---

## 🛡️ Safety and Limitations

GoldenRoute is intended to support emergency coordination and decision-making.

- Hospital availability must be confirmed by participating hospitals.
- Outdated or unverified resource information must not be treated as confirmed readiness.
- Recommendations must not replace qualified medical judgment.
- Routing estimates may differ from actual travel times.
- Weather information does not independently confirm road flooding.
- Emergency transport must not be delayed while waiting for application responses.
- Demonstration data must be clearly distinguished from real hospital data.

The platform should be developed and tested with appropriate healthcare, privacy, and security safeguards before real-world deployment.

---

## 👥 Team

**Project Name:** GoldenRoute Mumbai

**GitHub Repository Owner:** [@rushi147311](https://github.com/rushi147311)

| Name | Role |
|---|---|
| Rushikesh Patil | Team Leader |
| Omkar Prajapati | Team Member |
| Ganesh Prabhu | Team Member |

### Project Links

- **GitHub Repository:** `https://github.com/rushi147311/GoldenRoute`
- **System Architecture:** [View on Figma](https://www.figma.com/board/5KFce27QUmdl4zEWOJ2YLU/GoldenRoute-System-Architecture?node-id=0-1&t=4QufsQ9PV96h7UtS-1)

---

## 🤝 Contributing

Contributions, suggestions, and improvements are welcome.

1. Fork the repository.
2. Create a new feature branch.

```bash
git checkout -b feature/your-feature-name
```

3. Commit your changes.

```bash
git commit -m "Add: your feature description"
```

4. Push your branch.

```bash
git push origin feature/your-feature-name
```

5. Open a Pull Request.

---

## 📄 License

This project is currently under development.

A suitable open-source license can be added before public distribution.

---

## 🚑 GoldenRoute Mumbai

**Not just the nearest hospital. The hospital ready to treat the patient.**