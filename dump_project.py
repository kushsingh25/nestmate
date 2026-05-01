import os

output_file = "project_dump.txt"

project_structure = """
nestmate-ml/
│   ├── backend/
│   │   ├── .env
│   │   ├── package.json
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── seed.js
│   │   │   ├── migrations/
│   │   │   │   ├── migration_lock.toml
│   │   │   │   ├── 20260430194047_add_enums/
│   │   │   │   │   ├── migration.sql
│   │   ├── src/
│   │   │   ├── index.js
│   │   │   ├── lib/
│   │   │   │   ├── prisma.js
│   │   │   ├── middleware/
│   │   │   │   ├── auth.js
│   │   │   ├── routes/
│   │   │   │   ├── auth.js
│   │   │   │   ├── listings.js
│   │   │   │   ├── messages.js
│   │   │   │   ├── pools.js
│   │   │   │   ├── tags.js
│   ├── frontend/
│   │   ├── .gitignore
│   │   ├── eslint.config.js
│   │   ├── index.html
│   │   ├── package.json
│   │   ├── README.md
│   │   ├── vite.config.js
│   │   ├── public/
│   │   │   ├── favicon.svg
│   │   │   ├── icons.svg
│   │   ├── src/
│   │   │   ├── App.jsx
│   │   │   ├── index.css
│   │   │   ├── main.jsx
│   │   │   ├── api/
│   │   │   │   ├── client.js
│   │   │   ├── components/
│   │   │   │   ├── Navbar.jsx
│   │   │   ├── context/
│   │   │   │   ├── AuthContext.jsx
│   │   │   ├── pages/
│   │   │   │   ├── Landing.jsx
│   │   │   │   ├── ListingDetail.jsx
│   │   │   │   ├── Listings.jsx
│   │   │   │   ├── Login.jsx
│   │   │   │   ├── PoolDetail.jsx
│   │   │   │   ├── Pools.jsx
│   │   │   │   ├── Profile.jsx
│   │   │   │   ├── Register.jsx
│   ├── ml/
│   │   ├── main.py
│   │   ├── requirements.txt
│   │   ├── train.py
│   │   ├── data/
│   │   │   ├── generate_profiles.py
│   │   │   ├── habit_profiles.csv
│   │   │   ├── preprocess.py
│   │   │   ├── __init__.py
│   │   ├── models/
│   │   │   ├── fraud_model.pkl
│   │   │   ├── fraud_model.py
│   │   │   ├── kmeans.pkl
│   │   │   ├── match_model.py
│   │   │   ├── __init__.py
│   │   ├── routers/
│   │   │   ├── fraud.py
│   │   │   ├── matching.py
│   │   │   ├── __init__.py
"""

files = [
    # backend
    "backend/.env",
    "backend/package.json",
    "backend/prisma/schema.prisma",
    "backend/prisma/seed.js",
    "backend/prisma/migrations/migration_lock.toml",
    "backend/prisma/migrations/20260430194047_add_enums/migration.sql",

    "backend/src/index.js",
    "backend/src/lib/prisma.js",
    "backend/src/middleware/auth.js",
    "backend/src/routes/auth.js",
    "backend/src/routes/listings.js",
    "backend/src/routes/messages.js",
    "backend/src/routes/pools.js",
    "backend/src/routes/tags.js",

    # frontend (filtered)
    "frontend/.gitignore",
    "frontend/eslint.config.js",
    "frontend/index.html",
    "frontend/vite.config.js",

    "frontend/src/App.jsx",
    "frontend/src/index.css",
    "frontend/src/main.jsx",

    "frontend/src/api/client.js",
    "frontend/src/components/Navbar.jsx",
    "frontend/src/context/AuthContext.jsx",

    "frontend/src/pages/Landing.jsx",
    "frontend/src/pages/ListingDetail.jsx",
    "frontend/src/pages/Listings.jsx",
    "frontend/src/pages/Login.jsx",
    "frontend/src/pages/PoolDetail.jsx",
    "frontend/src/pages/Pools.jsx",
    "frontend/src/pages/Profile.jsx",
    "frontend/src/pages/Register.jsx",

    # ml (NO csv / pkl)
    "ml/main.py",
    "ml/requirements.txt",
    "ml/train.py",

    "ml/data/generate_profiles.py",
    "ml/data/preprocess.py",
    "ml/data/__init__.py",

    "ml/models/fraud_model.py",
    "ml/models/match_model.py",
    "ml/models/__init__.py",

    "ml/routers/fraud.py",
    "ml/routers/matching.py",
    "ml/routers/__init__.py",
]

def read_file(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return f.read()
    except:
        return "[Could not read file]"

with open(output_file, "w", encoding="utf-8") as out:
    
    out.write("======== PROJECT STRUCTURE ========\n\n")
    out.write(project_structure)
    out.write("\n\n\n")

    for file in files:
        if os.path.exists(file):
            content = read_file(file)
        else:
            content = "[File not found]"

        out.write(f"________{os.path.basename(file)}------{file}--------\n\n")
        out.write(content)
        out.write("\n\n\n")

print("Dump created successfully:", output_file)