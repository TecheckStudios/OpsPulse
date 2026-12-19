export type ScreenId =
  | "dashboard"
  | "equipment_inventory"
  | "equipment_detail"
  | "alerts"
  | "maintenance"
  | "reports"
  | "team_access"
  | "settings";

export type Status = "Operational" | "Attention" | "Critical" | "Scheduled" | "Overdue";

export interface Asset {
  id: string;
  name: string;
  category: string;
  location: string;
  status: Status;
  uptime: string;
  nextService: string;
  temperature: string;
}

export interface WorkOrder {
  title: string;
  asset: string;
  assignee: string;
  status: Status;
  due: string;
}

export interface Alert {
  title: string;
  asset: string;
  message: string;
  severity: "Critical" | "High" | "Medium";
  time: string;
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

export const assets: Asset[] = [
  { id: "CV-04", name: "Conveyor 04", category: "Conveyor", location: "Production line A", status: "Attention", uptime: "94.8%", nextService: "Today", temperature: "72°C" },
  { id: "PS-A1", name: "Pump Station A", category: "Pump", location: "Utilities · North", status: "Operational", uptime: "99.2%", nextService: "Jun 24", temperature: "48°C" },
  { id: "PL-02", name: "Press Line 02", category: "Press", location: "Production line B", status: "Critical", uptime: "82.1%", nextService: "Overdue", temperature: "89°C" },
  { id: "CH-01", name: "Chiller Unit 01", category: "HVAC", location: "Roof · Building 1", status: "Operational", uptime: "98.7%", nextService: "Jun 28", temperature: "41°C" },
  { id: "RB-03", name: "Robotic Arm 03", category: "Robotics", location: "Assembly · East", status: "Operational", uptime: "97.5%", nextService: "Jul 02", temperature: "56°C" },
];

export const workOrders: WorkOrder[] = [
  { title: "Inspect bearing", asset: "Conveyor 04", assignee: "Jordan Lee", status: "Overdue", due: "Today, 10:30 AM" },
  { title: "Replace filter", asset: "Pump Station A", assignee: "Sam Rivera", status: "Scheduled", due: "Today, 1:00 PM" },
  { title: "Safety check", asset: "Press Line 02", assignee: "Taylor Kim", status: "Critical", due: "Today, 3:30 PM" },
];

export const alerts: Alert[] = [
  { title: "Bearing temperature high", asset: "Conveyor 04", message: "Temperature reached 72°C, above the 65°C operating threshold.", severity: "Critical", time: "8 min ago" },
  { title: "Hydraulic pressure drop", asset: "Press Line 02", message: "Pressure has fallen 18% below its 24-hour average.", severity: "High", time: "32 min ago" },
  { title: "Filter replacement due", asset: "Pump Station A", message: "Scheduled maintenance is due within the next 24 hours.", severity: "Medium", time: "1 hour ago" },
];

export const weeklyActivity = [
  { day: "Mon", value: 44 },
  { day: "Tue", value: 68 },
  { day: "Wed", value: 52 },
  { day: "Thu", value: 82 },
  { day: "Fri", value: 63 },
  { day: "Sat", value: 38 },
  { day: "Sun", value: 55 },
];

export const team = [
  { name: "Jordan Lee", role: "Maintenance lead", email: "jordan.lee@opspulse.io", initials: "JL" },
  { name: "Sam Rivera", role: "Technician", email: "sam.rivera@opspulse.io", initials: "SR" },
  { name: "Taylor Kim", role: "Safety manager", email: "taylor.kim@opspulse.io", initials: "TK" },
];
