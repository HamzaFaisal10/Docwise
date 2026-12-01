import { Sidebar } from "@/components/sidebar";
import { inboxCounts } from "@/lib/inbox";
import { requireWorkspace } from "@/lib/session";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const ws = await requireWorkspace();
  const inbox = await inboxCounts(ws.org.id);
  return (
    <div className="flex min-h-screen flex-col bg-surface md:flex-row">
      <Sidebar user={ws.user} org={ws.org} role={ws.role} inboxCount={inbox.total} />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
