import os
import datetime
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException, status, Body
from fastapi.security import OAuth2PasswordBearer
from fastapi.middleware.cors import CORSMiddleware
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, Field
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
import numpy as np
from bson import ObjectId

# --- CONFIGURATION (PFE TECH SPEC) ---
load_dotenv()
app = FastAPI(title="ProSmart AI-Powered Backend (Python)")

# CORS (Robust regex for local connection)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex='http://.*',
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Auth & Database
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")
client = AsyncIOMotorClient(os.getenv("MONGODB_URI"))
db = client.get_default_database()


async def ensure_demo_users():
    # Keep demo login credentials in sync with frontend quick-login buttons.
    demo_users = [
        {"firstName": "Ahmed", "lastName": "Admin", "email": "ahmed@prosmart.tn", "role": "Administrateur"},
        {"firstName": "Sarah", "lastName": "Manager", "email": "sarah@prosmart.tn", "role": "Chef projet"},
        {"firstName": "Karim", "lastName": "Dev", "email": "karim@prosmart.tn", "role": "Développeur"},
        {"firstName": "Direction", "lastName": "ProSmart", "email": "direction@prosmart.tn", "role": "Direction"},
    ]
    for u in demo_users:
        existing = await db.users.find_one({"email": u["email"]})
        if existing:
            continue
        await db.users.insert_one(
            {
                "firstName": u["firstName"],
                "lastName": u["lastName"],
                "email": u["email"],
                "password": get_password_hash("password123"),
                "role": u["role"],
                "skills": [],
                "workload": 0,
                "status": "active",
                "createdAt": datetime.datetime.utcnow(),
                "updatedAt": datetime.datetime.utcnow(),
            }
        )


@app.on_event("startup")
async def startup_seed_demo_users():
    await ensure_demo_users()

# --- MODÈLES (PFE DATA SPEC AVEC CHAMPS IA) ---

class UserSchema(BaseModel):
    firstName: str
    lastName: str
    email: str
    password: Optional[str] = None
    role: str = "Développeur"
    skills: List[str] = []
    workload: int = 0
    status: str = "active"

class ProjectSchema(BaseModel):
    name: str
    shortCode: str
    description: str = ""
    status: str = "En cours"
    priority: str = "Moyenne"
    progress: int = 0
    budget: float = 0
    deadline: str
    manager: Optional[str] = None
    members: List[str] = []
    color: str = "#6EE7B7"
    # Nouveaux champs persistants pour l'IA (PFE 5.2)
    ai_risk_score: Optional[float] = 0
    ai_delay_probability: Optional[str] = "0%"
    ai_alerts: Optional[List[str]] = []

class TaskSchema(BaseModel):
    title: str
    description: str = ""
    status: str = "todo"
    priority: str = "Moyenne"
    category: str = "Dev"
    progress: int = 0
    project: str
    assignee: Optional[str] = None
    deadline: Optional[str] = None
    # Champs persistants pour l'IA (PFE 5.1 & 5.3)
    duration: Optional[float] = 0
    ai_duration_estimate: Optional[float] = 0
    ai_suggestions: Optional[List[dict]] = []
    overload_warning: Optional[bool] = False

# --- AUTH LOGIC (JWT) ---

def get_password_hash(password):
    return pwd_context.hash(password)

import bcrypt

def verify_password(plain_password, hashed_password):
    try:
        return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))
    except Exception:
        return False

# Create access token and other functions...

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.datetime.utcnow() + datetime.timedelta(minutes=int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 10080)))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, os.getenv("JWT_SECRET"), algorithm=os.getenv("JWT_ALGORITHM", "HS256"))

def sanitize_mongo(data):
    if isinstance(data, list):
        return [sanitize_mongo(d) for d in data]
    if isinstance(data, dict):
        new_data = {}
        for k, v in data.items():
            if isinstance(v, ObjectId):
                new_data[k] = str(v)
            elif isinstance(v, (list, dict)):
                new_data[k] = sanitize_mongo(v)
            else:
                new_data[k] = v
        return new_data
    if isinstance(data, ObjectId):
        return str(data)
    return data

