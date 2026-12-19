import { useMemo, useState } from "react";
import {
  alerts,
  assets,
  screens,
  team,
  weeklyActivity,
  workOrders,
  type Asset,
  type ScreenId,
  type Status,
  type WorkOrder,
} from "./data";

const pageTitles: Record<ScreenId, { title: string; subtitle: string }> = {
  dashboard: { title: "Operations overview", subtitle: "A clear view of today's operations." },
  equipment_inventory: { title: "Equipment inventory", subtitle: "Monitor and manage every connected asset." },
  equipment_detail: { title: "Equipment detail", subtitle: "Conveyor 04 · Production line A" },
  alerts: { title: "Alerts", subtitle: "Review issues that need your attention." },
  maintenance: { title: "Maintenance", subtitle: "Keep planned work on track." },
  reports: { title: "Reports", subtitle: "Performance trends across your facility." },
  team_access: { title: "Team access", subtitle: "Manage people and their access." },
  settings: { title: "Settings", subtitle: "Configure your workspace preferences." },
};

function StatusBadge({ status }: { status: Status | "High" | "Medium" }) {
  const key = status.toLowerCase().replace(/\s/g, "-");
  return <span className={`status-badge status-${key}`}>{status}</span>;
}

function Panel({ title, action, children }: { title: string; action?: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>{title}</h2>
        {action && <button className="text-button">{action}</button>}
      </div>
      {children}
    </section>
  );
}

