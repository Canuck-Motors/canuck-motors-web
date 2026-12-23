import { createAdminClient } from "@/lib/supabase/admin";

// Progress of a background blog generation. Kept as a small private file in Supabase Storage so the
// page can ask "how is it going?" from any tab or device, even after the phone put the page to sleep.
const BUCKET = "blog-jobs";

export type BlogJob = {
  status: "running" | "done" | "error" | "cancelled";
  /** 0..3: which of the four steps is running (or the last one that ran). */
  step: number;
  topic: string;
  startedAt: number;
  error?: string;
  result?: { id: number; products: number; photos: number; stock: number; photoNote: string };
};

let bucketReady = false;
async function ensureBucket() {
  if (bucketReady) return;
  const { error } = await createAdminClient().storage.createBucket(BUCKET, { public: false });
  if (error && !/already exists|duplicate/i.test(error.message)) throw new Error(error.message);
  bucketReady = true;
}

const pathFor = (id: string) => `${id}.json`;

export async function writeJob(id: string, job: BlogJob) {
  await ensureBucket();
  const body = new Blob([JSON.stringify(job)], { type: "application/json" });
  const { error } = await createAdminClient().storage.from(BUCKET).upload(pathFor(id), body, { upsert: true, contentType: "application/json" });
  if (error) throw new Error(error.message);
}

export async function readJob(id: string): Promise<BlogJob | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  await ensureBucket();
  const { data, error } = await createAdminClient().storage.from(BUCKET).download(pathFor(id));
  if (error || !data) return null;
  try {
    return JSON.parse(await data.text()) as BlogJob;
  } catch {
    return null;
  }
}
