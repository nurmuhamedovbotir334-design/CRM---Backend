import { Router } from "express";
import { db } from "@workspace/db";
import { gradesTable, studentsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const { studentId, classId } = req.query;
    
    let students: { id: number }[] = [];
    if (classId) {
      students = await db.select({ id: studentsTable.id }).from(studentsTable).where(eq(studentsTable.classId, parseInt(classId as string)));
    }

    const grades = await db
      .select({
        id: gradesTable.id,
        studentId: gradesTable.studentId,
        studentName: sql<string>`${studentsTable.firstName} || ' ' || ${studentsTable.lastName}`,
        subject: gradesTable.subject,
        score: gradesTable.score,
        maxScore: gradesTable.maxScore,
        type: gradesTable.type,
        date: gradesTable.date,
        teacherId: gradesTable.teacherId,
        comment: gradesTable.comment,
        createdAt: gradesTable.createdAt,
      })
      .from(gradesTable)
      .leftJoin(studentsTable, eq(gradesTable.studentId, studentsTable.id))
      .orderBy(gradesTable.date);

    let filtered = grades;
    if (studentId) {
      filtered = filtered.filter(g => g.studentId === parseInt(studentId as string));
    }
    if (classId && students.length > 0) {
      const ids = students.map(s => s.id);
      filtered = filtered.filter(g => ids.includes(g.studentId));
    }

    res.json(filtered);
  } catch (err) {
    req.log.error({ err }, "Error fetching grades");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { studentId, subject, score, maxScore, type, date, teacherId, comment } = req.body;
    const [grade] = await db.insert(gradesTable).values({
      studentId, subject, score: score.toString(), maxScore: maxScore.toString(), type, date, teacherId,
      comment: comment ?? null,
    }).returning();

    const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, studentId));
    res.status(201).json({
      ...grade,
      studentName: student ? `${student.firstName} ${student.lastName}` : "",
    });
  } catch (err) {
    req.log.error({ err }, "Error creating grade");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
