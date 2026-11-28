import { connection } from "next/server";
import { cookies } from "next/headers";
import { ContentFeed } from "@/components/content/ContentFeed";
import { requireActiveStaff } from "@/lib/auth/server";

export default async function ContentPage() {
  await connection();
  const { profile } = await requireActiveStaff();
  const theme = (await cookies()).get("ora-theme")?.value;
  return <ContentFeed employeeName={[profile.first_name, profile.last_name].filter(Boolean).join(" ")} initialTheme={theme === "light" ? "light" : "dark"} />;
}
