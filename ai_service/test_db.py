import os
import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

load_dotenv()

async def test_mongodb():
    uri = os.getenv("MONGODB_URI")
    print(f"Tentative de connexion à : {uri[:20]}...")
    
    client = AsyncIOMotorClient(uri)
    try:
        # Test de ping
        await client.admin.command('ping')
        print("✅ CONNEXION RÉUSSIE À MONGODB !")
        
        db = client.get_default_database()
        user_count = await db.users.count_documents({})
        proj_count = await db.projects.count_documents({})
        
        print(f"📄 Utilisateurs en base : {user_count}")
        print(f"📄 Projets en base : {proj_count}")
        
    except Exception as e:
        print(f"❌ ERREUR DE CONNEXION : {e}")
    finally:
        client.close()

if __name__ == "__main__":
    asyncio.run(test_mongodb())