async def get_current_user(token: str = Depends(oauth2_scheme)):
    try:
        payload = jwt.decode(token, os.getenv("JWT_SECRET"), algorithms=[os.getenv("JWT_ALGORITHM")])
        user_id = payload.get("id")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
        user = await db.users.find_one({"_id": ObjectId(user_id)})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return sanitize_mongo(user)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid auth credentials")

@app.get("/api/health")
async def health():
    return {"success": True, "message": "ProSmart AI Service en ligne (Python)"}

# --- ROUTES AUTH ---

@app.post("/api/auth/login")
async def login(credentials: dict = Body(...)):
    user = await db.users.find_one({"email": credentials.get("email")})
    if not user or not verify_password(credentials.get("password"), user["password"]):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")
    
    token = create_access_token({"id": str(user["_id"]), "role": user["role"]})
    return {
        "success": True,
        "token": token,
        "user": {
            "id": str(user["_id"]),
            "firstName": user["firstName"],
            "lastName": user["lastName"],
            "role": user["role"]
        }
    }

# --- ROUTES PROJETS & TÂCHES (CRUD) ---

@app.get("/api/projects")
async def get_projects(user = Depends(get_current_user)):
    projects = await db.projects.find().to_list(100)
    return {"success": True, "data": sanitize_mongo(projects)}

@app.post("/api/projects")
async def create_project(project: dict = Body(...), user = Depends(get_current_user)):
    project["createdAt"] = datetime.datetime.utcnow()
    project["updatedAt"] = datetime.datetime.utcnow()
    
    # Génération automatique du code court (ex: "Projet Alpha" -> "PA")
    if "shortCode" not in project or not project["shortCode"]:
        name = project.get("name", "PR")
        project["shortCode"] = "".join([w[0].upper() for w in name.split()])[:3]
        
    # Attribution d'une couleur aléatoire pour le design
    if "color" not in project:
        colors = ["#6EE7B7", "#60A5FA", "#A855F7", "#FBB924", "#F87171"]
        project["color"] = colors[len(project["name"]) % len(colors)]
        
    if "progress" not in project: project["progress"] = 0
    if "status" not in project: project["status"] = "En cours"
    
    result = await db.projects.insert_one(project)
    return {"success": True, "id": str(result.inserted_id)}

@app.get("/api/tasks")
async def get_tasks(user = Depends(get_current_user)):
    tasks = await db.tasks.find().to_list(200)
    return {"success": True, "data": sanitize_mongo(tasks)}

@app.get("/api/tasks/kanban")
async def get_kanban(user = Depends(get_current_user)):
    tasks = await db.tasks.find().to_list(200)
    kb = {"todo": [], "inprogress": [], "blocked": [], "done": []}
    for t in tasks:
        ft = {
            "id": str(t["_id"]), "title": t["title"], "desc": t.get("description", ""),
            "cat": t.get("category", "Dev"), "prio": t.get("priority", "Moyenne"),
            "progress": t.get("progress", 0), "assignee": t.get("assignee", "??"),
            "duration": t.get("duration", 0), "ai_duration": t.get("ai_duration_estimate", 0),
            "status": t.get("status", "todo")
        }
        kb[t.get("status", "todo")].append(ft)
    return {"success": True, "data": sanitize_mongo(kb)}

@app.get("/api/users/members")
async def get_members(user = Depends(get_current_user)):
    members = await db.users.find().to_list(100)
    return {"success": True, "data": sanitize_mongo(members)}

@app.post("/api/tasks")
async def create_task(task: dict = Body(...), user = Depends(get_current_user)):
    task["createdAt"] = datetime.datetime.utcnow()
    task["updatedAt"] = datetime.datetime.utcnow()
    # On s'assure que le projet est bien lié
    if "project" not in task:
        # On prend le premier projet par défaut pour la démo si besoin
        first_proj = await db.projects.find_one()
        if first_proj: task["project"] = str(first_proj["_id"])
    
    result = await db.tasks.insert_one(task)
    return {"success": True, "id": str(result.inserted_id)}

