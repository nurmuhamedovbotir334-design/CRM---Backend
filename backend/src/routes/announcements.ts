import { Router } from "express";
import { db } from "@workspace/db";
import { announcementsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const announcements = await db.select().from(announcementsTable).orderBy(announcementsTable.createdAt);
    res.json(announcements.reverse());
  } catch (err) {
    req.log.error({ err }, "Error fetching announcements");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { title, content, authorName, targetAudience } = req.body;
    const [announcement] = await db.insert(announcementsTable).values({
      title, content, authorName, targetAudience: targetAudience || "all"
    }).returning();
    res.status(201).json(announcement);
  } catch (err) {
    req.log.error({ err }, "Error creating announcement");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(announcementsTable).where(eq(announcementsTable.id, id));
    res.json({ message: "E'lon o'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting announcement");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
