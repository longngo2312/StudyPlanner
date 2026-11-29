# StudyPlanner frontend

Requires Node.js 22 (recommended) and the existing Python backend. From the project root, open two terminals.

Backend (Windows PowerShell):

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Frontend (second terminal, project root):

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 (not 127.0.0.1, because the existing CORS configuration allows localhost). API docs: http://localhost:8000/docs.

Register an account, load sample profiles or create your own, then add tasks and generate a plan. Use the Comparison and Benchmarks tabs for the project demonstration. Time units are deliberately generic: use the same unit for capacity, duration and time used. The backend returns task selections, not calendar slots. The current frontend uses plain CSS and React state to minimize dependencies; it does not use Tailwind, shadcn/ui or Zustand. Authentication tokens are kept in sessionStorage for local development. Production deployment requires HTTPS and appropriate API URL/CORS configuration.

`npm run build` checks TypeScript and builds the frontend. No backend files were modified.
