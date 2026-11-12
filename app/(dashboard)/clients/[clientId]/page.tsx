import { ClientProfile } from "@/components/clients/ClientProfile";
import { requireActiveStaff } from "@/lib/auth/server";

export default async function ClientProfilePage({ params }: { params: Promise<{ clientId: string }> }) {
  await requireActiveStaff();
  const { clientId } = await params;
  return <ClientProfile clientId={clientId} />;
}
