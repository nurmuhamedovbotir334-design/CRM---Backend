import { Router } from "express";
import { db } from "@workspace/db";
import { gradesTable, studentsTable, classesTable } from "@workspace/db";
import { eq, sql, avg } from "drizzle-orm";

const router = Router();

router.get("/class/:classId", async (req, res) => {
  try {
    const classId = parseInt(req.params.classId);
    
    const students = await db.select().from(studentsTable).where(eq(studentsTable.classId, classId));
    
    const ratings = await Promise.all(students.map(async (student) => {
      const grades = await db.select().from(gradesTable).where(eq(gradesTable.studentId, student.id));
      const totalGrades = grades.length;
      const averageScore = totalGrades > 0
        ? grades.reduce((acc, g) => acc + (parseFloat(g.score) / parseFloat(g.maxScore)) * 100, 0) / totalGrades
        : 0;
      return {
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        photoUrl: student.photoUrl,
        averageScore: Math.round(averageScore * 10) / 10,
        totalGrades,
      };
    }));

    const sorted = ratings.sort((a, b) => b.averageScore - a.averageScore).slice(0, 3);
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId));
    
    res.json(sorted.map((r, i) => ({ ...r, rank: i + 1, className: cls?.name ?? "" })));
  } catch (err) {
    req.log.error({ err }, "Error fetching class ratings");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.get("/school", async (req, res) => {
  try {
    const students = await db
      .select({
        id: studentsTable.id,
        firstName: studentsTable.firstName,
        lastName: studentsTable.lastName,
        classId: studentsTable.classId,
        className: classesTable.name,
        photoUrl: studentsTable.photoUrl,
      })
      .from(studentsTable)
      .leftJoin(classesTable, eq(studentsTable.classId, classesTable.id));

    const ratings = await Promise.all(students.map(async (student) => {
      const grades = await db.select().from(gradesTable).where(eq(gradesTable.studentId, student.id));
      const totalGrades = grades.length;
      const averageScore = totalGrades > 0
        ? grades.reduce((acc, g) => acc + (parseFloat(g.score) / parseFloat(g.maxScore)) * 100, 0) / totalGrades
        : 0;
      return {
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        className: student.className ?? "",
        photoUrl: student.photoUrl,
        averageScore: Math.round(averageScore * 10) / 10,
        totalGrades,
      };
    }));

    const sorted = ratings.sort((a, b) => b.averageScore - a.averageScore).slice(0, 10);
    res.json(sorted.map((r, i) => ({ ...r, rank: i + 1 })));
  } catch (err) {
    req.log.error({ err }, "Error fetching school ratings");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
