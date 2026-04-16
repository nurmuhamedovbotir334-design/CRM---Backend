import { Router } from "express";
import { db } from "@workspace/db";
import { classesTable, studentsTable, teachersTable } from "@workspace/db";
import { eq, count, sql } from "drizzle-orm";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const classes = await db.select().from(classesTable).orderBy(classesTable.grade, classesTable.name);
    
    const result = await Promise.all(classes.map(async (cls) => {
      const [studentCount] = await db.select({ count: count() }).from(studentsTable).where(eq(studentsTable.classId, cls.id));
      let teacherName = null;
      if (cls.teacherId) {
        const [teacher] = await db.select().from(teachersTable).where(eq(teachersTable.id, cls.teacherId));
        if (teacher) teacherName = `${teacher.firstName} ${teacher.lastName}`;
      }
      return {
        ...cls,
        studentCount: studentCount?.count ?? 0,
        teacherName,
      };
    }));

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error fetching classes");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name, grade, teacherId } = req.body;
    const [cls] = await db.insert(classesTable).values({ name, grade, teacherId: teacherId || null }).returning();
    res.status(201).json({ ...cls, studentCount: 0, teacherName: null });
  } catch (err) {
    req.log.error({ err }, "Error creating class");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { name, grade, teacherId } = req.body;
    const [cls] = await db.update(classesTable)
      .set({ name, grade, teacherId: teacherId || null })
      .where(eq(classesTable.id, id))
      .returning();

    if (!cls) return res.status(404).json({ message: "Sinf topilmadi" });
    const [studentCount] = await db.select({ count: count() }).from(studentsTable).where(eq(studentsTable.classId, id));
    let teacherName = null;
    if (cls.teacherId) {
      const [teacher] = await db.select().from(teachersTable).where(eq(teachersTable.id, cls.teacherId));
      if (teacher) teacherName = `${teacher.firstName} ${teacher.lastName}`;
    }
    res.json({ ...cls, studentCount: studentCount?.count ?? 0, teacherName });
  } catch (err) {
    req.log.error({ err }, "Error updating class");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(classesTable).where(eq(classesTable.id, id));
    res.json({ message: "Sinf o'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting class");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
