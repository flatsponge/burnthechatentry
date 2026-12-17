/** Offline fixtures only. Data is reset on reload and never submitted to a service. */
const repos = [
  { name: "raycaster", stars: 860, forks: 41, updated: "2026-12-10" },
  { name: "clay-ray", stars: 614, forks: 98, updated: "2026-12-16" },
  { name: "letterpress", stars: 425, forks: 74, updated: "2026-12-13" },
  { name: "type-caliper", stars: 291, forks: 19, updated: "2026-12-11" },
];
const baseline = [
  { id: "T-41", title: "Test new pulley", priority: "low" },
  { id: "T-77", title: "Order glass", priority: "high" },
  { id: "T-89", title: "Print instructions", priority: "medium" }
];
type Ticket = typeof baseline[number];
const text = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 100) : "";
const priority = (value: unknown) => ["low", "medium", "high"].includes(String(value)) ? String(value) : "medium";
const delay = () => new Promise(resolve => setTimeout(resolve, 77));

export function makeRecipeHost(trace = (_name: string) => {}) {
  let records = baseline.map(ticket => ({ ...ticket }));
  let id = 100;
  const history: string[] = [];
  const reset = () => { records = baseline.map(ticket => ({ ...ticket })); id = 100; history.length = 0; };
  const emit = (key: string) => { history.push(key); if (history.length > 200) history.shift(); trace(key); };
  const query = {
    get_repos: async () => { await delay(); emit("get_repos()"); return { rows: repos.map(row => ({ ...row })) }; },
    get_usage_metrics: async ({ days }: Record<string, unknown>) => {
      const n = Number(days) === 30 ? 3 : Number(days) === 14 ? 2 : 1;
      await delay();
      const data = [
        { day: "Mon", events: 42, users: 25 }, { day: "Tue", events: 56, users: 35 },
        { day: "Wed", events: 53, users: 42 }, { day: "Thu", events: 72, users: 39 },
        { day: "Fri", events: 86, users: 58 }, { day: "Sat", events: 75, users: 45 },
        { day: "Sun", events: 94, users: 71 },
      ].map((d, i) => ({ day: d.day, events: d.events * n + i * (n - 1), users: d.users * n }));
      emit("get_usage_metrics(" + n * (n === 3 ? 10 : 7) + " days)");
      return { totalEvents: data.reduce((a, b) => a + b.events, 0), totalUsers: data.reduce((a, b) => a + b.users, 0), data };
    },
    get_top_endpoints: async ({ days }: Record<string, unknown>) => {
      const n = Number(days) === 30 ? 3 : Number(days) === 14 ? 2 : 1;
      await delay();
      emit("get_top_endpoints(" + n * (n === 3 ? 10 : 7) + " days)");
      return { endpoints: [
        { path: "/catalog", requests: 265 * n, avgLatency: 41 },
        { path: "/inventory", requests: 134 * n, avgLatency: 56 },
        { path: "/checkout", requests: 97 * n, avgLatency: 105 },
      ] };
    },
    list_tickets: async () => { await delay(); emit("list_tickets()"); return { rows: records.map(r => ({ ...r })) }; },
  };
  const mutation = {
    create_ticket: async (args: Record<string, unknown>) => {
      const title = text(args.title);
      if (!title) throw new Error("Missing title");
      if (records.length >= 30) throw new Error("Local board full");
      const ticket = { id: "T-" + id++, title, priority: priority(args.priority) };
      records = [...records, ticket]; emit("create_ticket(" + ticket.id + ")");
      return ticket;
    },
    update_ticket: async (args: Record<string, unknown>) => {
      const title = text(args.title);
      const old = records.find(r => r.id === args.id);
      if (!title || !old) throw new Error("Missing title or ticket");
      const next: Ticket = { ...old, title, priority: priority(args.priority) };
      records = records.map(r => r.id === next.id ? next : r); emit("update_ticket(" + next.id + ")");
      return next;
    }
  };
  return {
    tools: { ...query, ...mutation },
    authorizeTool: (kind: "query" | "mutation", name: string) => Object.hasOwn(kind === "query" ? query : mutation, name),
    history,
    reset,
    snapshot: () => records.map(r => ({ ...r }))
  };
}
