import { cookies } from "next/headers";
import { ClientsManagement } from "@/components/clients/ClientsManagement";
import { requireActiveStaff } from "@/lib/auth/server";

export default async function ClientsPage() {
  const { profile } = await requireActiveStaff();
  const theme = (await cookies()).get("ora-theme")?.value;
  return <ClientsManagement employeeName={[profile.first_name, profile.last_name].filter(Boolean).join(" ")} initialTheme={theme === "light" ? "light" : "dark"} />;
}
