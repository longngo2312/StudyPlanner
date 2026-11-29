import "./style.css";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  api,
  names,
  type Algorithm,
  type Benchmark,
  type Comparison,
  type Plan,
  type Profile,
  type Result,
  type Task,
} from "./api";
const blank = () => ({
  name: "",
  duration: 1,
  priority: 3,
  grade_weight: 10,
  deadline: "",
  course_id: "",
});
function Results({ result: r }: { result: Result }) {
  return (
    <section className="result">
      <h3>{names[r.algorithm]}</h3>
      <div className="stats">
        <div>
          Time units<strong>{r.total_time}</strong>
        </div>
        <div>
          Benefit<strong>{r.total_benefit.toFixed(2)}</strong>
        </div>
        <div>
          Runtime (ms)<strong>{r.runtime_ms.toFixed(4)}</strong>
        </div>
        {r.quality != null && (
          <div>
            Quality<strong>{(r.quality * 100).toFixed(1)}%</strong>
          </div>
        )}
      </div>
      <h4>Selected tasks</h4>
      {r.selected_tasks.length ? (
        r.selected_tasks.map((t) => (
          <div className="line" key={t.id}>
            {t.name}
            <span>
              {t.duration} units · {t.benefit.toFixed(2)} benefit
            </span>
          </div>
        ))
      ) : (
        <p>No tasks selected.</p>
      )}
      <details>
        <summary>Unselected tasks ({r.unselected_tasks.length})</summary>
        {r.unselected_tasks.map((t) => (
          <p key={t.id}>
            {t.name} — {t.duration} units
          </p>
        ))}
      </details>
    </section>
  );
}
function App() {
  const [logged, setLogged] = useState(!!sessionStorage.getItem("study-token")),
    [register, setRegister] = useState(false),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]),
    [pid, setPid] = useState<number | null>(null),
    [tasks, setTasks] = useState<Task[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [page, setPage] = useState("Tasks"),
    [profileName, setProfileName] = useState(""),
    [capacity, setCapacity] = useState(20),
    [form, setForm] = useState(blank),
    [edit, setEdit] = useState<string | null>(null),
    [algorithm, setAlgorithm] = useState<Algorithm>("dp"),
    [used, setUsed] = useState(0),
    [comparison, setComparison] = useState<Comparison | null>(null),
    [bench, setBench] = useState<Benchmark[]>([]);
  const profile = profiles.find((p) => p.id === pid);
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  async function refreshProfiles() {
    const p = await api<Profile[]>("/profiles");
    setProfiles(p);
    setPid((old) => (p.some((x) => x.id === old) ? old : (p[0]?.id ?? null)));
  }
  async function refresh(id: number) {
    const [t, p] = await Promise.all([
      api<Task[]>(`/profiles/${id}/tasks`),
      api<Plan[]>(`/profiles/${id}/plans`),
    ]);
    setTasks(t);
    setPlans(p);
  }
  useEffect(() => {
    if (logged) void act(refreshProfiles);
  }, [logged]);
  useEffect(() => {
    setTasks([]);
    setPlans([]);
    setComparison(null);
    setEdit(null);
    setForm(blank());
    setUsed(0);
    if (logged && pid !== null) void act(() => refresh(pid));
  }, [pid, logged]);
  const base = `/profiles/${pid}`;
  const pending = tasks.filter((t) => !t.completed);
  if (!logged)
    return (
      <main className="auth">
        <h1>StudyPlanner</h1>
        <p>Make the most of your study time.</p>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              if (register)
                await api("/auth/register", "POST", { username, password });
              const t = await api<{ access_token: string }>(
                "/auth/login",
                "POST",
                { username, password },
              );
              sessionStorage.setItem("study-token", t.access_token);
              setLogged(true);
              setPassword("");
            });
          }}
        >
          <h2>{register ? "Create account" : "Sign in"}</h2>
          <label>
            Username
            <input
              required
              minLength={3}
              maxLength={50}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              required
              type="password"
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button disabled={busy}>{register ? "Register" : "Sign in"}</button>
          <button
            type="button"
            className="secondary"
            onClick={() => setRegister(!register)}
          >
            {register ? "Back to sign in" : "Create an account"}
          </button>
        </form>
      </main>
    );
  return (
    <>
      <header>
        <strong>StudyPlanner</strong>
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            void act(async () => {
              try {
                await api("/auth/logout", "POST");
              } finally {
                sessionStorage.removeItem("study-token");
                setLogged(false);
                setProfiles([]);
                setPid(null);
              }
            })
          }
        >
          Sign out
        </button>
      </header>
      <main>
        <h1>Study workspace</h1>
        <p className="muted">
          Manage tasks and optimize your available study time.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {busy && <p role="status">Working…</p>}
        <fieldset disabled={busy}>
          <section className="panel">
            <div className="row">
              <label>
                Study profile
                <select
                  value={pid ?? ""}
                  onChange={(e) => setPid(Number(e.target.value))}
                >
                  <option value="" disabled>
                    Select a profile
                  </option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="secondary"
                onClick={() =>
                  void act(async () => {
                    await api("/seed", "POST");
                    await refreshProfiles();
                  })
                }
              >
                Load sample profiles
              </button>
            </div>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  const p = await api<Profile>("/profiles", "POST", {
                    name: profileName,
                    capacity,
                  });
                  await refreshProfiles();
                  setPid(p.id);
                  setProfileName("");
                });
              }}
            >
              <label>
                New profile
                <input
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                />
              </label>
              <label>
                Time budget (units)
                <input
                  type="number"
                  min="0"
                  required
                  value={capacity}
                  onChange={(e) => setCapacity(+e.target.value)}
                />
              </label>
              <button>Create profile</button>
            </form>
            {profile && (
              <div className="row">
                <label>
                  Current budget (units)
                  <input
                    key={profile.id + "-" + profile.capacity}
                    type="number"
                    min="0"
                    defaultValue={profile.capacity}
                    onBlur={(e) => {
                      const v = +e.target.value;
                      if (
                        e.target.value !== "" &&
                        Number.isInteger(v) &&
                        v >= 0 &&
                        v !== profile.capacity
                      )
                        void act(async () => {
                          await api(base, "PATCH", { capacity: v });
                          await refreshProfiles();
                          setComparison(null);
                        });
                    }}
                  />
                </label>
                <button
                  className="secondary"
                  onClick={() => {
                    if (confirm("Delete this profile and its tasks?"))
                      void act(async () => {
                        await api(base, "DELETE");
                        await refreshProfiles();
                      });
                  }}
                >
                  Delete profile
                </button>
              </div>
            )}
            <small>
              Use consistent time units throughout (for example, one unit = 30
              minutes).
            </small>
          </section>
          <nav>
            {["Tasks", "Study plan", "Comparison", "Benchmarks"].map((p) => (
              <button
                key={p}
                className={page === p ? "active" : "secondary"}
                onClick={() => setPage(p)}
              >
                {p}
              </button>
            ))}
          </nav>
          {page === "Benchmarks" ? (
            <section className="panel">
              <h2>Performance benchmarks</h2>
              <p>Run the backend's default benchmark configurations.</p>
              <button
                onClick={() =>
                  void act(async () =>
                    setBench(
                      (
                        await api<{ rows: Benchmark[] }>(
                          "/benchmark",
                          "POST",
                          {},
                        )
                      ).rows,
                    ),
                  )
                }
              >
                Run benchmarks
              </button>
              {bench.length > 0 && (
                <>
                  <h3>Runtime comparison</h3>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          {[
                            "Tasks",
                            "Capacity",
                            "Algorithm",
                            "Avg ms",
                            "Benefit",
                            "Quality",
                          ].map((x) => (
                            <th key={x}>{x}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {bench.map((b, i) => (
                          <tr key={i}>
                            <td>{b.n}</td>
                            <td>{b.capacity}</td>
                            <td>{names[b.algorithm]}</td>
                            <td>{b.avg_runtime_ms.toFixed(4)}</td>
                            <td>{b.avg_benefit.toFixed(2)}</td>
                            <td>{(b.avg_quality * 100).toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          ) : !profile ? (
            <p>Create or load a profile to begin.</p>
          ) : (
            <>
              <div className="stats">
                <div>
                  Available units<strong>{profile.capacity}</strong>
                </div>
                <div>
                  Pending tasks<strong>{pending.length}</strong>
                </div>
                <div>
                  Pending time
                  <strong>{pending.reduce((s, t) => s + t.duration, 0)}</strong>
                </div>
              </div>
              {page === "Tasks" && (
                <>
                  <section className="panel">
                    <h2>{edit ? "Edit task" : "Add task"}</h2>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void act(async () => {
                          const data = {
                            ...form,
                            deadline: form.deadline || null,
                            course_id: form.course_id || null,
                          };
                          if (edit)
                            await api(
                              `${base}/tasks/${encodeURIComponent(edit)}`,
                              "PATCH",
                              data,
                            );
                          else
                            await api(base + "/tasks", "POST", [
                              { ...data, id: crypto.randomUUID() },
                            ]);
                          setForm(blank());
                          setEdit(null);
                          setComparison(null);
                          await refresh(profile.id);
                        });
                      }}
                    >
                      <div className="fields">
                        <label>
                          Task name
                          <input
                            required
                            value={form.name}
                            onChange={(e) =>
                              setForm({ ...form, name: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Duration (units)
                          <input
                            type="number"
                            min="1"
                            required
                            value={form.duration}
                            onChange={(e) =>
                              setForm({ ...form, duration: +e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Priority (1–5)
                          <input
                            type="number"
                            min="1"
                            max="5"
                            required
                            value={form.priority}
                            onChange={(e) =>
                              setForm({ ...form, priority: +e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Grade weight (%)
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="any"
                            required
                            value={form.grade_weight}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                grade_weight: +e.target.value,
                              })
                            }
                          />
                        </label>
                        <label>
                          Deadline
                          <input
                            type="date"
                            value={form.deadline}
                            onChange={(e) =>
                              setForm({ ...form, deadline: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Course
                          <input
                            value={form.course_id}
                            onChange={(e) =>
                              setForm({ ...form, course_id: e.target.value })
                            }
                          />
                        </label>
                      </div>
                      <button>{edit ? "Save changes" : "Add task"}</button>
                      {edit && (
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => {
                            setEdit(null);
                            setForm(blank());
                          }}
                        >
                          Cancel
                        </button>
                      )}
                    </form>
                  </section>
                  <section className="panel">
                    <h2>Tasks</h2>
                    <div className="scroll">
                      <table>
                        <thead>
                          <tr>
                            {[
                              "Done",
                              "Task",
                              "Units",
                              "Priority",
                              "Weight",
                              "Deadline",
                              "Actions",
                            ].map((x) => (
                              <th key={x}>{x}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {tasks.map((t) => (
                            <tr key={t.id}>
                              <td>
                                <input
                                  aria-label={"Complete " + t.name}
                                  type="checkbox"
                                  checked={t.completed}
                                  onChange={(e) =>
                                    void act(async () => {
                                      await api(
                                        `${base}/tasks/${encodeURIComponent(t.id)}`,
                                        "PATCH",
                                        { completed: e.target.checked },
                                      );
                                      setComparison(null);
                                      await refresh(profile.id);
                                    })
                                  }
                                />
                              </td>
                              <td>
                                {t.name}
                                <small>{t.course_id}</small>
                              </td>
                              <td>{t.duration}</td>
                              <td>{t.priority}</td>
                              <td>{t.grade_weight}%</td>
                              <td>{t.deadline ?? "—"}</td>
                              <td>
                                <button
                                  className="secondary"
                                  onClick={() => {
                                    setEdit(t.id);
                                    setForm({
                                      ...t,
                                      deadline: t.deadline ?? "",
                                      course_id: t.course_id ?? "",
                                    });
                                  }}
                                >
                                  Edit
                                </button>{" "}
                                <button
                                  className="secondary"
                                  onClick={() => {
                                    if (confirm("Delete task?"))
                                      void act(async () => {
                                        await api(
                                          `${base}/tasks/${encodeURIComponent(t.id)}`,
                                          "DELETE",
                                        );
                                        setComparison(null);
                                        await refresh(profile.id);
                                      });
                                  }}
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {!tasks.length && <p>No tasks yet.</p>}
                  </section>
                </>
              )}
              {page === "Study plan" && (
                <section className="panel">
                  <h2>Generate a study plan</h2>
                  <div className="row">
                    <label>
                      Algorithm
                      <select
                        value={algorithm}
                        onChange={(e) =>
                          setAlgorithm(e.target.value as Algorithm)
                        }
                      >
                        {Object.entries(names).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      onClick={() =>
                        void act(async () => {
                          await api(base + "/plans", "POST", { algorithm });
                          await refresh(profile.id);
                        })
                      }
                    >
                      Generate plan
                    </button>
                  </div>
                  <div className="row">
                    <label>
                      Time already spent or lost
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={used}
                        onChange={(e) => setUsed(+e.target.value)}
                      />
                    </label>
                    <button
                      disabled={!Number.isInteger(used) || used < 0}
                      onClick={() =>
                        void act(async () => {
                          await api(base + "/reschedule", "POST", {
                            algorithm,
                            time_used: used,
                          });
                          await refresh(profile.id);
                        })
                      }
                    >
                      Reschedule
                    </button>
                  </div>
                  <p className="muted">
                    Mark completed tasks in the Tasks tab before rescheduling.
                    Saved plans are snapshots, not calendar appointments.
                  </p>
                  {plans.map((p, i) => (
                    <details key={p.id} open={i === 0}>
                      <summary>
                        Plan #{p.id} · {p.created_at}
                      </summary>
                      <Results result={p.result} />
                      <button
                        className="secondary"
                        onClick={() =>
                          void act(async () => {
                            await api("/plans/" + p.id, "DELETE");
                            await refresh(profile.id);
                          })
                        }
                      >
                        Delete saved plan
                      </button>
                    </details>
                  ))}
                </section>
              )}
              {page === "Comparison" && (
                <section className="panel">
                  <h2>Compare algorithms</h2>
                  <label>
                    Time already used
                    <input
                      type="number"
                      min="0"
                      value={used}
                      onChange={(e) => {
                        setUsed(+e.target.value);
                        setComparison(null);
                      }}
                    />
                  </label>
                  <button
                    disabled={!Number.isInteger(used) || used < 0}
                    onClick={() =>
                      void act(async () =>
                        setComparison(
                          await api<Comparison>(base + "/compare", "POST", {
                            time_used: used,
                          }),
                        ),
                      )
                    }
                  >
                    Compare all algorithms
                  </button>
                  {comparison && (
                    <>
                      <p>Best benefit: {comparison.best_benefit.toFixed(2)}</p>
                      {Object.entries(comparison.skipped).map(([k, v]) => (
                        <p key={k}>
                          {names[k]} skipped: {v}
                        </p>
                      ))}
                      {comparison.results.map((r) => (
                        <Results key={r.algorithm} result={r} />
                      ))}
                    </>
                  )}
                </section>
              )}
            </>
          )}
        </fieldset>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
