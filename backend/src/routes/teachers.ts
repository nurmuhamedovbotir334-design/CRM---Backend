import { Router } from "express";
import { db } from "@workspace/db";
import { teachersTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const teachers = await db
      .select({
        id: teachersTable.id,
        firstName: teachersTable.firstName,
        lastName: teachersTable.lastName,
        subject: teachersTable.subject,
        phone: teachersTable.phone,
        email: teachersTable.email,
        photoUrl: teachersTable.photoUrl,
        userId: teachersTable.userId,
        teacherCredential: teachersTable.teacherCredential,
        createdAt: teachersTable.createdAt,
        username: usersTable.username,
      })
      .from(teachersTable)
      .leftJoin(usersTable, eq(teachersTable.userId, usersTable.id))
      .orderBy(teachersTable.lastName);
    res.json(teachers.map(t => ({ ...t, username: t.username ?? null })));
  } catch (err) {
    req.log.error({ err }, "Error fetching teachers");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { firstName, lastName, subject, phone, email, username, password } = req.body;

    let userId: number | undefined;

    if (username && password) {
      const existing = await db.select().from(usersTable).where(eq(usersTable.username, username));
      if (existing.length > 0) {
        return res.status(409).json({ message: "Bu login allaqachon mavjud" });
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const [user] = await db.insert(usersTable).values({
        username,
        passwordHash,
        name: `${firstName} ${lastName}`,
        role: "teacher",
      }).returning();
      userId = user.id;
    }

    const credential = (username && password) ? JSON.stringify({ username, password }) : null;
    const [teacher] = await db.insert(teachersTable).values({
      firstName, lastName, subject, phone, email, userId, teacherCredential: credential
    }).returning();
    res.status(201).json(teacher);
  } catch (err) {
    req.log.error({ err }, "Error creating teacher");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { firstName, lastName, subject, phone, email, username, password } = req.body;

    const [current] = await db.select().from(teachersTable).where(eq(teachersTable.id, id));
    if (!current) return res.status(404).json({ message: "O'qituvchi topilmadi" });

    if (username && password && current.userId) {
      const passwordHash = await bcrypt.hash(password, 10);
      await db.update(usersTable)
        .set({ username, passwordHash, name: `${firstName} ${lastName}` })
        .where(eq(usersTable.id, current.userId));
    } else if (username && password && !current.userId) {
      const existing = await db.select().from(usersTable).where(eq(usersTable.username, username));
      if (existing.length > 0) {
        return res.status(409).json({ message: "Bu login allaqachon mavjud" });
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const [user] = await db.insert(usersTable).values({
        username,
        passwordHash,
        name: `${firstName} ${lastName}`,
        role: "teacher",
      }).returning();
      await db.update(teachersTable).set({ userId: user.id }).where(eq(teachersTable.id, id));
    } else if (username && current.userId) {
      await db.update(usersTable)
        .set({ username, name: `${firstName} ${lastName}` })
        .where(eq(usersTable.id, current.userId));
    }

    const updateData: any = { firstName, lastName, subject, phone, email };
    if (username && password) {
      updateData.teacherCredential = JSON.stringify({ username, password });
    }
    const [teacher] = await db.update(teachersTable)
      .set(updateData)
      .where(eq(teachersTable.id, id))
      .returning();

    res.json(teacher);
  } catch (err) {
    req.log.error({ err }, "Error updating teacher");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [teacher] = await db.select().from(teachersTable).where(eq(teachersTable.id, id));
    if (teacher?.userId) {
      await db.delete(usersTable).where(eq(usersTable.id, teacher.userId));
    }
    await db.delete(teachersTable).where(eq(teachersTable.id, id));
    res.json({ message: "O'qituvchi o'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting teacher");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
