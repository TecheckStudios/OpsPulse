import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  screens,
  type Alert,
  type Asset,
  type DashboardData,
  type MetricDefinition,
  type ScreenId,
  type Site,
  type TeamMember,
  type User,
  type WorkRequest,
} from "./data";

const pageTitles: Record<ScreenId, { title: string; subtitle: string }> = {
  dashboard: { title: "Operations overview", subtitle: "Live status for your selected facility." },
  equipment_inventory: { title: "Equipment inventory", subtitle: "Monitor equipment and its latest readings." },
  equipment_detail: { title: "Equipment detail", subtitle: "Current readings and maintenance activity." },
  alerts: { title: "Alerts", subtitle: "Live readings outside configured operating limits." },
  maintenance: { title: "Maintenance requests", subtitle: "Track submitted requests through completion." },
  reports: { title: "Reports", subtitle: "Current operational readings from your facility." },
  team_access: { title: "Team access", subtitle: "Workspace members and their roles." },
  settings: { title: "Workspace settings", subtitle: "Configure sites and tracked metrics." },
};

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    credentials: "include",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? `Request failed (${response.status}).`);
  return payload as T;
}

function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase().replace(/\s/g, "-");
  return <span className={`status-badge status-${key}`}>{status}</span>;
}

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-heading"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  );
}

