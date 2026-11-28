import sharp from "sharp";
import { getStaffSession } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import { avatarFormats, MAX_AVATAR_BYTES, STAFF_AVATAR_BUCKET } from "@/lib/employees/profile";

const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const problem = (error: string, status: number) => Response.json({ error }, { status, headers: noStore });
const sameOrigin = (request: Request) => request.headers.get("origin") === new URL(request.url).origin;

async function activeSession() {
  const session = await getStaffSession();
  return session?.emailVerified && session.profile?.status === "active" ? session : null;
}

// Bound multipart input even when Content-Length is absent or untrusted.
async function readPhotoForm(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) throw new Error("format");
  if (!request.body) throw new Error("format");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    length += next.value.byteLength;
    if (length > MAX_AVATAR_BYTES + 64 * 1024) { await reader.cancel(); throw new Error("size"); }
    chunks.push(next.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new Response(bytes, { headers: { "Content-Type": request.headers.get("content-type")! } }).formData();
}

export async function GET() {
  const session = await activeSession();
  if (!session) return problem("Acces neautorizat.", 401);
  if (!session.profile?.avatar_path) return problem("Nu există o fotografie.", 404);
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(STAFF_AVATAR_BUCKET).download(session.profile.avatar_path);
  if (error || !data) return problem("Fotografia nu este disponibilă.", 404);
  return new Response(await data.arrayBuffer(), { headers: { ...noStore, "Content-Type": "image/webp" } });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("Cerere neautorizată.", 403);
  const session = await activeSession();
  if (!session?.profile) return problem("Sesiunea a expirat. Autentifică-te din nou.", 401);
  let form: FormData;
  try { form = await readPhotoForm(request); }
  catch (error) { return problem(error instanceof Error && error.message === "size" ? "Fotografia trebuie să aibă maximum 5 MB." : "Fișierul nu a putut fi citit.", 400); }
  const file = form.get("photo");
  if (!(file instanceof File) || !avatarFormats.includes(file.type) || !file.size || file.size > MAX_AVATAR_BYTES) return problem("Alege o imagine JPG, PNG sau WebP de maximum 5 MB.", 400);
  if (form.get("updatedAt") !== session.profile.updated_at) return problem("Profilul s-a modificat între timp. Reîncarcă pagina și încearcă din nou.", 409);
  let photo: Buffer;
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16000000, animated: false });
    const metadata = await source.metadata();
    if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) return problem("Imaginea nu are un format acceptat.", 400);
    photo = await source.rotate().resize(512, 512, { fit: "cover" }).webp({ quality: 85 }).toBuffer();
  } catch { return problem("Imaginea nu a putut fi procesată. Încearcă o altă fotografie sau o versiune mai mică.", 400); }
  const path = `${session.user.id}/${crypto.randomUUID()}.webp`;
  const supabase = await createClient();
  const { error: uploadError } = await supabase.storage.from(STAFF_AVATAR_BUCKET).upload(path, photo, { contentType: "image/webp", upsert: false });
  if (uploadError) return problem("Fotografia nu a putut fi încărcată. Încearcă din nou.", 500);
  const { data, error } = await supabase.from("staff_profiles").update({ avatar_path: path })
    .eq("id", session.user.id).eq("updated_at", session.profile.updated_at).select("updated_at").maybeSingle();
  if (error || !data) {
    await supabase.storage.from(STAFF_AVATAR_BUCKET).remove([path]);
    return problem("Fotografia nu a putut fi salvată. Reîncarcă profilul și încearcă din nou.", 409);
  }
  if (session.profile.avatar_path) await supabase.storage.from(STAFF_AVATAR_BUCKET).remove([session.profile.avatar_path]);
  return Response.json({ updatedAt: data.updated_at }, { headers: noStore });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return problem("Cerere neautorizată.", 403);
  const session = await activeSession();
  if (!session?.profile) return problem("Sesiunea a expirat. Autentifică-te din nou.", 401);
  if (new URL(request.url).searchParams.get("version") !== session.profile.updated_at) return problem("Profilul s-a modificat între timp. Reîncarcă pagina și încearcă din nou.", 409);
  const supabase = await createClient();
  const { data, error } = await supabase.from("staff_profiles").update({ avatar_path: null })
    .eq("id", session.user.id).eq("updated_at", session.profile.updated_at).select("updated_at").maybeSingle();
  if (error || !data) return problem("Fotografia nu a putut fi eliminată. Reîncarcă profilul și încearcă din nou.", 409);
  if (session.profile.avatar_path) await supabase.storage.from(STAFF_AVATAR_BUCKET).remove([session.profile.avatar_path]);
  return Response.json({ updatedAt: data.updated_at }, { headers: noStore });
}
