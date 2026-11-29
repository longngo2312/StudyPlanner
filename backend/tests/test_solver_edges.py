#tests/test_solver_edges.py
#edge cases for the solvers, runner (/solve, /compare) and scoring (/plan), plus API-boundary validation

from datetime import date, timedelta
import pytest
from fastapi.testclient import TestClient
import app.db as db_module
import app.services.runner as runner
from app.main import app
from app.models import Task, RawTask, SolveRequest, CompareRequest
from app.services.algorithms import dp, greedy, brute, ALGORITHMS
from app.services.scoring import score_tasks, urgency

ALL = [dp, greedy, brute]

def T(id, duration, benefit):
    return Task(id=id, name=id, duration=duration, benefit=benefit)

def J(id, duration, benefit, **extra):
    return {"id": id, "name": id, "duration": duration, "benefit": benefit, **extra}

@pytest.fixture
def client(tmp_path, monkeypatch):
    #temp SQLite file; the "with" runs startup (init_db) against it, never the real planner.db
    monkeypatch.setattr(db_module, "DB_PATH", tmp_path / "test.db")
    with TestClient(app, raise_server_exceptions=False) as c:   #a server crash shows up as a 500
        yield c
    assert (tmp_path / "test.db").exists()

#--- algorithms -------------------------------------------------------------

@pytest.mark.parametrize("fn", ALL)
def test_infeasible_every_task_too_long(fn):
    assert fn([T("a", 5, 10), T("b", 6, 20)], 4) == ([], 0.0, 0)

@pytest.mark.parametrize("fn", ALL)
def test_everything_fits_takes_everything(fn):
    ids, benefit, used = fn([T("a", 1, 1), T("b", 2, 2), T("c", 3, 3)], 100)
    assert sorted(ids) == ["a", "b", "c"] and benefit == 6 and used == 6

@pytest.mark.parametrize("fn", ALL)
def test_single_task_too_long(fn):
    assert fn([T("a", 2, 5)], 1) == ([], 0.0, 0)

@pytest.mark.parametrize("fn", ALL)
def test_tie_identical_tasks_earliest_wins(fn):
    #only one fits; all three solvers break the tie toward input order
    assert fn([T("a", 2, 5), T("b", 2, 5)], 2) == (["a"], 5.0, 2)

@pytest.mark.parametrize("fn", [dp, brute])
def test_zero_benefit_tasks_not_selected_by_optimal(fn):
    assert fn([T("a", 1, 0), T("b", 1, 0)], 5) == ([], 0.0, 0)

def test_greedy_takes_zero_benefit_tasks_if_they_fit():
    #documented difference: greedy fills time even with worthless tasks
    assert greedy([T("a", 1, 0)], 5) == (["a"], 0.0, 1)

@pytest.mark.parametrize("fn", ALL)
def test_float_benefits(fn):
    ids, benefit, _ = fn([T("a", 1, 0.1), T("b", 1, 0.2)], 2)
    assert sorted(ids) == ["a", "b"] and benefit == pytest.approx(0.3)

def test_greedy_prefers_ratio_over_raw_benefit():
    #a: 10/unit, b: 5/unit -> greedy takes a and can't fit b
    assert greedy([T("b", 4, 20), T("a", 1, 10)], 4) == (["a"], 10.0, 1)

def test_dp_selected_ids_keep_input_order():
    ids, _, _ = dp([T("z", 1, 1), T("y", 1, 1), T("x", 1, 1)], 3)
    assert ids == ["z", "y", "x"]

def test_large_input_dp_and_greedy():
    #300 unit tasks with benefit i: optimal is the top `cap` benefits
    tasks = [T(str(i), 1, float(i)) for i in range(300)]
    cap = 120
    expected = sum(range(300 - cap, 300))
    for fn in (dp, greedy):
        ids, benefit, used = fn(tasks, cap)
        assert used == cap and benefit == expected and len(set(ids)) == cap

