export type Algorithm = "dp" | "greedy" | "brute";
export type Profile = { id: number; name: string; capacity: number };
export type Task = {
  id: string;
  name: string;
  duration: number;
  priority: number;
  grade_weight: number;
  deadline: string | null;
  course_id: string | null;
  completed: boolean;
};
export type Result = {
  algorithm: string;
  total_time: number;
  total_benefit: number;
  runtime_ms: number;
  quality: number | null;
  selected_tasks: {
    id: string;
    name: string;
    duration: number;
    benefit: number;
  }[];
  unselected_tasks: {
    id: string;
    name: string;
    duration: number;
    benefit: number;
  }[];
};
export type Plan = { id: number; created_at: string; result: Result };
export type Comparison = {
  results: Result[];
  skipped: Record<string, string>;
  best_benefit: number;
};
export type Benchmark = {
  n: number;
  capacity: number;
  algorithm: string;
  avg_runtime_ms: number;
  avg_benefit: number;
  avg_quality: number;
  repeats: number;
};
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const token = sessionStorage.getItem("study-token");
  const response = await fetch("http://localhost:8000" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : JSON.stringify(data.detail ?? `HTTP ${response.status}`),
    );
  }
  return response.status === 204 ? (undefined as T) : await response.json();
}
export const names: Record<string, string> = {
  dp: "Dynamic programming",
  greedy: "Greedy",
  brute: "Brute force",
};
