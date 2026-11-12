import { ClientsManagement } from "@/components/clients/ClientsManagement";
import { requireActiveStaff } from "@/lib/auth/server";

export default async function ClientsPage() {
  await requireActiveStaff();
  return <ClientsManagement />;
}