def test_large_capacity_dp_mixed_durations():
    tasks = [T(str(i), (i % 17) + 1, float((i * 37) % 101)) for i in range(150)]
    ids, benefit, used = dp(tasks, 2000)
    assert used <= 2000 and benefit >= greedy(tasks, 2000)[1]

def test_algorithms_registry():
    assert ALGORITHMS == {"dp": dp, "greedy": greedy, "brute": brute}

#--- runner -----------------------------------------------------------------

def test_run_reports_algorithm_and_timing():
    r = runner.run(SolveRequest(tasks=[T("a", 1, 5)], capacity=1, algorithm="brute"))
    assert r.algorithm == "brute" and r.selected_ids == ["a"] and r.runtime_ms >= 0 and r.quality is None

def test_compare_all_zero_benefit_quality_is_one():
    res = runner.compare(CompareRequest(tasks=[T("a", 1, 0)], capacity=1))
    assert res.best_benefit == 0 and all(r.quality == 1.0 for r in res.results)

def test_compare_empty_tasks():
    res = runner.compare(CompareRequest(tasks=[], capacity=10))
    assert res.best_benefit == 0 and res.skipped == {}
    assert [(r.algorithm, r.selected_ids, r.quality) for r in res.results] == \
        [("dp", [], 1.0), ("greedy", [], 1.0), ("brute", [], 1.0)]

def test_compare_quality_reflects_greedy_shortfall():
    tasks = [T("a", 1, 6), T("b", 5, 25), T("c", 5, 25)]
    res = {r.algorithm: r for r in runner.compare(CompareRequest(tasks=tasks, capacity=10)).results}
    assert res["dp"].quality == res["brute"].quality == 1.0
    assert res["greedy"].quality == pytest.approx(31 / 50)

def test_compare_brute_limit_boundary(monkeypatch):
    monkeypatch.setattr(runner, "BRUTE_LIMIT", 4)
    at = runner.compare(CompareRequest(tasks=[T(str(i), 1, 1) for i in range(4)], capacity=2))
    assert at.skipped == {} and len(at.results) == 3
    over = runner.compare(CompareRequest(tasks=[T(str(i), 1, 1) for i in range(5)], capacity=2))
    assert over.skipped == {"brute": "5 tasks exceeds the brute force limit of 4"}
    assert [r.algorithm for r in over.results] == ["dp", "greedy"]
    assert over.best_benefit == 2

#--- scoring (feeds /plan) --------------------------------------------------

TODAY = date(2026, 11, 17)

@pytest.mark.parametrize("delta,expected", [
    (-30, 3.0), (-1, 3.0), (0, 3.0),   #past and same-day deadlines are max urgency
    (1, 2.5), (2, 2.5), (3, 2.0), (7, 2.0), (8, 1.5), (14, 1.5), (15, 1.0),
])
def test_urgency_tiers(delta, expected):
    assert urgency(TODAY + timedelta(days=delta), TODAY) == expected

def test_score_defaults_to_real_today():
    t = RawTask(id="a", name="x", duration=1, priority=1, grade_weight=1, deadline=date.today())
    assert score_tasks([t])[0].benefit == 3.0

def test_score_zero_grade_weight_and_fields_carried():
    t = RawTask(id="a", name="x", duration=3, priority=5, grade_weight=0, course_id="CSCE")
    s = score_tasks([t], TODAY)[0]
    assert (s.benefit, s.deadline, s.course_id, s.duration) == (0.0, None, "CSCE", 3)

def test_score_rounds_to_two_places():
    t = RawTask(id="a", name="x", duration=1, priority=1, grade_weight=0.333, deadline=TODAY + timedelta(days=1))
    assert score_tasks([t], TODAY)[0].benefit == 0.83   #0.333 * 2.5 = 0.8325

def test_score_empty():
    assert score_tasks([], TODAY) == []

#--- API: /solve ------------------------------------------------------------

