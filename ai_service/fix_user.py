import os
import asyncio
import bcrypt
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

load_dotenv()

async def fix_account():
    client = AsyncIOMotorClient(os.getenv("MONGODB_URI"))
    db = client.get_default_database()
    
    email = "ahmed@prosmart.tn"
    pwd = "password123"
    # Méthode brute et directe pour le cryptage
    hashed = bcrypt.hashpw(pwd.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    
    user = await db.users.find_one({"email": email})
    if user:
        print(f"✅ UTILISATEUR TROUVÉ : {email}")
        await db.users.update_one({"_id": user["_id"]}, {"$set": {"password": hashed, "status": "active"}})
        print("🔧 MOT DE PASSE RÉINITIALISÉ (password123)")
    else:
        print(f"➕ UTILISATEUR NON TROUVÉ : Création de {email}...")
        await db.users.insert_one({
            "firstName": "Ahmed",
            "lastName": "Nejib",
            "email": email,
            "password": hashed,
            "role": "Administrateur",
            "status": "active",
            "skills": ["Python", "FastAPI", "React", "AI"],
            "workload": 0
        })
        print("🌟 COMPTE CRÉÉ AVEC SUCCÈS !")

if __name__ == "__main__":
    asyncio.run(fix_account())
