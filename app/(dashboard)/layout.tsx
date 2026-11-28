import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { EmployeeIdentityProvider } from "@/components/employees/EmployeeIdentity";
import { NotificationProvider } from "@/components/notifications/NotificationCenter";
import { WorkspaceTheme } from "@/components/layout/WorkspaceTheme";
import { Sidebar } from "@/components/layout/Sidebar";
import { requireActiveStaff } from "@/lib/auth/server";

export const instant = false;

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await connection();
  const { profile } = await requireActiveStaff();
  const theme = (await cookies()).get("ora-theme")?.value;

  return (
    <NotificationProvider staffId={profile.id}><EmployeeIdentityProvider name={[profile.first_name,profile.last_name].filter(Boolean).join(" ")} avatarVersion={profile.avatar_path ? profile.updated_at : null}><WorkspaceTheme initialTheme={theme === "light" ? "light" : "dark"}>
      <Sidebar firstName={profile.first_name} role={profile.role} initialTheme={theme === "light" ? "light" : "dark"} />
      <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="min-h-dvh px-4 py-6 sm:px-6 lg:py-8 xl:px-4">
          {children}
        </div>
      </main>
    </WorkspaceTheme></EmployeeIdentityProvider></NotificationProvider>
  );
}