@pytest.mark.parametrize("alg", ["dp", "greedy", "brute"])
def test_solve_each_algorithm(client, alg):
    body = {"tasks": [J("a", 1, 6), J("b", 5, 25), J("c", 5, 25)], "capacity": 10, "algorithm": alg}
    r = client.post("/solve", json=body)
    assert r.status_code == 200
    data = r.json()
    assert data["algorithm"] == alg and data["total_time"] <= 10 and data["quality"] is None
    assert data["total_benefit"] == (31 if alg == "greedy" else 50)

def test_solve_defaults_to_dp(client):
    assert client.post("/solve", json={"tasks": [J("a", 1, 1)], "capacity": 1}).json()["algorithm"] == "dp"

def test_solve_single_task(client):
    data = client.post("/solve", json={"tasks": [J("a", 3, 7.5)], "capacity": 3}).json()
    assert (data["selected_ids"], data["total_benefit"], data["total_time"]) == (["a"], 7.5, 3)

def test_solve_large_input(client):
    tasks = [J(str(i), (i % 5) + 1, float(i % 13)) for i in range(500)]
    data = client.post("/solve", json={"tasks": tasks, "capacity": 400}).json()
    assert 0 < data["total_time"] <= 400

BAD_SOLVE_BODIES = {
    "missing capacity": {"tasks": []},
    "missing tasks": {"capacity": 5},
    "negative capacity": {"tasks": [], "capacity": -1},
    "fractional capacity": {"tasks": [], "capacity": 2.5},
    "zero duration": {"tasks": [J("a", 0, 1)], "capacity": 5},
    "negative duration": {"tasks": [J("a", -2, 1)], "capacity": 5},
    "fractional duration": {"tasks": [J("a", 1.5, 1)], "capacity": 5},
    "missing duration": {"tasks": [{"id": "a", "name": "a", "benefit": 1}], "capacity": 5},
    "null duration": {"tasks": [J("a", None, 1)], "capacity": 5},
    "negative benefit": {"tasks": [J("a", 1, -1)], "capacity": 5},
    "missing benefit": {"tasks": [{"id": "a", "name": "a", "duration": 1}], "capacity": 5},
    "missing id": {"tasks": [{"name": "a", "duration": 1, "benefit": 1}], "capacity": 5},
    "tasks not a list": {"tasks": {"a": 1}, "capacity": 5},
    "unknown algorithm": {"tasks": [], "capacity": 5, "algorithm": "simulated_annealing"},
    "non-numeric duration": {"tasks": [J("a", "abc", 1)], "capacity": 5},
}

@pytest.mark.parametrize("body", BAD_SOLVE_BODIES.values(), ids=BAD_SOLVE_BODIES.keys())
def test_solve_rejects_malformed(client, body):
    assert client.post("/solve", json=body).status_code == 422

@pytest.mark.parametrize("raw", ["", "not json", "[]", "null"])
def test_solve_rejects_non_object_body(client, raw):
    r = client.post("/solve", content=raw, headers={"content-type": "application/json"})
    assert r.status_code == 422

@pytest.mark.xfail(strict=True, reason="BUG: json.loads accepts Infinity/NaN; Infinity benefit returns 200 with "
                   "total_benefit null, NaN crashes the 422 handler with a 500")
@pytest.mark.parametrize("raw", [
    '{"tasks":[{"id":"a","name":"a","duration":1,"benefit":Infinity}],"capacity":1}',
    '{"tasks":[{"id":"a","name":"a","duration":1,"benefit":NaN}],"capacity":1}',
    '{"tasks":[],"capacity":NaN}',
], ids=["inf-benefit", "nan-benefit", "nan-capacity"])
def test_solve_rejects_non_finite_numbers(client, raw):
    r = client.post("/solve", content=raw, headers={"content-type": "application/json"})
    assert r.status_code == 422

@pytest.mark.xfail(strict=True, reason="BUG: /solve does not enforce BRUTE_LIMIT; brute with many tasks runs O(n*2^n)")
def test_solve_brute_over_limit_is_rejected(client, monkeypatch):
    monkeypatch.setattr(runner, "BRUTE_LIMIT", 3)
    tasks = [J(str(i), 1, 1) for i in range(4)]
    assert client.post("/solve", json={"tasks": tasks, "capacity": 2, "algorithm": "brute"}).status_code == 422

