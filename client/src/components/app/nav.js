import {
  Bell,
  BadgeCheck,
  BookOpen,
  Landmark,
  Percent,
  Sparkles,
  ClipboardList,
  CreditCard,
  Factory,
  FileSearch,
  FileText,
  Gauge,
  Inbox,
  LayoutDashboard,
  Mail,
  PackageSearch,
  ScrollText,
  Settings,
  ShieldAlert,
  Building2,
  Users,
  UserCheck,
  ScanSearch,
} from "lucide-react";

export const NAV = {
  BRAND: [
    { items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true }] },
    {
      label: "Production",
      items: [
        { href: "/projects", label: "Projects", icon: ClipboardList },
        { href: "/orders", label: "Orders", icon: PackageSearch },
        { href: "/payments", label: "Payments", icon: CreditCard },
        { href: "/disputes", label: "Disputes", icon: ShieldAlert },
      ],
    },
    {
      label: "Account",
      items: [
        { href: "/notifications", label: "Notifications", icon: Bell },
        { href: "/profile", label: "Company profile", icon: Building2 },
        { href: "/settings", label: "Settings", icon: Settings },
      ],
    },
  ],
  MANUFACTURER: [
    { items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true }] },
    {
      label: "Sales",
      items: [
        { href: "/opportunities", label: "Opportunities", icon: FileSearch },
        { href: "/quotations", label: "Quotations", icon: FileText },
      ],
    },
    {
      label: "Production",
      items: [
        { href: "/orders", label: "Orders", icon: PackageSearch },
        { href: "/payments", label: "Payments", icon: CreditCard },
        { href: "/commission", label: "Commission", icon: Percent },
        { href: "/disputes", label: "Disputes", icon: ShieldAlert },
      ],
    },
    {
      label: "Account",
      items: [
        { href: "/notifications", label: "Notifications", icon: Bell },
        { href: "/factory", label: "Factory profile", icon: Factory },
        { href: "/settings", label: "Settings", icon: Settings },
      ],
    },
  ],
  ADMIN: [
    { items: [{ href: "/admin", label: "Overview", icon: Gauge, exact: true }] },
    {
      label: "Operations",
      items: [
        { href: "/admin/accounts", label: "Account approvals", icon: UserCheck },
        { href: "/admin/factories", label: "Factory documents", icon: BadgeCheck },
        { href: "/admin/projects", label: "Projects", icon: ClipboardList },
        { href: "/admin/orders", label: "Orders", icon: PackageSearch },
        { href: "/admin/qc", label: "Quality issues", icon: ScanSearch },
        { href: "/admin/disputes", label: "Disputes", icon: ShieldAlert },
      ],
    },
    {
      label: "Finance",
      items: [
        { href: "/admin/finance", label: "Finance overview", icon: Landmark },
        { href: "/admin/commissions", label: "Commissions", icon: Percent },
        { href: "/admin/payments", label: "Payments and refunds", icon: CreditCard },
        { href: "/admin/ledger", label: "Ledger", icon: BookOpen },
        { href: "/admin/commission-rules", label: "Commission tiers", icon: Percent },
        { href: "/admin/featured", label: "Featured listings", icon: Sparkles },
      ],
    },
    {
      label: "Platform",
      items: [
        { href: "/admin/users", label: "Users", icon: Users },
        { href: "/admin/enquiries", label: "Contact enquiries", icon: Mail },
        { href: "/admin/audit", label: "Audit log", icon: ScrollText },
        { href: "/notifications", label: "Notifications", icon: Inbox },
        { href: "/settings", label: "Settings", icon: Settings },
      ],
    },
  ],
};

export function homeFor(role) {
  return role === "ADMIN" ? "/admin" : "/dashboard";
}