@app.put("/api/tasks/{task_id}/status")
async def update_task_status(task_id: str, payload: dict = Body(...), user = Depends(get_current_user)):
    new_status = payload.get("status")
    await db.tasks.update_one({"_id": ObjectId(task_id)}, {"$set": {"status": new_status, "updatedAt": datetime.datetime.utcnow()}})
    return {"success": True}

# --- MODULE IA AVEC PERSISTANCE EN BASE (PFE 5.1, 5.2, 5.3) ---

@app.post("/api/ai/predict/duration")
async def predict_duration(req: dict = Body(...)):
    task_id = req.get("task_id")
    comp = int(req.get("complexity", 3))
    
    # Calcul 5.1
    estimate = round(15.0 * (1.0 + (comp * 0.2)) * 0.8, 1)
    
    # PERSISTANCE : Mise à jour de la tâche dans MongoDB
    if task_id:
        await db.tasks.update_one(
            {"_id": ObjectId(task_id)}, 
            {"$set": {"ai_duration_estimate": estimate, "updatedAt": datetime.datetime.utcnow()}}
        )
    
    return {"estimated_hours": estimate}

@app.post("/api/ai/predict/risk")
async def predict_risk(req: dict = Body(...)):
    project_id = req.get("project_id")
    prog = int(req.get("progress", 0))
    load = int(req.get("team_load", 50))
    
    # Calcul 5.2 (Risque et Probabilité)
    risk = (100 - prog) * 0.5 + (load * 0.3)
    score = round(min(risk, 99), 1)
    proba = f"{score}%"
    alerts = ["Alerte PFE : Réaffectation critique requise" if score > 60 else "Surveillance normale"]
    
    # PERSISTANCE : Mise à jour du projet dans MongoDB
    if project_id:
        await db.projects.update_one(
            {"_id": ObjectId(project_id)},
            {"$set": {
                "ai_risk_score": score,
                "ai_delay_probability": proba,
                "ai_alerts": alerts,
                "updatedAt": datetime.datetime.utcnow()
            }}
        )
    
    return {
        "risk_score": score,
        "delay_probability": proba,
        "early_alerts": alerts,
        "factors": ["Surcharge détectée" if load > 75 else "Charge stable"]
    }

@app.post("/api/ai/optimize/reassignment")
async def ai_reassignment(req: dict = Body(...)):
    task_id = req.get("task_id")
    members = req.get("current_members", [])
    
    # Calcul 5.3 (Surcharge)
    suggs = []
    for m in members:
        is_over = m["workload"] >= 85
        score = (100 - m["workload"]) * 0.7 if not is_over else 10
        suggs.append({"name": m["name"], "score": round(score, 1), "is_overloaded": is_over})
    
    suggs.sort(key=lambda x: x["score"], reverse=True)
    overload = any(s["is_overloaded"] for s in suggs)
    
    # PERSISTANCE : Mise à jour de la tâche avec les suggestions IA
    if task_id:
        await db.tasks.update_one(
            {"_id": ObjectId(task_id)},
            {"$set": {
                "ai_suggestions": suggs[:3],
                "overload_warning": overload,
                "updatedAt": datetime.datetime.utcnow()
            }}
        )
    
    return {
        "ranked_suggestions": suggs[:3],
        "overload_detected": overload
    }

# --- STATS API ---

@app.get("/api/dashboard/stats")
async def get_stats(user = Depends(get_current_user)):
    total_projects = await db.projects.count_documents({})
    active_projects = await db.projects.count_documents({"status": "En cours"})
    total_tasks = await db.tasks.count_documents({})
    total_members = await db.users.count_documents({})
    
    recent_projects = await db.projects.find().sort("updatedAt", -1).limit(4).to_list(4)
    
    return {
        "success": True,
        "data": {
            "stats": {
                "totalProjects": total_projects,
                "activeProjects": active_projects,
                "totalTasks": total_tasks,
                "totalMembers": total_members
            },
            "recentProjects": sanitize_mongo(recent_projects)
        }
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=5000)