@pytest.mark.xfail(strict=True, reason="BUG: duplicate task ids are accepted and the same id is selected twice")
def test_solve_rejects_duplicate_ids(client):
    r = client.post("/solve", json={"tasks": [J("a", 1, 5), J("a", 1, 5)], "capacity": 2})
    assert r.status_code == 422

#--- API: /compare ----------------------------------------------------------

def test_compare_endpoint_quality_and_best(client):
    body = {"tasks": [J("a", 1, 6), J("b", 5, 25), J("c", 5, 25)], "capacity": 10}
    data = client.post("/compare", json=body).json()
    q = {r["algorithm"]: r["quality"] for r in data["results"]}
    assert data["best_benefit"] == 50 and data["skipped"] == {}
    assert q["dp"] == q["brute"] == 1.0 and q["greedy"] == pytest.approx(0.62)

def test_compare_endpoint_empty_and_infeasible(client):
    for tasks in ([], [J("a", 9, 9)]):
        data = client.post("/compare", json={"tasks": tasks, "capacity": 3}).json()
        assert data["best_benefit"] == 0
        assert all(r["selected_ids"] == [] and r["quality"] == 1.0 for r in data["results"])

def test_compare_endpoint_exactly_at_brute_limit_runs_brute(client, monkeypatch):
    monkeypatch.setattr(runner, "BRUTE_LIMIT", 6)
    tasks = [J(str(i), 1, i) for i in range(6)]
    data = client.post("/compare", json={"tasks": tasks, "capacity": 3}).json()
    assert [r["algorithm"] for r in data["results"]] == ["dp", "greedy", "brute"]
    assert data["best_benefit"] == 5 + 4 + 3

@pytest.mark.parametrize("body", [
    {"tasks": []}, {"capacity": 1}, {"tasks": [], "capacity": -5},
    {"tasks": [J("a", 0, 1)], "capacity": 1}, {"tasks": [J("a", 1, -3)], "capacity": 1},
])
def test_compare_rejects_malformed(client, body):
    assert client.post("/compare", json=body).status_code == 422

#--- API: /plan and /score (scoring + solver) -------------------------------

def RAW(id, duration, priority, weight, deadline=None):
    d = {"id": id, "name": id, "duration": duration, "priority": priority, "grade_weight": weight}
    if deadline:
        d["deadline"] = deadline
    return d

def test_plan_prefers_overdue_and_due_today(client):
    #same priority/weight/duration; only room for two, so the past + same-day deadlines win
    tasks = [RAW("later", 2, 3, 10, "2026-12-30"), RAW("past", 2, 3, 10, "2026-11-01"),
             RAW("today", 2, 3, 10, "2026-11-17"), RAW("none", 2, 3, 10)]
    data = client.post("/plan", json={"tasks": tasks, "capacity": 4, "today": "2026-11-17"}).json()
    assert sorted(data["selected_ids"]) == ["past", "today"] and data["total_benefit"] == 180

def test_plan_empty_and_greedy(client):
    assert client.post("/plan", json={"tasks": [], "capacity": 5}).json()["selected_ids"] == []
    data = client.post("/plan", json={"tasks": [RAW("a", 1, 1, 1)], "capacity": 5, "algorithm": "greedy"}).json()
    assert data["algorithm"] == "greedy" and data["selected_ids"] == ["a"]

@pytest.mark.parametrize("task", [
    RAW("a", 1, 0, 10), RAW("a", 1, 6, 10), RAW("a", 1, 3, -1), RAW("a", 1, 3, 101),
    RAW("a", 0, 3, 10), RAW("a", 1, 3, 10, "not-a-date"),
])
def test_plan_rejects_bad_raw_tasks(client, task):
    assert client.post("/plan", json={"tasks": [task], "capacity": 5}).status_code == 422

def test_score_endpoint(client):
    data = client.post("/score", json=[RAW("a", 1, 2, 10)]).json()
    assert data[0]["benefit"] == 20.0 and data[0]["deadline"] is None
