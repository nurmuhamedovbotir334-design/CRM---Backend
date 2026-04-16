import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { verifyToken } from "../lib/jwt";

const router = Router();

function requireAdmin(req: any, res: any, next: any) {
  let userId: number | null = req.session?.userId ?? null;

  if (!userId) {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const payload = verifyToken(token);
      if (payload) userId = payload.userId;
    }
  }

  if (!userId) return res.status(401).json({ message: "Kirish talab qilinadi" });
  req.userId = userId;
  next();
}

router.get("/", requireAdmin, async (req, res) => {
  try {
    const managers = await db
      .select({ id: usersTable.id, username: usersTable.username, name: usersTable.name, role: usersTable.role, createdAt: usersTable.createdAt })
      .from(usersTable)
      .where(eq(usersTable.role, "manager"));
    res.json(managers);
  } catch (err) {
    req.log.error({ err }, "Error fetching managers");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", requireAdmin, async (req, res) => {
  try {
    const { username, password, name } = req.body;
    if (!username || !password || !name) {
      return res.status(400).json({ message: "Ism, login va parol talab qilinadi" });
    }

    const existing = await db.select().from(usersTable).where(eq(usersTable.username, username));
    if (existing.length > 0) {
      return res.status(409).json({ message: "Bu login allaqachon mavjud" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [manager] = await db.insert(usersTable).values({
      username,
      passwordHash,
      name,
      role: "manager",
    }).returning({ id: usersTable.id, username: usersTable.username, name: usersTable.name, role: usersTable.role, createdAt: usersTable.createdAt });

    res.status(201).json(manager);
  } catch (err) {
    req.log.error({ err }, "Error creating manager");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.put("/:id", requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { name, username, password } = req.body;

    const updateData: any = {};
    if (name) updateData.name = name;
    if (username) updateData.username = username;
    if (password) updateData.passwordHash = await bcrypt.hash(password, 10);

    const [manager] = await db
      .update(usersTable)
      .set(updateData)
      .where(and(eq(usersTable.id, id), eq(usersTable.role, "manager")))
      .returning({ id: usersTable.id, username: usersTable.username, name: usersTable.name, role: usersTable.role, createdAt: usersTable.createdAt });

    if (!manager) return res.status(404).json({ message: "Manager topilmadi" });
    res.json(manager);
  } catch (err) {
    req.log.error({ err }, "Error updating manager");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(usersTable).where(and(eq(usersTable.id, id), eq(usersTable.role, "manager")));
    res.json({ message: "Manager o'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting manager");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
