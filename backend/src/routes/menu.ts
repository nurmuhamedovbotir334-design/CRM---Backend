import { Router } from "express";
import { db } from "@workspace/db";
import { menuTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const items = await db.select().from(menuTable).orderBy(menuTable.dayOfWeek, menuTable.mealType);
    res.json(items);
  } catch (err) {
    req.log.error({ err }, "Error fetching menu");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { dayOfWeek, mealType, description, week } = req.body;
    const [item] = await db.insert(menuTable).values({ dayOfWeek, mealType, description, week }).returning();
    res.status(201).json(item);
  } catch (err) {
    req.log.error({ err }, "Error creating menu item");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { dayOfWeek, mealType, description, week } = req.body;
    const [item] = await db.update(menuTable)
      .set({ dayOfWeek, mealType, description, week })
      .where(eq(menuTable.id, id))
      .returning();
    if (!item) return res.status(404).json({ message: "Menyu topilmadi" });
    res.json(item);
  } catch (err) {
    req.log.error({ err }, "Error updating menu item");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(menuTable).where(eq(menuTable.id, id));
    res.json({ message: "Menyu o'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting menu item");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
