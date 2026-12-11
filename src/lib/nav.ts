import { BookOpen, Bot, ClipboardCheck, Gauge, LayoutDashboard, Settings, ShieldCheck } from "lucide-react";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/courses", label: "Courses", icon: BookOpen },
  { href: "/exams", label: "Exams", icon: ClipboardCheck },
  { href: "/readiness", label: "Readiness", icon: Gauge },
  { href: "/assistant", label: "Study Assistant", icon: Bot },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export const ADMIN_NAV = { href: "/admin", label: "Admin", icon: ShieldCheck };

export const courseVar = (id: string) => `var(--course-${id}, var(--primary))`;
