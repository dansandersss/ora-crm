import { cookies } from "next/headers";
import { connection } from "next/server";
import { MoreWorkspace } from "@/components/more/MoreWorkspace";
import { requireActiveStaff } from "@/lib/auth/server";
import { version } from "@/package.json";

export default async function MorePage() {
  await connection();
  const { profile, user } = await requireActiveStaff();
  const theme = (await cookies()).get("ora-theme")?.value;
  return <MoreWorkspace employeeName={[profile.first_name,profile.last_name].filter(Boolean).join(" ")} email={user.email ?? ""} role={profile.role} appVersion={version} initialTheme={theme === "light" ? "light" : "dark"}/>;
}
