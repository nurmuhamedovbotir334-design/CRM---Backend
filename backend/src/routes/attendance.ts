import { Router } from "express";
import { db } from "@workspace/db";
import { attendanceTable, studentsTable } from "@workspace/db";
import { eq, sql, and } from "drizzle-orm";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const { classId, date } = req.query;

    const attendance = await db
      .select({
        id: attendanceTable.id,
        studentId: attendanceTable.studentId,
        studentName: sql<string>`${studentsTable.firstName} || ' ' || ${studentsTable.lastName}`,
        classId: attendanceTable.classId,
        date: attendanceTable.date,
        status: attendanceTable.status,
        note: attendanceTable.note,
        createdAt: attendanceTable.createdAt,
      })
      .from(attendanceTable)
      .leftJoin(studentsTable, eq(attendanceTable.studentId, studentsTable.id))
      .orderBy(attendanceTable.date);

    let filtered = attendance;
    if (classId) {
      filtered = filtered.filter(a => a.classId === parseInt(classId as string));
    }
    if (date) {
      filtered = filtered.filter(a => a.date === date);
    }
    if (req.query.studentId) {
      const sid = parseInt(req.query.studentId as string);
      filtered = filtered.filter(a => a.studentId === sid);
    }

    res.json(filtered);
  } catch (err) {
    req.log.error({ err }, "Error fetching attendance");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { studentId, classId, date, status, note } = req.body;

    // Upsert: if record already exists for same student+class+date, update it
    const [record] = await db.insert(attendanceTable).values({
      studentId, classId, date, status, note: note || null
    })
    .onConflictDoUpdate({
      target: [attendanceTable.studentId, attendanceTable.classId, attendanceTable.date],
      set: { status, note: note || null },
    })
    .returning();

    const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, studentId));
    res.status(201).json({
      ...record,
      studentName: student ? `${student.firstName} ${student.lastName}` : "",
    });
  } catch (err) {
    req.log.error({ err }, "Error creating attendance");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(attendanceTable).where(eq(attendanceTable.id, id));
    res.json({ message: "O'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting attendance");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
