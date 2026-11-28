import { cookies } from "next/headers";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { requireActiveStaff } from "@/lib/auth/server";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const [{ profile }, params] = await Promise.all([requireActiveStaff(), searchParams]);
  const theme = (await cookies()).get("ora-theme")?.value;
  return <Dashboard initialTheme={theme === "light" ? "light" : "dark"} employeeName={[profile.first_name, profile.last_name].filter(Boolean).join(" ")} firstName={profile.first_name} historyView={params.view === "history"} />;
}
