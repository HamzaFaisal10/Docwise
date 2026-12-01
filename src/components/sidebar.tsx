"use client";

import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Database,
  History,
  Home,
  Inbox,
  LogOut,
  MessageSquare,
  MessagesSquare,
  Settings,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/(auth)/actions";
import { cx } from "./ui";
import { LogoMark } from "./logo";

type Item = { href: string; label: string; icon: LucideIcon; badge?: number; adminOnly?: boolean };

export function Sidebar({
  user,
  org,
  role,
  inboxCount,
}: {
  user: { name: string };
  org: { name: string };
  role: "owner" | "admin" | "staff";
  inboxCount: number;
}) {
  const pathname = usePathname();
  const isAdmin = role !== "staff";

  const main: Item[] = [
    { href: "/home", label: "Home", icon: Home },
    { href: "/ask", label: "Ask", icon: MessageSquare },
    { href: "/history", label: "History", icon: History },
    { href: "/kb", label: "Knowledge base", icon: BookOpen },
    { href: "/inbox", label: "Inbox", icon: Inbox, badge: inboxCount },
    { href: "/records", label: "Ask your records", icon: Database },
    { href: "/evals", label: "Evaluations", icon: ClipboardCheck, adminOnly: true },
    { href: "/analytics", label: "Analytics", icon: BarChart3, adminOnly: true },
    { href: "/audit", label: "Audit log", icon: ClipboardList, adminOnly: true },
  ];
  const admin: Item[] = [
    { href: "/widget-builder", label: "Patient widget", icon: MessagesSquare },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  const initials = org.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const userInitials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const roleLabel = { owner: "Owner", admin: "Admin", staff: "Staff" }[role];

  function NavLink({ item }: { item: Item }) {
    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
    const Icon = item.icon;
    return (
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cx(
          "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm",
          active ? "bg-white font-semibold text-ink" : "text-[#D9E2EC] hover:bg-ink-2 hover:text-white",
        )}
      >
        <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
        <span className="flex-1">{item.label}</span>
        {item.badge ? (
          <span className="rounded-full bg-rose px-2 py-px text-[11px] font-semibold text-white">{item.badge}</span>
        ) : null}
      </Link>
    );
  }

  return (
    <nav
      aria-label="Main"
      className="flex w-full flex-col gap-[18px] bg-ink px-3.5 py-5 text-white md:sticky md:top-0 md:h-screen md:w-[248px] md:overflow-y-auto"
    >
      <Link href="/home" className="flex items-center gap-2.5 px-2">
        <LogoMark tone="rose" size={30} />
        <span className="font-heading text-lg font-extrabold">Docwise</span>
      </Link>
      <div className="flex items-center gap-2.5 rounded-[10px] border border-ink-3 bg-ink-2 p-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-rose-soft text-xs font-bold text-rose-deep">
          {initials}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] font-semibold">{org.name}</span>
          <span className="text-[11px] text-[#BCCCDC]">Signed in as {roleLabel}</span>
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        {main
          .filter((i) => !i.adminOnly || isAdmin)
          .map((item) => (
            <NavLink key={item.href} item={item} />
          ))}
      </div>
      {isAdmin ? (
        <>
          <div className="px-2.5 font-mono text-[11px] tracking-wider text-[#9FB3C8]">ADMIN</div>
          <div className="-mt-2.5 flex flex-col gap-0.5">
            {admin.map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </div>
        </>
      ) : null}
      <div className="mt-auto flex items-center gap-2.5 border-t border-ink-3 px-1 pt-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate text-xs font-semibold">
          {userInitials}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] font-semibold">{user.name}</span>
          <span className="text-[11px] text-[#BCCCDC]">{roleLabel}</span>
        </span>
        <form action={signOut}>
          <button
            type="submit"
            aria-label="Log out"
            className="rounded-md p-1.5 text-[#BCCCDC] hover:bg-ink-2 hover:text-white"
          >
            <LogOut size={16} aria-hidden="true" />
          </button>
        </form>
      </div>
    </nav>
  );
}
