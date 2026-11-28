import { connection } from "next/server";
import { cookies } from "next/headers";
import { SessionsManagement } from "@/components/sessions/SessionsManagement";
import { requireActiveStaff } from "@/lib/auth/server";

export const instant = false;

export default async function SessionsPage() {
  await connection();
  const { profile } = await requireActiveStaff();
  const theme = (await cookies()).get("ora-theme")?.value;
  return <SessionsManagement employeeName={[profile.first_name, profile.last_name].filter(Boolean).join(" ")} initialTheme={theme === "light" ? "light" : "dark"} />;
}
