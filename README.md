# StudyPlanner: Algorithm Based Optimizer
 
## Team members:
Jack Ngo, Ishani Bhagunde, Coleman Hicks

## Project Summary
StudyPlanner is a planning system that helps students organize and prioritize academic tasks and study time. The system assigns benefit scores to tasks based on factors including priority, grade wright, and urgency of deadlines. It then offers the use of three optimization algorithms to decide which tasks should be completed within a defined time capacity.

### Algorithms Used  
**Dynamic Programming:** Finds an optimal combination of tasks that maximizes total benefit within the available time  
**Greedy Algorithm:** Selects tasks based on benefit relative to their required time. It provides a faster solution, but may not be optimal  
**Brute Force:** Evaluates possible tasks combinations to find the optimal solution. Restricted to smaller task sets since it is computationally expensive  

**Other features**   
Scoring layer that turns priority, grade weight, and deadline into a benefit value saved profiles, tasks, and plans (SQLite)   
Rescheduling after missed time or completed tasks  
Sample profiles and task data  
Algorithm benchmarking to measure runtime and solution quality with growth of input size  
React frontend for managing profiles, tasks, generated study plans, comparisons, and benchmarks  

**Time units**  
Capacity and task durations are measured in 30-minute blocks (2 blocks = 1 hour, so a 45-hour week is 90 blocks).

**Scoring**  
Formula:
```
benefit = priority (1–5) × grade_weight (0–100) × urgency
```
Priority ranges from 1–5, and grade weight ranges from 0–100  
Urgency depends on the number of days until the deadline: Overdue or due today 3.0, 1–2 days 2.5, 3–7 days 2.0, 8–14 days 1.5, otherwise 1.0.

## Technologies Used and Dependencies
**Backend:**  
<ul>
    <li>Python 3.12</l1>
    <li>FastAPI</l1>  
    <li>SQLite</l1>
    <li>Pydantic</l1>
    <li>Pytest</l1>
    <li>Uvicorn</l1>
    <li>HTTPX</l1>
</ul>

**Frontend:**  
<ul>
    <li>React</li>
    <li>TypeScript</li>
    <li>Vite</li>
    <li>CSS</li>
</ul> 

### Requirements
Python 3.12 or newer  
Backend packages (installed from backend/requirements.txt): FastAPI, Uvicorn, pytest, httpx, matplotlib

**Repository Structure**  
```
backend/
  app/
    main.py              app entry point, CORS, routers
    models.py            Pydantic request/response models
    db.py                SQLite connection helper and schema
    routes/
      auth.py            register, login, logout
      plan.py            stateless endpoints: /solve, /compare, /plan, /score
      profiles.py        profiles, tasks, plans, reschedule, compare, seed
      benchmark.py       /benchmark and /seed/* sample data
    services/
      algorithms.py      dp, greedy, brute force
      runner.py          runs and times a solver; compare()
      scoring.py         benefit formula
      datagen.py         synthetic personas, courses, and tasks
      benchmark.py       benchmark runner
  scripts/
    plot_benchmarks.py   generates the benchmark plots and CSV
  tests/                 pytest suite
frontend/  
  src/  
    api.ts               backend API communication  
    main.tsx             react app entrypoint  
    style.css            frontend styling  
  index.html             main HTML page  
  package.json           frontend dependencies and scripts
  package-lock.json      locked dependency versions
  README.md              frontend setup and usage instructions
```

## Installation and Execution
1. Set up the environment and install dependencies. from the project root, open PowerShell and run:  
```
cd backend

python -m venv .venv  
.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt  
cd ..
```

2. Start the application. From the project root, run:
```
./start.ps1
```

Alternatively, the backend and frontend can be started manually in separate terminals:

Backend (PowerShell):
```
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Frontend (second terminal, from the project root):
```
cd frontend
npm install
npm run dev
```
3. Once both servers have started:  
Frontend: http://localhost:5173  
Backend API: http://localhost:8000  
API Documentation (Swagger): http://localhost:8000/docs  

## Example Usage
1. Open the frontend at http://localhost:5173

2. Register an account or log in with an existing account

3. Load sample profiles or create a new study profile

4. Add tasks with details such as priority, deadline, duration, and grade weight. Tasks can also be edited, deleted, or marked as completed

5. Generate a study plan to see which tasks are selected based on available time and calculated benefit scores

6. Use the Comparison tab to compare the Dynamic Programming, Greedy, and Brute Force algorithms

7. Use the Benchmarks tab to evaluate algorithm performance

8. Update tasks or available study time and generate a new plan as needed