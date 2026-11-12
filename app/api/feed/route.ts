import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

const publicHeaders = { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" };

// Public consumer API: deliberately uses a publishable key without staff cookies.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const category = params.get("category");
  const limit = Number(params.get("limit") ?? 20);
  const offset = Number(params.get("offset") ?? 0);
  if ((category && !["news", "promotions", "games", "events"].includes(category)) || !Number.isInteger(limit) || limit < 1 || limit > 50 || !Number.isInteger(offset) || offset < 0 || offset > 100000) {
    return Response.json({ error: "Invalid feed parameters" }, { status: 400, headers: publicHeaders });
  }
  const { url, publishableKey } = getSupabaseConfig();
  const supabase = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let query = supabase.from("feed_posts").select("id,title,body,category,image_paths,published_at", { count: "exact" }).eq("status", "published").is("archived_at", null).lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).order("id").range(offset, offset + limit - 1);
  if (category) query = query.eq("category", category);
  const { data, error, count } = await query;
  if (error) return Response.json({ error: "Feed temporarily unavailable" }, { status: 503, headers: publicHeaders });
  const paths = [...new Set((data ?? []).flatMap(post => post.image_paths as string[]))];
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data: images, error: imageError } = await supabase.storage.from("feed-images").createSignedUrls(paths, 3600);
    if (imageError) return Response.json({ error: "Feed images temporarily unavailable" }, { status: 503, headers: publicHeaders });
    for (const image of images ?? []) if (image.path && image.signedUrl) urls[image.path] = image.signedUrl;
  }
  return Response.json({ posts: (data ?? []).map(({ image_paths, ...post }) => ({ ...post, images: (image_paths as string[]).map(path => urls[path]).filter(Boolean) })), total: count ?? 0, limit, offset }, { headers: publicHeaders });
}
