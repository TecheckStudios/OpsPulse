export type ScreenId =
  | "dashboard"
  | "equipment_inventory"
  | "equipment_detail"
  | "alerts"
  | "maintenance"
  | "reports"
  | "team_access"
  | "settings";

export type AssetStatus = "Operational" | "Attention" | "Critical";
export type RequestStatus = "Submitted" | "Assigned" | "In progress" | "Completed";

export interface MetricReading {
  id: string;
  name: string;
  unit: string;
  lowThreshold: number | null;
  highThreshold: number | null;
  latest: { value: number; recordedAt: string } | null;
}

export interface Asset {
  id: string;
  name: string;
  category: string;
  location: string;
  status: AssetStatus;
  metrics: MetricReading[];
}

export interface WorkRequest {
  id: string;
  assetId: string;
  asset: string;
  title: string;
  description: string;
  priority: "Low" | "Normal" | "High" | "Urgent";
  status: RequestStatus;
  requestedById: string;
  requestedBy: string;
  assignedToId: string | null;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Alert {
  id: string;
  assetId: string;
  asset: string;
  metric: string;
  value: number;
  unit: string;
  threshold: number;
  severity: "Critical" | "High";
  recordedAt: string;
  message: string;
}

export interface User {
  id: string;
  companyId: string;
  companyName: string;
  siteId: string;
  name: string;
  email: string;
  role: string;
}

export interface Site {
  id: string;
  name: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface MetricDefinition {
  id: string;
  name: string;
  unit: string;
  lowThreshold: number | null;
  highThreshold: number | null;
}

export interface DashboardData {
  site: Site;
  activeEquipment: number;
  operational: number;
  needsAttention: number;
  critical: number;
  openRequests: number;
  activeAlerts: number;
  recentReadings: {
    id: string;
    asset: string;
    metric: string;
    unit: string;
    value: number;
    recordedAt: string;
  }[];
}

export const screens: { id: ScreenId; label: string; icon: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: "⌂" },
  { id: "equipment_inventory", label: "Equipment inventory", icon: "▦" },
  { id: "equipment_detail", label: "Equipment detail", icon: "◉" },
  { id: "alerts", label: "Alerts", icon: "◌" },
  { id: "maintenance", label: "Maintenance", icon: "⚙" },
  { id: "reports", label: "Reports", icon: "▤" },
  { id: "team_access", label: "Team access", icon: "♧" },
  { id: "settings", label: "Settings", icon: "☷" },
];
