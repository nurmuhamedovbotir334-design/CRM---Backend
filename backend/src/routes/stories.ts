import { Router } from "express";
import { createClient } from "@supabase/supabase-js";
import { db } from "@workspace/db";
import { storiesTable, usersTable } from "@workspace/db";
import { eq, gt, desc } from "drizzle-orm";
import { verifyToken } from "../lib/jwt";

const router = Router();

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const BUCKET = "stories";
const STORY_DURATION_HOURS = 24;
const CAN_POST_ROLES = ["admin", "manager", "teacher"];

async function getCurrentUser(req: any) {
  let userId: number | null = req.session?.userId ?? null;

  if (!userId) {
    const authHeader = req.headers?.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const payload = verifyToken(token);
      if (payload) userId = payload.userId;
    }
  }

  if (!userId) return null;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  return user ?? null;
}

router.get("/", async (req: any, res: any) => {
  try {
    const now = new Date();
    const stories = await db
      .select()
      .from(storiesTable)
      .where(gt(storiesTable.expiresAt, now))
      .orderBy(desc(storiesTable.createdAt));
    res.json(stories);
  } catch (err) {
    req.log.error({ err }, "Error fetching stories");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/upload-url", async (req: any, res: any) => {
  try {
    const user = await getCurrentUser(req);
    if (!user) return res.status(401).json({ message: "Kirish talab etiladi" });
    if (!CAN_POST_ROLES.includes(user.role)) {
      return res.status(403).json({ message: "Faqat admin, menejer yoki o'qituvchi story qo'sha oladi" });
    }

    const ext = req.body.ext || "mp4";
    const path = `${user.id}-${Date.now()}.${ext}`;

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data) {
      req.log.error({ error }, "Supabase upload URL error");
      return res.status(500).json({ message: "Upload URL yaratib bo'lmadi: " + (error?.message ?? "noma'lum") });
    }

    const publicUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    res.json({ signedUrl: data.signedUrl, path, publicUrl });
  } catch (err) {
    req.log.error({ err }, "Error creating upload URL");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req: any, res: any) => {
  try {
    const user = await getCurrentUser(req);
    if (!user) return res.status(401).json({ message: "Kirish talab etiladi" });
    if (!CAN_POST_ROLES.includes(user.role)) {
      return res.status(403).json({ message: "Faqat admin, menejer yoki o'qituvchi story qo'sha oladi" });
    }

    const { videoUrl, caption } = req.body;
    if (!videoUrl) return res.status(400).json({ message: "videoUrl majburiy" });

    const expiresAt = new Date(Date.now() + STORY_DURATION_HOURS * 60 * 60 * 1000);
    const [story] = await db.insert(storiesTable).values({
      userId: user.id,
      authorName: user.name,
      authorRole: user.role,
      videoUrl,
      caption: caption || null,
      expiresAt,
    }).returning();

    res.status(201).json(story);
  } catch (err) {
    req.log.error({ err }, "Error creating story");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req: any, res: any) => {
  try {
    const user = await getCurrentUser(req);
    if (!user) return res.status(401).json({ message: "Kirish talab etiladi" });

    const id = parseInt(req.params.id);
    const [story] = await db.select().from(storiesTable).where(eq(storiesTable.id, id));
    if (!story) return res.status(404).json({ message: "Story topilmadi" });
    if (story.userId !== user.id && user.role !== "admin") {
      return res.status(403).json({ message: "Ruxsat yo'q" });
    }

    await db.delete(storiesTable).where(eq(storiesTable.id, id));
    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error deleting story");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