function Metric({ label, value, note, tone }: { label: string; value: string; note: string; tone?: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className={`metric-icon ${tone ?? ""}`}>◈</span></div><strong>{value}</strong><small>{note}</small></article>;
}

function timeAgo(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr${hours === 1 ? "" : "s"} ago`;
}

function AuthScreen({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const [mode, setMode] = useState<"signIn" | "register">("signIn");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    try {
      const path = mode === "signIn" ? "/api/auth/login" : "/api/auth/register";
      const result = await api<{ user: User }>(path, { method: "POST", body: JSON.stringify(body) });
      onAuthenticated(result.user);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to authenticate.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand auth-brand"><span className="brand-mark">O</span><div><strong>OpsPulse</strong><small>OPERATIONS</small></div></div>
        <h1>{mode === "signIn" ? "Welcome back" : "Create your workspace"}</h1>
        <p className="page-subtitle">{mode === "signIn" ? "Sign in to your manufacturing operations workspace." : "Start tracking equipment and maintenance at your facility."}</p>
        <form className="settings-form" onSubmit={submit}>
          {mode === "register" && <>
            <label>Your name<input name="name" autoComplete="name" required /></label>
            <label>Company name<input name="companyName" required /></label>
            <label>First site name<input name="siteName" required /></label>
          </>}
          <label>Email<input name="email" type="email" autoComplete="email" required defaultValue={mode === "signIn" ? "demo@opspulse.local" : undefined} /></label>
          <label>Password<input name="password" type="password" autoComplete={mode === "signIn" ? "current-password" : "new-password"} required minLength={mode === "register" ? 12 : undefined} defaultValue={mode === "signIn" ? "DemoPass!234" : undefined} /></label>
          {error && <div className="error-message" role="alert">{error}</div>}
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Please wait..." : mode === "signIn" ? "Sign in" : "Create workspace"}</button>
        </form>
        <button className="text-button auth-toggle" onClick={() => { setError(""); setMode(mode === "signIn" ? "register" : "signIn"); }}>
          {mode === "signIn" ? "New to OpsPulse? Create a workspace" : "Already have a workspace? Sign in"}
        </button>
        <small className="auth-note">Demo workspace: demo@opspulse.local / DemoPass!234</small>
      </section>
    </main>
  );
}

function WorkRequestList({ requests, onCreate, onAdvance }: {
  requests: WorkRequest[];
  onCreate: () => void;
  onAdvance: (request: WorkRequest) => void;
}) {
  return (
    <Panel title="Maintenance requests" action={<button className="text-button" onClick={onCreate}>＋ New request</button>}>
      <div className="work-order-list">
        {requests.slice(0, 5).map((item) => (
          <div className="work-order-row" key={item.id}>
            <div className="work-order-mark">↗</div>
            <div className="work-order-info"><strong>{item.title}</strong><span>{item.asset} · {item.assignedTo ?? "Unassigned"}</span></div>
            <StatusBadge status={item.status} />
            {item.status !== "Completed" && <button className="text-button compact-action" onClick={() => onAdvance(item)}>{item.status === "Submitted" ? "Assign" : item.status === "Assigned" ? "Start" : "Complete"}</button>}
          </div>
        ))}
        {requests.length === 0 && <div className="empty-state">No maintenance requests for this site.</div>}
      </div>
      <button className="button button-primary full-button" onClick={onCreate}>＋ Submit maintenance request</button>
    </Panel>
  );
}

function Dashboard({ data, alerts, requests, onCreate, onAdvance }: {
  data: DashboardData;
  alerts: Alert[];
  requests: WorkRequest[];
  onCreate: () => void;
  onAdvance: (request: WorkRequest) => void;
}) {
  const health = data.activeEquipment ? Math.round((data.operational / data.activeEquipment) * 100) : 0;
  return <>
    <div className="metric-grid">
      <Metric label="Active equipment" value={String(data.activeEquipment)} note={`${data.operational} operating normally`} />
      <Metric label="Operational health" value={`${health}%`} note={`${data.needsAttention + data.critical} need attention`} tone="green" />
      <Metric label="Open maintenance" value={String(data.openRequests)} note="Shared live request queue" tone="amber" />
      <Metric label="Active alerts" value={String(data.activeAlerts)} note={`${data.critical} critical equipment`} tone="red" />
    </div>
    <div className="content-grid dashboard-grid">
      <Panel title="Latest readings">
        <div className="reading-list">
          {data.recentReadings.map((reading) => <div className="reading-row" key={reading.id}><div><strong>{reading.asset}</strong><span>{reading.metric} · {timeAgo(reading.recordedAt)}</span></div><strong>{reading.value} {reading.unit}</strong></div>)}
          {data.recentReadings.length === 0 && <div className="empty-state">No readings recorded yet.</div>}
        </div>
      </Panel>
      <Panel title="Needs attention">
        <div className="attention-list">
          {alerts.slice(0, 4).map((alert) => <div className="attention-row" key={alert.id}><span className={`severity-dot ${alert.severity.toLowerCase()}`} /><div><strong>{alert.metric} · {alert.asset}</strong><span>{alert.message} · {timeAgo(alert.recordedAt)}</span></div></div>)}
          {alerts.length === 0 && <div className="empty-state">All current readings are within configured limits.</div>}
        </div>
      </Panel>
      <div className="wide-panel"><WorkRequestList requests={requests} onCreate={onCreate} onAdvance={onAdvance} /></div>
      <Panel title="Equipment status"><div className="status-summary">
        <div><span className="summary-dot operational" />Operational <strong>{data.operational}</strong></div>
        <div><span className="summary-dot attention" />Needs attention <strong>{data.needsAttention}</strong></div>
        <div><span className="summary-dot critical" />Critical <strong>{data.critical}</strong></div>
      </div></Panel>
    </div>
  </>;
}

function Inventory({ equipment, onSelect, onAdd }: { equipment: Asset[]; onSelect: (asset: Asset) => void; onAdd: () => void }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const filtered = equipment.filter((asset) => `${asset.name} ${asset.category} ${asset.location}`.toLowerCase().includes(query.toLowerCase()))
    .filter((asset) => statusFilter === "All statuses" || asset.status === statusFilter);
  return <>
    <div className="toolbar-row">
      <label className="search-field"><span>⌕</span><input aria-label="Search equipment" placeholder="Search equipment..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label className="filter-select"><span className="sr-only">Filter by status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All statuses</option><option>Operational</option><option>Attention</option><option>Critical</option></select></label>
      <button className="button button-primary" onClick={onAdd}>＋ Add equipment</button>
    </div>
    <Panel title="All equipment"><div className="table-scroll"><table>
      <thead><tr><th>Equipment</th><th>Location</th><th>Status</th><th>Latest readings</th><th /></tr></thead>
      <tbody>{filtered.map((asset) => <tr key={asset.id} tabIndex={0} onClick={() => onSelect(asset)} onKeyDown={(event) => { if (event.key === "Enter") onSelect(asset); }}>
        <td><div className="asset-cell"><span className="asset-icon">▦</span><div><strong>{asset.name}</strong><small>{asset.category}</small></div></div></td>
        <td>{asset.location}</td><td><StatusBadge status={asset.status} /></td>
        <td>{asset.metrics.map((metric) => <span className="inline-reading" key={metric.id}>{metric.latest ? `${metric.latest.value} ${metric.unit}` : "—"} {metric.name}</span>)}</td><td className="row-arrow">›</td>
      </tr>)}
      {filtered.length === 0 && <tr><td colSpan={5} className="empty-state">No equipment matches this search.</td></tr>}</tbody>
    </table></div></Panel>
  </>;
}

function EquipmentDetail({ asset, onCreate, onRecord }: {
  asset: Asset;
  onCreate: () => void;
  onRecord: (metric: MetricDefinition, value: number) => Promise<void>;
}) {
  const [readingError, setReadingError] = useState("");
  const temperature = asset.metrics.find((metric) => metric.name.toLowerCase() === "temperature");
  return <>
    <div className="detail-hero"><div className="asset-icon large">▦</div><div className="detail-copy"><span className="eyebrow">{asset.category.toUpperCase()}</span><h2>{asset.name}</h2><p>{asset.location}</p></div><StatusBadge status={asset.status} /><button className="button button-primary" onClick={onCreate}>Create request</button></div>
    {readingError && <div className="error-message" role="alert">{readingError}</div>}
    <div className="metric-grid detail-metrics">
      {asset.metrics.map((metric) => <Metric key={metric.id} label={metric.name} value={metric.latest ? `${metric.latest.value} ${metric.unit}` : "No reading"} note={metric.latest ? `Updated ${timeAgo(metric.latest.recordedAt)}` : `Limits: ${metric.lowThreshold ?? "—"} to ${metric.highThreshold ?? "—"} ${metric.unit}`} tone={metric.latest && ((metric.highThreshold !== null && metric.latest.value > metric.highThreshold) || (metric.lowThreshold !== null && metric.latest.value < metric.lowThreshold)) ? "red" : "green"} />)}
      {asset.metrics.length === 0 && <div className="empty-state">No metrics are configured for this equipment.</div>}
    </div>
    <Panel title="Record a reading"><div className="record-grid">
      {asset.metrics.map((metric) => <form className="record-form" key={metric.id} onSubmit={async (event) => {
        event.preventDefault();
        const formElement = event.currentTarget;
        const form = new FormData(formElement);
        const value = Number(form.get("value"));
        try {
          setReadingError("");
          await onRecord(metric, value);
          formElement.reset();
        } catch (error) {
          setReadingError(error instanceof Error ? error.message : "Unable to save reading.");
        }
      }}>
        <label>{metric.name} ({metric.unit})<input name="value" type="number" step="any" required /></label><button className="button button-secondary" type="submit">Save reading</button>
      </form>)}
    </div></Panel>
    <Panel title="Current equipment summary"><div className="detail-summary"><span>{temperature ? `Latest temperature: ${temperature.latest?.value ?? "—"} ${temperature.unit}` : "No temperature metric configured"}</span><span>Live sensor updates appear automatically when the connected demo feed or a user submits a reading.</span></div></Panel>
  </>;
}

function Alerts({ alerts }: { alerts: Alert[] }) {
  const [filter, setFilter] = useState("All alerts");
  const visible = alerts.filter((alert) => filter === "All alerts" || alert.severity === filter);
  return <>
    <div className="filter-tabs" role="tablist" aria-label="Alert severity filter">{["All alerts", "Critical", "High"].map((item) => <button className={filter === item ? "selected" : ""} onClick={() => setFilter(item)} key={item}>{item}</button>)}</div>
    <Panel title={`${visible.length} active alerts`}><div className="alert-list">
      {visible.map((alert) => <article className="alert-card" key={alert.id}><div className={`alert-symbol ${alert.severity.toLowerCase()}`}>!</div><div className="alert-copy"><div><strong>{alert.metric} · {alert.asset}</strong><StatusBadge status={alert.severity} /></div><p>{alert.message} Current value: {alert.value} {alert.unit}; limit: {alert.threshold} {alert.unit}.</p><small>{timeAgo(alert.recordedAt)}</small></div></article>)}
      {visible.length === 0 && <div className="empty-state">No active alerts in this filter.</div>}
    </div></Panel>
  </>;
}

function Maintenance({ requests, team, onAdvance }: {
  requests: WorkRequest[];
  team: TeamMember[];
  onAdvance: (request: WorkRequest) => void;
}) {
  const [view, setView] = useState<"Open" | "Completed">("Open");
  const records = requests.filter((request) => view === "Completed" ? request.status === "Completed" : request.status !== "Completed");
  return <>
    <div className="filter-tabs" role="tablist" aria-label="Maintenance requests">{(["Open", "Completed"] as const).map((item) => <button className={view === item ? "selected" : ""} onClick={() => setView(item)} key={item}>{item}</button>)}</div>
    <Panel title={`${view} requests`}><div className="schedule-list">
      {records.map((item) => <div className="schedule-row request-row" key={item.id}><div className="schedule-copy"><strong>{item.title}</strong><span>{item.asset} · Requested by {item.requestedBy}</span><small>{item.description}</small></div><StatusBadge status={item.status} /><span className="schedule-assignee">{item.assignedTo ?? "Unassigned"}</span>
        {item.status !== "Completed" && <button className="button button-secondary" onClick={() => onAdvance(item)}>{item.status === "Submitted" ? `Assign to ${team[0]?.name ?? "team"}` : item.status === "Assigned" ? "Start work" : "Complete"}</button>}
      </div>)}
      {records.length === 0 && <div className="empty-state">No {view.toLowerCase()} maintenance requests.</div>}
    </div></Panel>
  </>;
}

function Reports({ dashboard }: { dashboard: DashboardData }) {
  return <>
    <div className="metric-grid"><Metric label="Equipment tracked" value={String(dashboard.activeEquipment)} note="Current site inventory" /><Metric label="Operational" value={String(dashboard.operational)} note="Within configured limits" tone="green" /><Metric label="Needs attention" value={String(dashboard.needsAttention + dashboard.critical)} note="Based on latest readings" tone="amber" /><Metric label="Open requests" value={String(dashboard.openRequests)} note="Shared maintenance queue" /></div>
    <Panel title="Recent sensor readings"><div className="table-scroll"><table><thead><tr><th>Equipment</th><th>Metric</th><th>Reading</th><th>Updated</th></tr></thead><tbody>
      {dashboard.recentReadings.map((reading) => <tr key={reading.id}><td>{reading.asset}</td><td>{reading.metric}</td><td>{reading.value} {reading.unit}</td><td>{timeAgo(reading.recordedAt)}</td></tr>)}
      {dashboard.recentReadings.length === 0 && <tr><td colSpan={4} className="empty-state">No readings recorded yet.</td></tr>}
    </tbody></table></div></Panel>
  </>;
}

function TeamAccess({ team, sites, isAdmin, onCreateMember }: {
  team: TeamMember[];
  sites: Site[];
  isAdmin: boolean;
  onCreateMember: (member: { name: string; email: string; password: string; role: string; siteId: string }) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = Object.fromEntries(new FormData(formElement).entries());
    try {
      setError("");
      await onCreateMember({
        name: String(form.name), email: String(form.email), password: String(form.password),
        role: String(form.role), siteId: String(form.siteId),
      });
      setCreated(`Login created for ${String(form.name)}. Share their credentials securely.`);
      formElement.reset();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to create team member.");
    }
  }
  return <div className="settings-stack">
    <Panel title="Team members"><div className="table-scroll"><table><thead><tr><th>Member</th><th>Role</th><th>Access</th></tr></thead><tbody>
      {team.map((member) => <tr key={member.id}><td><div className="person-row"><span className="avatar">{member.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}</span><div><strong>{member.name}</strong><small>{member.email}</small></div></div></td><td>{member.role}</td><td><StatusBadge status="Operational" /></td></tr>)}
      {team.length === 0 && <tr><td colSpan={3} className="empty-state">No team members found.</td></tr>}
    </tbody></table></div></Panel>
    {isAdmin && <Panel title="Create team login"><form className="settings-form" onSubmit={submit}>
      <div className="inline-form">
        <label>Name<input name="name" required /></label><label>Email<input name="email" type="email" required /></label>
      </div>
      <div className="inline-form">
        <label>Temporary password<input name="password" type="password" minLength={12} required /></label>
        <label>Role<select name="role" defaultValue="Technician"><option>Technician</option><option>Maintenance manager</option><option>Viewer</option><option>Admin</option></select></label>
        <label>Site<select name="siteId" defaultValue={sites[0]?.id}>{sites.map((site) => <option value={site.id} key={site.id}>{site.name}</option>)}</select></label>
      </div>
      <small className="auth-note">This creates a password-based account; credentials are not emailed.</small>
      {error && <div className="error-message" role="alert">{error}</div>}
      {created && <div className="notice" role="status">{created}</div>}
      <button className="button button-primary">Create login</button>
    </form></Panel>}
  </div>;
}

function Settings({ sites, metrics, currentSite, companyName, onAddSite, onAddMetric }: {
  sites: Site[];
  metrics: MetricDefinition[];
  currentSite: Site;
  companyName: string;
  onAddSite: (name: string) => Promise<void>;
  onAddMetric: (form: { name: string; unit: string; lowThreshold: number | null; highThreshold: number | null }) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>, action: (form: FormData) => Promise<void>, label: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    setSaved("");
    try {
      await action(new FormData(formElement));
      formElement.reset();
      setSaved(label);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to save settings.");
    }
  }
  return <div className="settings-layout">
    <nav className="settings-nav" aria-label="Settings sections"><a className="active">Workspace</a><a>Sites</a><a>Tracked metrics</a></nav>
    <div className="settings-stack">
      <Panel title="Workspace"><div className="settings-form workspace-info"><label>Company<input readOnly value={companyName} /></label><label>Selected site<input readOnly value={currentSite.name} /></label></div></Panel>
      <Panel title="Sites"><div className="settings-form"><ul className="plain-list">{sites.map((site) => <li key={site.id}>{site.name}{site.id === currentSite.id && <StatusBadge status="Active" />}</li>)}</ul>
        <form className="inline-form" onSubmit={(event) => submit(event, (form) => onAddSite(String(form.get("name"))), "Site added.")}><label>New site<input name="name" required placeholder="e.g. East Plant" /></label><button className="button button-primary">Add site</button></form>
      </div></Panel>
      <Panel title="Tracked metrics"><div className="settings-form">
        <div className="metric-definition-list">{metrics.map((metric) => <div key={metric.id}><strong>{metric.name}</strong><span>{metric.unit} · limits {metric.lowThreshold ?? "—"} to {metric.highThreshold ?? "—"}</span></div>)}</div>
        <form className="inline-form metric-form" onSubmit={(event) => submit(event, (form) => onAddMetric({
          name: String(form.get("name")), unit: String(form.get("unit")),
          lowThreshold: form.get("lowThreshold") === "" ? null : Number(form.get("lowThreshold")),
          highThreshold: form.get("highThreshold") === "" ? null : Number(form.get("highThreshold")),
        }), "Metric added.")}>
          <label>Metric name<input name="name" required /></label><label>Unit<input name="unit" required /></label><label>Low limit<input name="lowThreshold" type="number" step="any" /></label><label>High limit<input name="highThreshold" type="number" step="any" /></label><button className="button button-primary">Add metric</button>
        </form>
      </div></Panel>
      {(error || saved) && <div className={error ? "error-message" : "notice"} role={error ? "alert" : "status"}>{error || saved}</div>}
    </div>
  </div>;
}

function CreateRequest({ assets, onSubmit, onCancel }: { assets: Asset[]; onSubmit: (data: Record<string, string>) => Promise<void>; onCancel: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = Object.fromEntries(new FormData(event.currentTarget).entries());
      await onSubmit(Object.fromEntries(Object.entries(form).map(([key, value]) => [key, String(value)])));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to submit request.");
    } finally {
      setBusy(false);
    }
  }
  return <Panel title="Submit maintenance request" action={<button className="text-button" onClick={onCancel}>Cancel</button>}>
    <form className="settings-form" onSubmit={submit}>
      <label>Equipment<select name="assetId" required defaultValue=""><option value="" disabled>Select equipment</option>{assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></label>
      <label>Request title<input name="title" required maxLength={120} /></label>
      <label>Description<textarea name="description" rows={3} required maxLength={2000} /></label>
      <label>Priority<select name="priority" defaultValue="Normal"><option>Low</option><option>Normal</option><option>High</option><option>Urgent</option></select></label>
      {error && <div className="error-message" role="alert">{error}</div>}
      <div className="form-actions"><button className="button button-primary" disabled={busy || assets.length === 0}>{busy ? "Submitting..." : "Submit request"}</button><button type="button" className="button button-secondary" onClick={onCancel}>Cancel</button></div>
    </form>
  </Panel>;
}

function CreateAsset({ sites, metrics, onSubmit, onCancel }: {
  sites: Site[];
  metrics: MetricDefinition[];
  onSubmit: (data: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const metricIds = metrics.filter((metric) => form.getAll("metricIds").includes(metric.id)).map((metric) => metric.id);
    try {
      setError("");
      await onSubmit({ name: form.get("name"), category: form.get("category"), location: form.get("location"), siteId: form.get("siteId"), metricIds });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to add equipment.");
    }
  }
  return <Panel title="Add equipment" action={<button className="text-button" onClick={onCancel}>Cancel</button>}>
    <form className="settings-form" onSubmit={submit}><label>Equipment name<input name="name" required /></label><label>Equipment type<input name="category" required /></label><label>Location<input name="location" required /></label><label>Site<select name="siteId" defaultValue={sites[0]?.id}>{sites.map((site) => <option value={site.id} key={site.id}>{site.name}</option>)}</select></label>
      <fieldset className="metric-checkboxes"><legend>Tracked metrics</legend>{metrics.map((metric) => <label key={metric.id}><input type="checkbox" name="metricIds" value={metric.id} defaultChecked />{metric.name} ({metric.unit})</label>)}</fieldset>
      {error && <div className="error-message" role="alert">{error}</div>}<div className="form-actions"><button className="button button-primary">Add equipment</button><button type="button" className="button button-secondary" onClick={onCancel}>Cancel</button></div>
    </form>
  </Panel>;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [current, setCurrent] = useState<ScreenId>("dashboard");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState("");
  const [equipment, setEquipment] = useState<Asset[]>([]);
  const [requests, setRequests] = useState<WorkRequest[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [metrics, setMetrics] = useState<MetricDefinition[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [formMode, setFormMode] = useState<"request" | "asset" | null>(null);

  const loadData = useCallback(async (selectedSiteId: string) => {
    if (!selectedSiteId) return;
    setError("");
    try {
      const query = `?siteId=${encodeURIComponent(selectedSiteId)}`;
      const [assetRows, requestRows, alertRows, dashboardData, teamRows, metricRows] = await Promise.all([
        api<Asset[]>(`/api/assets${query}`),
        api<WorkRequest[]>(`/api/work-requests${query}`),
        api<Alert[]>(`/api/alerts${query}`),
        api<DashboardData>(`/api/dashboard${query}`),
        api<TeamMember[]>("/api/team"),
        api<MetricDefinition[]>("/api/metrics"),
      ]);
      setEquipment(assetRows);
      setRequests(requestRows);
      setAlerts(alertRows);
      setDashboard(dashboardData);
      setTeam(teamRows);
      setMetrics(metricRows);
      setSelectedAssetId((currentId) => assetRows.some((asset) => asset.id === currentId) ? currentId : assetRows[0]?.id ?? "");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to load workspace data.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    api<{ user: User }>("/api/auth/me").then(({ user: currentUser }) => {
      if (active) setUser(currentUser);
    }).catch(() => {
      if (active) setUser(null);
    }).finally(() => {
      if (active) setAuthChecked(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api<Site[]>("/api/sites").then((siteRows) => {
      if (!active) return;
      setSites(siteRows);
      const initialSiteId = siteRows.some((site) => site.id === user.siteId) ? user.siteId : siteRows[0]?.id ?? "";
      setSiteId((currentSiteId) => siteRows.some((site) => site.id === currentSiteId) ? currentSiteId : initialSiteId);
    }).catch((failure) => {
      if (active) setError(failure instanceof Error ? failure.message : "Unable to load sites.");
    });
    return () => { active = false; };
  }, [user]);

  useEffect(() => { if (siteId) void loadData(siteId); }, [siteId, loadData]);

  useEffect(() => {
    if (!siteId) return;
    const events = new EventSource(`/api/events?siteId=${encodeURIComponent(siteId)}`, { withCredentials: true });
    let timer: number | undefined;
    events.onmessage = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { void loadData(siteId); }, 200);
    };
    events.onerror = () => setError("Live updates disconnected. The app will reconnect automatically.");
    return () => {
      window.clearTimeout(timer);
      events.close();
    };
  }, [siteId, loadData]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const currentSite = sites.find((site) => site.id === siteId) ?? sites[0] ?? { id: "", name: "Loading site..." };
  const selectedAsset = equipment.find((asset) => asset.id === selectedAssetId) ?? equipment[0];
  const page = current === "equipment_detail" && selectedAsset
    ? { ...pageTitles[current], subtitle: `${selectedAsset.name} · ${selectedAsset.location}` }
    : pageTitles[current];
  const todayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date()).toUpperCase();
  const matchingScreens = useMemo(() => screens.filter((screen) => screen.label.toLowerCase().includes(search.toLowerCase())), [search]);

  async function createRequest(body: Record<string, string>) {
    await api("/api/work-requests", { method: "POST", body: JSON.stringify({ ...body, siteId }) });
    setFormMode(null);
    setNotice("Maintenance request submitted to your company workspace.");
    await loadData(siteId);
  }

  async function advanceRequest(request: WorkRequest) {
    const status = request.status === "Submitted" ? "Assigned" : request.status === "Assigned" ? "In progress" : "Completed";
    const assignment = status === "Assigned" ? { assignedToId: team[0]?.id } : {};
    try {
      await api(`/api/work-requests/${request.id}`, { method: "PATCH", body: JSON.stringify({ status, ...assignment }) });
      setNotice(`Request moved to ${status.toLowerCase()}.`);
      await loadData(siteId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to update maintenance request.");
    }
  }

  if (!authChecked) return <main className="auth-page"><div className="loading-card">Connecting to OpsPulse...</div></main>;
  if (!user) return <AuthScreen onAuthenticated={(authenticatedUser) => { setUser(authenticatedUser); setNotice(`Signed in to ${authenticatedUser.companyName}.`); }} />;
  if (!dashboard) return <main className="auth-page"><div className="loading-card">{error || "Loading live workspace data..."}</div></main>;

  const content = formMode === "request"
    ? <CreateRequest assets={equipment} onSubmit={createRequest} onCancel={() => setFormMode(null)} />
    : formMode === "asset"
      ? <CreateAsset sites={sites} metrics={metrics} onSubmit={async (body) => {
        await api("/api/assets", { method: "POST", body: JSON.stringify(body) });
        setFormMode(null);
        setNotice("Equipment added to the selected company site.");
        await loadData(siteId);
      }} onCancel={() => setFormMode(null)} />
      : (() => {
        switch (current) {
          case "dashboard": return <Dashboard data={dashboard} alerts={alerts} requests={requests} onCreate={() => setFormMode("request")} onAdvance={(request) => void advanceRequest(request)} />;
          case "equipment_inventory": return <Inventory equipment={equipment} onSelect={(asset) => { setSelectedAssetId(asset.id); setCurrent("equipment_detail"); }} onAdd={() => setFormMode("asset")} />;
          case "equipment_detail": return selectedAsset ? <EquipmentDetail asset={selectedAsset} onCreate={() => setFormMode("request")} onRecord={async (metric, value) => {
            await api("/api/readings", { method: "POST", body: JSON.stringify({ assetId: selectedAsset.id, metricId: metric.id, value }) });
            setNotice(`${metric.name} reading saved.`);
            await loadData(siteId);
          }} /> : <div className="empty-state">Add equipment to view live details.</div>;
          case "alerts": return <Alerts alerts={alerts} />;
          case "maintenance": return <Maintenance requests={requests} team={team} onAdvance={(request) => void advanceRequest(request)} />;
          case "reports": return <Reports dashboard={dashboard} />;
          case "team_access": return <TeamAccess team={team} sites={sites} isAdmin={user.role === "Admin"} onCreateMember={async (member) => {
            await api("/api/team", { method: "POST", body: JSON.stringify(member) });
            await loadData(siteId);
          }} />;
          case "settings": return <Settings sites={sites} metrics={metrics} currentSite={currentSite} companyName={user.companyName}
            onAddSite={async (name) => {
              await api("/api/sites", { method: "POST", body: JSON.stringify({ name }) });
              const rows = await api<Site[]>("/api/sites");
              setSites(rows);
            }}
            onAddMetric={async (metric) => {
              await api("/api/metrics", { method: "POST", body: JSON.stringify(metric) });
              await loadData(siteId);
            }} />;
        }
      })();

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">O</span><div><strong>OpsPulse</strong><small>OPERATIONS</small></div></div>
      <label className="workspace-switch"><span className="workspace-avatar">{currentSite.name.slice(0, 1).toUpperCase()}</span><span><strong>{user.companyName}</strong><small><select aria-label="Select site" value={siteId} onChange={(event) => setSiteId(event.target.value)}>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></small></span><span className="chevron">⌄</span></label>
      <div className="nav-label">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">
        {matchingScreens.map((screen) => <button key={screen.id} className={current === screen.id ? "nav-item active" : "nav-item"} onClick={() => { setCurrent(screen.id); setFormMode(null); }}>
          <span className="nav-icon">{screen.icon}</span>{screen.label}{screen.id === "alerts" && alerts.length > 0 && <span className="nav-count">{alerts.length}</span>}
        </button>)}
        {matchingScreens.length === 0 && <span className="nav-empty">No matching screens</span>}
      </nav>
      <div className="sidebar-bottom"><div className="help-card"><span>◎</span><div><strong>Live workspace</strong><small>Updates stream automatically</small></div><span>›</span></div><button className="profile-button" onClick={async () => {
        try { await api("/api/auth/logout", { method: "POST" }); setUser(null); setDashboard(null); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to sign out."); }
      }}><span className="avatar">{user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}</span><span><strong>{user.name}</strong><small>{user.role} · Sign out</small></span><span className="chevron">↪</span></button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="breadcrumbs"><span>{user.companyName}</span><span>/</span><strong>{page.title}</strong></div>
        <div className="topbar-actions"><label className="global-search"><span>⌕</span><input aria-label="Search screens" placeholder="Search screens..." value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setCurrent("alerts")}>♧{alerts.length > 0 && <i />}</button><span className="avatar">{user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}</span></div>
      </header>
      <div className="page-content">
        <div className="page-heading"><div><p className="eyebrow">{todayLabel} · {currentSite.name.toUpperCase()}</p><h1>{page.title}</h1><p className="page-subtitle">{page.subtitle}</p></div><button className="button button-secondary" onClick={() => void loadData(siteId)}>↻ <span>Refresh</span></button></div>
        {error && <div className="error-message" role="alert"><span>{error}</span><button className="text-button" onClick={() => setError("")}>Dismiss</button></div>}
        {notice && <div className="notice" role="status"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
        {content}
        <footer className="page-footer"><span>OpsPulse · {user.companyName}</span><span>Live data · 30-second demo feed <i className="online-dot" /></span></footer>
      </div>
    </main>
  </div>;
}
