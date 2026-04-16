import { Router } from "express";
import { db } from "@workspace/db";
import { scheduleTable, classesTable, teachersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const { classId } = req.query;

    const schedule = await db
      .select({
        id: scheduleTable.id,
        classId: scheduleTable.classId,
        className: classesTable.name,
        subject: scheduleTable.subject,
        teacherId: scheduleTable.teacherId,
        teacherName: sql<string>`${teachersTable.firstName} || ' ' || ${teachersTable.lastName}`,
        dayOfWeek: scheduleTable.dayOfWeek,
        startTime: scheduleTable.startTime,
        endTime: scheduleTable.endTime,
        room: scheduleTable.room,
      })
      .from(scheduleTable)
      .leftJoin(classesTable, eq(scheduleTable.classId, classesTable.id))
      .leftJoin(teachersTable, eq(scheduleTable.teacherId, teachersTable.id))
      .orderBy(scheduleTable.dayOfWeek, scheduleTable.startTime);

    let filtered = schedule;
    if (classId) {
      filtered = filtered.filter(s => s.classId === parseInt(classId as string));
    }
    if (req.query.teacherId) {
      filtered = filtered.filter(s => s.teacherId === parseInt(req.query.teacherId as string));
    }

    res.json(filtered.map(s => ({ ...s, className: s.className ?? "", teacherName: s.teacherName ?? "" })));
  } catch (err) {
    req.log.error({ err }, "Error fetching schedule");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { classId, subject, teacherId, dayOfWeek, startTime, endTime, room } = req.body;
    const [entry] = await db.insert(scheduleTable).values({
      classId, subject, teacherId, dayOfWeek, startTime, endTime, room: room || null
    }).returning();

    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId));
    const [teacher] = await db.select().from(teachersTable).where(eq(teachersTable.id, teacherId));
    
    res.status(201).json({
      ...entry,
      className: cls?.name ?? "",
      teacherName: teacher ? `${teacher.firstName} ${teacher.lastName}` : "",
    });
  } catch (err) {
    req.log.error({ err }, "Error creating schedule entry");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(scheduleTable).where(eq(scheduleTable.id, id));
    res.json({ message: "Jadval o'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting schedule entry");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