function Metric({ label, value, note, tone }: { label: string; value: string; note: string; tone?: string }) {
  return (
    <article className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className={`metric-icon ${tone ?? ""}`}>◈</span>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

function WorkOrderList({ orders, onCreate }: { orders: WorkOrder[]; onCreate: () => void }) {
  return (
    <Panel title="Recent work orders" action="View all">
      <div className="work-order-list">
        {orders.map((item) => (
          <div className="work-order-row" key={`${item.title}-${item.asset}`}>
            <div className="work-order-mark">↗</div>
            <div className="work-order-info">
              <strong>{item.title}</strong>
              <span>{item.asset} · {item.assignee}</span>
            </div>
            <StatusBadge status={item.status} />
          </div>
        ))}
      </div>
      <button
        className="button button-primary full-button"
        onClick={onCreate}
      >
        <span aria-hidden="true">＋</span> New work order
      </button>
    </Panel>
  );
}

function Dashboard({ orders, onCreate }: { orders: WorkOrder[]; onCreate: () => void }) {
  return (
    <>
      <div className="metric-grid">
        <Metric label="Active equipment" value="128" note="↑ 4 added this month" />
        <Metric label="Operational health" value="96.4%" note="↑ 2.1% from last month" tone="green" />
        <Metric label="Open work orders" value="18" note="6 due today" tone="amber" />
        <Metric label="Active alerts" value="3" note="1 critical issue" tone="red" />
      </div>
      <div className="content-grid dashboard-grid">
        <Panel title="Equipment health" action="Last 7 days">
          <div className="chart-legend"><span><i className="legend-dot teal" /> Uptime</span><span className="chart-total">96.4% <small>average</small></span></div>
          <div className="bar-chart" aria-label="Equipment health for the last seven days">
            {weeklyActivity.map((item) => (
              <div className="bar-column" key={item.day}>
                <div className="bar-track"><div className="bar" style={{ height: `${item.value}%` }} /></div>
                <span>{item.day}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Needs attention" action="See all alerts">
          <div className="attention-list">
            {alerts.slice(0, 2).map((alert) => (
              <div className="attention-row" key={alert.title}>
                <span className={`severity-dot ${alert.severity.toLowerCase()}`} />
                <div><strong>{alert.title}</strong><span>{alert.asset} · {alert.time}</span></div>
              </div>
            ))}
          </div>
        </Panel>
        <div className="wide-panel"><WorkOrderList orders={orders} onCreate={onCreate} /></div>
        <Panel title="Equipment status" action="View inventory">
          <div className="status-summary">
            <div><span className="summary-dot operational" />Operational <strong>112</strong></div>
            <div><span className="summary-dot attention" />Needs attention <strong>13</strong></div>
            <div><span className="summary-dot critical" />Critical <strong>3</strong></div>
          </div>
        </Panel>
      </div>
    </>
  );
}

function Inventory({ equipment, onSelect, onAdd }: { equipment: Asset[]; onSelect: (asset: Asset) => void; onAdd: () => void }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const filtered = equipment.filter((asset) =>
    `${asset.name} ${asset.id} ${asset.location}`.toLowerCase().includes(query.toLowerCase()),
  ).filter((asset) => statusFilter === "All statuses" || asset.status === statusFilter);

  return (
    <>
      <div className="toolbar-row">
        <label className="search-field"><span>⌕</span><input aria-label="Search equipment" placeholder="Search equipment..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="filter-select"><span className="sr-only">Filter by status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All statuses</option><option>Operational</option><option>Attention</option><option>Critical</option></select></label>
        <button className="button button-primary" onClick={onAdd}>＋ Add equipment</button>
      </div>
      <Panel title="All equipment">
        <div className="table-scroll">
          <table>
            <thead><tr><th>Equipment</th><th>Location</th><th>Status</th><th>Uptime</th><th>Next service</th><th /></tr></thead>
            <tbody>
              {filtered.map((asset) => (
                <tr key={asset.id} tabIndex={0} onClick={() => onSelect(asset)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(asset); } }}>
                  <td><div className="asset-cell"><span className="asset-icon">▦</span><div><strong>{asset.name}</strong><small>{asset.id} · {asset.category}</small></div></div></td>
                  <td>{asset.location}</td><td><StatusBadge status={asset.status} /></td><td>{asset.uptime}</td><td>{asset.nextService}</td><td className="row-arrow">›</td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="empty-state">No equipment matches “{query}”.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

function EquipmentDetail({ asset, onCreate }: { asset: Asset; onCreate: () => void }) {
  return (
    <>
      <div className="detail-hero">
        <div className="asset-icon large">▦</div>
        <div className="detail-copy"><span className="eyebrow">{asset.id} · {asset.category.toUpperCase()}</span><h2>{asset.name}</h2><p>{asset.location} · Installed March 2022</p></div>
        <StatusBadge status={asset.status} />
        <button className="button button-primary" onClick={onCreate}>Create work order</button>
      </div>
      <div className="metric-grid detail-metrics">
        <Metric label="Current temperature" value={asset.temperature} note={asset.status === "Attention" ? "Above 65°C threshold" : "Within operating range"} tone={asset.status === "Critical" ? "red" : "amber"} />
        <Metric label="Uptime this month" value={asset.uptime} note="Updated just now" />
        <Metric label="Last maintenance" value="May 18" note="Routine inspection" />
        <Metric label="Next service" value={asset.nextService} note="Maintenance schedule" tone={asset.nextService === "Overdue" ? "red" : undefined} />
      </div>
      <div className="content-grid">
        <Panel title="Recent activity" action="View history">
          <div className="timeline">
            <div><i className="timeline-dot red" /><strong>Temperature warning</strong><span>Today, 9:42 AM · Sensor 2</span></div>
            <div><i className="timeline-dot teal" /><strong>Routine inspection completed</strong><span>May 18, 2025 · Jordan Lee</span></div>
            <div><i className="timeline-dot teal" /><strong>Lubrication performed</strong><span>May 04, 2025 · Sam Rivera</span></div>
          </div>
        </Panel>
        <Panel title="Assigned team">
          <div className="person-row"><span className="avatar">JL</span><div><strong>Jordan Lee</strong><span>Maintenance lead</span></div><button className="icon-button" aria-label="More team options">•••</button></div>
        </Panel>
      </div>
    </>
  );
}

function Alerts() {
  const [filter, setFilter] = useState("All alerts");
  const [dismissed, setDismissed] = useState<string[]>([]);
  const visible = alerts.filter((alert) => !dismissed.includes(alert.title) && (filter === "All alerts" || alert.severity === filter));
  return (
    <>
      <div className="filter-tabs" role="tablist" aria-label="Alert severity filter">
        {["All alerts", "Critical", "High", "Medium"].map((item) => <button className={filter === item ? "selected" : ""} onClick={() => setFilter(item)} key={item}>{item}</button>)}
      </div>
      <Panel title={`${visible.length} active alerts`}>
        <div className="alert-list">
          {visible.map((alert) => (
            <article className="alert-card" key={alert.title}>
              <div className={`alert-symbol ${alert.severity.toLowerCase()}`}>!</div>
              <div className="alert-copy"><div><strong>{alert.title}</strong><StatusBadge status={alert.severity} /></div><p>{alert.message}</p><small>{alert.asset} · {alert.time}</small></div>
              <button className="text-button" onClick={() => setDismissed((current) => [...current, alert.title])}>Dismiss</button>
            </article>
          ))}
          {visible.length === 0 && <div className="empty-state">No alerts in this filter.</div>}
        </div>
      </Panel>
    </>
  );
}

function Maintenance({ orders }: { orders: WorkOrder[] }) {
  const [view, setView] = useState<"Upcoming" | "Completed">("Upcoming");
  const records = view === "Upcoming" ? orders : [
    { title: "Monthly lubrication", asset: "Robotic Arm 03", assignee: "Jordan Lee", status: "Operational" as Status, due: "Jun 12, 2025" },
    { title: "Safety calibration", asset: "Chiller Unit 01", assignee: "Sam Rivera", status: "Operational" as Status, due: "Jun 10, 2025" },
  ];
  return (
    <>
      <div className="filter-tabs" role="tablist" aria-label="Maintenance schedule">
        {(["Upcoming", "Completed"] as const).map((item) => <button className={view === item ? "selected" : ""} onClick={() => setView(item)} key={item}>{item}</button>)}
      </div>
      <Panel title={`${view} maintenance`} action="＋ Schedule maintenance">
        <div className="schedule-list">
          {records.map((item) => <div className="schedule-row" key={item.title}><div className="date-tile"><strong>{item.due.split(" ")[0]}</strong><small>{item.due.split(" ")[1]?.replace(",", "") ?? "TODAY"}</small></div><div className="schedule-copy"><strong>{item.title}</strong><span>{item.asset} · Assigned to {item.assignee}</span></div><StatusBadge status={item.status} /><button className="icon-button" aria-label={`More options for ${item.title}`}>•••</button></div>)}
        </div>
      </Panel>
    </>
  );
}

function Reports() {
  return (
    <>
      <div className="toolbar-row"><button className="button button-secondary">This month <span>⌄</span></button><button className="button button-secondary">Export report</button></div>
      <div className="metric-grid"><Metric label="Overall uptime" value="96.4%" note="↑ 2.1% from last month" tone="green" /><Metric label="Work orders closed" value="142" note="↑ 12% from last month" /><Metric label="Mean time to repair" value="2.4h" note="↓ 18 min from last month" /><Metric label="Maintenance cost" value="$18.2k" note="Within monthly budget" /></div>
      <div className="content-grid">
        <Panel title="Uptime by week" action="Last 30 days">
          <div className="bar-chart report-chart">{weeklyActivity.map((item) => <div className="bar-column" key={item.day}><div className="bar-track"><div className="bar" style={{ height: `${item.value}%` }} /></div><span>{item.day}</span></div>)}</div>
        </Panel>
        <Panel title="Most serviced equipment">
          <div className="rank-list">{assets.slice(0, 4).map((asset, index) => <div key={asset.id}><span className="rank-number">0{index + 1}</span><strong>{asset.name}</strong><span>{[12, 9, 7, 5][index]} work orders</span></div>)}</div>
        </Panel>
      </div>
    </>
  );
}

function TeamAccess() {
  return (
    <Panel title="Team members" action="＋ Invite member">
      <div className="table-scroll">
        <table>
          <thead><tr><th>Member</th><th>Role</th><th>Access</th><th /></tr></thead>
          <tbody>{team.map((member, index) => <tr key={member.email}><td><div className="person-row"><span className="avatar">{member.initials}</span><div><strong>{member.name}</strong><small>{member.email}</small></div></div></td><td>{member.role}</td><td><StatusBadge status={index === 0 ? "Operational" : "Scheduled"} /></td><td><button className="icon-button" aria-label={`More access options for ${member.name}`}>•••</button></td></tr>)}</tbody>
        </table>
      </div>
    </Panel>
  );
}

function Settings() {
  const [saved, setSaved] = useState(false);
  return (
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections"><a className="active">Workspace</a><a>Notifications</a><a>Appearance</a><a>Security</a></nav>
      <Panel title="Workspace settings">
        <form className="settings-form" onSubmit={(event) => { event.preventDefault(); setSaved(true); }}>
          <label>Workspace name<input defaultValue="OpsPulse Manufacturing" /></label>
          <label>Facility location<input defaultValue="Seattle, Washington" /></label>
          <label>Time zone<select defaultValue="Pacific"><option value="Pacific">Pacific Time (UTC−08:00)</option><option value="Eastern">Eastern Time (UTC−05:00)</option></select></label>
          <label className="toggle-row"><span><strong>Daily operations summary</strong><small>Receive a daily summary of equipment health.</small></span><input type="checkbox" defaultChecked /></label>
          <button className="button button-primary" type="submit">Save changes</button>
          {saved && <span className="save-message" role="status">Workspace settings saved.</span>}
        </form>
      </Panel>
    </div>
  );
}

function ScreenContent({
  id,
  orders,
  equipment,
  selectedAsset,
  onCreate,
  onSelect,
  onAddAsset,
}: {
  id: ScreenId;
  orders: WorkOrder[];
  equipment: Asset[];
  selectedAsset: Asset;
  onCreate: () => void;
  onSelect: (asset: Asset) => void;
  onAddAsset: () => void;
}) {
  switch (id) {
    case "dashboard": return <Dashboard orders={orders} onCreate={onCreate} />;
    case "equipment_inventory": return <Inventory equipment={equipment} onSelect={onSelect} onAdd={onAddAsset} />;
    case "equipment_detail": return <EquipmentDetail asset={selectedAsset} onCreate={onCreate} />;
    case "alerts": return <Alerts />;
    case "maintenance": return <Maintenance orders={orders} />;
    case "reports": return <Reports />;
    case "team_access": return <TeamAccess />;
    case "settings": return <Settings />;
  }
}

export default function App() {
  const [current, setCurrent] = useState<ScreenId>("dashboard");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [extraAssets, setExtraAssets] = useState<Asset[]>([]);
  const [extraOrders, setExtraOrders] = useState<WorkOrder[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<Asset>(assets[0]);
  const equipment = [...extraAssets, ...assets];
  const orders = [...extraOrders, ...workOrders];
  const page = current === "equipment_detail"
    ? { ...pageTitles[current], subtitle: `${selectedAsset.name} · ${selectedAsset.location}` }
    : pageTitles[current];
  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date()).toUpperCase();
  const matchingScreens = useMemo(
    () => screens.filter((screen) => screen.label.toLowerCase().includes(search.toLowerCase())),
    [search],
  );

  const addWorkOrder = () => {
    setExtraOrders((existing) => [
      { title: "Routine inspection", asset: "Chiller Unit 01", assignee: "Unassigned", status: "Scheduled", due: "Tomorrow, 9:00 AM" },
      ...existing,
    ]);
    setNotice("A new work order was added to the sample schedule.");
  };

  const addAsset = () => {
    const newAsset: Asset = {
      id: `EQ-${String(equipment.length + 1).padStart(2, "0")}`,
      name: "New equipment",
      category: "Equipment",
      location: "Unassigned",
      status: "Operational",
      uptime: "100%",
      nextService: "Not scheduled",
      temperature: "—",
    };
    setExtraAssets((existing) => [newAsset, ...existing]);
    setNotice("New equipment was added to the local inventory.");
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">O</span><div><strong>OpsPulse</strong><small>OPERATIONS</small></div></div>
        <div className="workspace-switch"><span className="workspace-avatar">T</span><span><strong>Techeck Studios</strong><small>Manufacturing</small></span><span className="chevron">⌄</span></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {matchingScreens.map((screen) => (
            <button key={screen.id} className={current === screen.id ? "nav-item active" : "nav-item"} onClick={() => setCurrent(screen.id)}>
              <span className="nav-icon">{screen.icon}</span>{screen.label}
              {screen.id === "alerts" && <span className="nav-count">3</span>}
            </button>
          ))}
          {matchingScreens.length === 0 && <span className="nav-empty">No matching screens</span>}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><span>◎</span><div><strong>Need a hand?</strong><small>Visit the help center</small></div><span>›</span></div><button className="profile-button">        <span className="avatar">OA</span><span><strong>Operations lead</strong><small>Administrator</small></span><span className="chevron">⌄</span></button></div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span>/</span><strong>{page.title}</strong></div>
          <div className="topbar-actions"><label className="global-search"><span>⌕</span><input aria-label="Search screens" placeholder="Search screens..." value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label><button className="icon-button notification-button" aria-label="Notifications" onClick={() => { setCurrent("alerts"); setNotice("Showing recent alerts."); }}>♧<i /></button><span className="avatar">OA</span></div>
        </header>
        <div className="page-content">
          <div className="page-heading"><div><p className="eyebrow">{todayLabel}</p><h1>{page.title}</h1><p className="page-subtitle">{page.subtitle}</p></div><button className="button button-secondary" onClick={() => setNotice("Your dashboard is up to date.")}>↻ <span>Refresh</span></button></div>
          {notice && <div className="notice" role="status"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
          <ScreenContent
            id={current}
            orders={orders}
            equipment={equipment}
            selectedAsset={selectedAsset}
            onCreate={addWorkOrder}
            onSelect={(asset) => { setSelectedAsset(asset); setCurrent("equipment_detail"); }}
            onAddAsset={addAsset}
          />
          <footer className="page-footer"><span>OpsPulse · Local demo data</span><span>All systems operational <i className="online-dot" /></span></footer>
        </div>
      </main>
    </div>
  );
}
