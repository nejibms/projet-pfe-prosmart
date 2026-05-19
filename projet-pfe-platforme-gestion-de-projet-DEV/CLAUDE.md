# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**ProSmart** is an AI-powered project management platform (PFE — Projet de Fin d'Études) built with a three-service architecture:
- **Frontend**: React 18 + Vite on port 3004
- **Backend**: Node.js + Express API on port 5000
- **AI Service**: Python FastAPI microservice on port 8001

## Running the Project

**All services at once (Windows):**
```bat
.\start-all.bat
```

**Individual services:**
```bash
# Backend (from /backend)
npm install
npm run dev        # nodemon with auto-reload
npm start          # production mode

# Frontend (from /frontend)
npm install
npm run dev        # Vite dev server on port 3004
npm run build      # production bundle

# AI Service (from /ai_service)
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8001

# Seed database with demo data (from /backend)
npm run seed
```

**Demo accounts** (password: `password123`):
- `ahmed@prosmart.tn`, `sarah@prosmart.tn`, `karim@prosmart.tn`, `direction@prosmart.tn`

## Architecture

### Request Flow
Browser → React (port 3004) → Vite proxy `/api` → Express (port 5000) → MongoDB Atlas  
Express backend also calls → FastAPI AI service (port 8001) → MongoDB Atlas (async via Motor)

### Backend Structure (`/backend`)
- `server.js` — Express entry point, mounts all routes
- `routes/` — 6 modules: `auth`, `projects`, `tasks`, `teams`, `dashboard`, `ai`
- `controllers/` — Business logic for each route module
- `models/` — Mongoose schemas: `User`, `Project`, `Task`
- `middleware/auth.js` — JWT verification; protects routes by role
- `services/` — AI computation logic (duration estimation, risk scoring, reassignment)
- `config/db.js` — MongoDB Atlas connection
- `seed/` — Demo data seeding

### Frontend Structure (`/frontend/src`)
- `App.jsx` — Router config with protected routes
- `context/AuthContext.jsx` — JWT token stored in localStorage; provides auth state globally
- `services/` — Axios API integration layer (all backend calls go through here)
- `pages/` — Dashboard, Projects, Tasks, Gantt, Teams, Login
- `components/` — Layout/shared UI components

### AI Service (`/ai_service`)
- `main.py` — FastAPI app with async endpoints for ML predictions
- Exposes endpoints consumed by the Express backend's `ai` route
- Uses Motor for async MongoDB reads, NumPy for calculations

### AI Feature Logic (in `/backend/services/`)
- **Duration estimation**: complexity + task dependencies + historical data
- **Risk scoring**: progress (35%) + team load (30%) + dependencies (20%) + delay history (15%)
- **Reassignment suggestions**: ranks team members by availability/workload

## Key Conventions

- **API proxy**: Vite forwards `/api/*` to `http://localhost:5000` — frontend always calls relative `/api/` paths
- **Auth**: JWT in localStorage, attached via Axios interceptors in the services layer
- **Roles**: `Administrateur`, `Chef projet`, `Développeur` (and others) — enforced in `middleware/auth.js`
- **Environment**: Backend uses `/backend/.env`; AI service uses `/ai_service/.env`
- **MongoDB**: Cloud Atlas — no local MongoDB instance needed
- **No test suite or linter is configured** in this project
