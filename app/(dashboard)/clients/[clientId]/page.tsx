import { cookies } from "next/headers";
import { ClientProfile } from "@/components/clients/ClientProfile";
import { requireActiveStaff } from "@/lib/auth/server";

export default async function ClientProfilePage({ params }: { params: Promise<{ clientId: string }> }) {
  const { profile } = await requireActiveStaff();
  const { clientId } = await params;
  const theme = (await cookies()).get("ora-theme")?.value;
  return <ClientProfile key={clientId} clientId={clientId} employeeName={[profile.first_name, profile.last_name].filter(Boolean).join(" ")} initialTheme={theme === "light" ? "light" : "dark"} />;
}
