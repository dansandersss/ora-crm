# ORA content feed

The staff page is `/content`. Posts are real rows in the existing ORA Supabase project's `public.feed_posts` table. The initial published welcome post is the only seeded row; Figma placeholder posts were not copied.

## Editing and publication

Active CRM staff can create, edit, publish, schedule, withdraw, and archive posts. This follows the application's existing active-staff access model, including reception, admin, and owner roles. Other authenticated accounts have public-read access only. The title and body are plain text, rendered without HTML execution.

Categories: `news`, `promotions`, `games`, `events`. Status is `draft` or `published`; a published row with a future `published_at` is scheduled. Public queries require published status, a timestamp at or before the database clock, and no `archived_at`. Scheduling becomes visible automatically through the read policy; no polling job or privileged client is required. The manager list refreshes once per minute while visible. Date inputs use the browser's local timezone; values are stored as UTC timestamps.

Archiving is a soft removal. Rows and images remain in the backend. Existing-post writes compare `updated_at` to avoid overwriting concurrent edits. New-post saves use a stable UUID to prevent duplicate records when a request is retried.

## Images

Private Storage bucket: `feed-images`. Up to six JPG, PNG, or WebP images per post, maximum 8 MiB per image. Paths are `<post-id>/<unique-file-id>.<extension>`; first image is the cover. Uploads are restricted to active staff. Public image reads are allowed only for paths referenced by a currently published, due, unarchived post. Signed image URLs last one hour. Existing signed URLs can remain usable until expiry after a post is withdrawn. Cancelled-editor uploads and removed image files are retained privately; the UI never exposes unlinked files to public readers.

## Website / mobile integration

Public endpoint: `GET /api/feed?category=news&limit=20&offset=0`.

`category` is optional; `limit` is 1–50 and `offset` starts at zero. Response: `{ posts: [{ id, title, body, category, published_at, images: [signedUrl] }], total, limit, offset }`. Invalid parameters return 400. Backend failures return 503. This endpoint uses only the project's publishable key, does not inherit staff cookies, supports cross-origin public GET requests, and never returns drafts or staff credentials. Responses are not cached, so withdrawal takes effect on the next fetch.

A mobile client can also read `feed_posts` through Supabase using the publishable key. Row-level security enforces publication rules. Resolve image paths with `storage.from('feed-images').createSignedUrls(paths, 3600)`; refresh URLs when they expire. The website and mobile display screens are future work; the shared backend and public feed are ready.

## Validation completed

TypeScript and targeted lint checks passed. Browser verification loaded the seeded post and saved it through the editor. Transactional database checks covered anonymous published reads, hidden drafts/schedules, staff create/update/archive, and rejected nonstaff writes; temporary records were rolled back. Public API smoke checks returned the seeded post and rejected an invalid page size with 400.
