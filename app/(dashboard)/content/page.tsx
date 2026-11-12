import { connection } from "next/server";
import { ContentFeed } from "@/components/content/ContentFeed";
import { requireActiveStaff } from "@/lib/auth/server";

export default async function ContentPage() {
  await connection();
  await requireActiveStaff();
  return <ContentFeed />;
}
