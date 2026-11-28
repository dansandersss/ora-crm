import { cookies } from "next/headers";
import { connection } from "next/server";
import { requireActiveStaff } from "@/lib/auth/server";
import { Statistics } from "@/components/statistics/Statistics";
export default async function StatisticsPage() {
 await connection();
 const { profile } = await requireActiveStaff();
 const theme = (await cookies()).get("ora-theme")?.value;
 return <Statistics employeeName={[profile.first_name,profile.last_name].filter(Boolean).join(" ")} initialTheme={theme === "light" ? "light" : "dark"} />;
}
