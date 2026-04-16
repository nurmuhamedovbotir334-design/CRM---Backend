import { Router } from "express";
import { db } from "@workspace/db";
import { roomsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const rooms = await db.select().from(roomsTable).orderBy(roomsTable.name);
    res.json(rooms);
  } catch (err) {
    req.log.error({ err }, "Error fetching rooms");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Xona nomi kiritilishi shart" });
    }
    const [room] = await db.insert(roomsTable).values({ name: name.trim() }).returning();
    res.status(201).json(room);
  } catch (err: any) {
    if (err?.code === "23505") {
      return res.status(409).json({ message: "Bu nomdagi xona allaqachon mavjud" });
    }
    req.log.error({ err }, "Error creating room");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(roomsTable).where(eq(roomsTable.id, id));
    res.json({ message: "Xona o'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting room");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
