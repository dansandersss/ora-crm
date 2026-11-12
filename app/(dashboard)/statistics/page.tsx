import { connection } from "next/server";
import { requireActiveStaff } from "@/lib/auth/server";
import { Statistics } from "@/components/statistics/Statistics";
export default async function StatisticsPage() {
 await connection();
 await requireActiveStaff();
 return <Statistics />;
}
