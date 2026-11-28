"use server";

import { getStaffSession } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { validateEmployeeDetails } from "@/lib/employees/profile";

export async function saveEmployeeProfile(input: { firstName: string; lastName: string; phone: string; updatedAt: string }) {
  const session = await getStaffSession();
  if (!session?.emailVerified || session.profile?.status !== "active") return { error: "Sesiunea a expirat. Autentifică-te din nou." };
  if (!input || [input.firstName, input.lastName, input.phone, input.updatedAt].some(value => typeof value !== "string")) return { error: "Datele profilului nu sunt valide." };
  const error = validateEmployeeDetails(input);
  if (error) return { error };
  const supabase = await createClient();
  const { data, error: updateError } = await supabase.from("staff_profiles")
    .update({ first_name: input.firstName.trim(), last_name: input.lastName.trim(), phone: input.phone.trim() || null })
    .eq("id", session.user.id).eq("updated_at", input.updatedAt)
    .select("first_name,last_name,phone,updated_at").maybeSingle();
  if (updateError) return { error: "Profilul nu a putut fi salvat. Încearcă din nou." };
  if (!data) return { error: "Profilul s-a modificat între timp. Reîncarcă pagina înainte de a salva." };
  return { data };
}
