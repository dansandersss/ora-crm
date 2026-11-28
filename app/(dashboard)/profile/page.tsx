import { cookies } from "next/headers";
import { connection } from "next/server";
import { requireActiveStaff } from "@/lib/auth/server";
import { EmployeeProfile } from "@/components/dashboard/EmployeeProfile";

export const metadata = { title: "Profilul meu" };

export default async function EmployeeProfilePage() {
  await connection();
  const { profile, user } = await requireActiveStaff();
  const theme = (await cookies()).get("ora-theme")?.value;
  return <EmployeeProfile profile={profile} email={user.email ?? ""} initialTheme={theme === "light" ? "light" : "dark"}/>;
}
