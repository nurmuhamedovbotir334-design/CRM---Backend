import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable, teachersTable, studentsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { signToken, verifyToken } from "../lib/jwt";

const router = Router();

declare module "express-session" {
  interface SessionData {
    userId: number;
  }
}

async function getTeacherInfo(userId: number, role: string): Promise<{ id: number | null; subject: string | null }> {
  if (role !== "teacher") return { id: null, subject: null };
  const [teacher] = await db.select({ id: teachersTable.id, subject: teachersTable.subject }).from(teachersTable).where(eq(teachersTable.userId, userId));
  return { id: teacher?.id ?? null, subject: teacher?.subject ?? null };
}

async function getStudentInfo(userId: number, role: string): Promise<{ studentId: number | null; classId: number | null; parentOfStudentId: number | null; parentOfClassId: number | null }> {
  if (role === "student") {
    const [student] = await db.select({ id: studentsTable.id, classId: studentsTable.classId }).from(studentsTable).where(eq(studentsTable.userId, userId));
    return { studentId: student?.id ?? null, classId: student?.classId ?? null, parentOfStudentId: null, parentOfClassId: null };
  }
  if (role === "parent") {
    const [student] = await db.select({ id: studentsTable.id, classId: studentsTable.classId }).from(studentsTable).where(eq(studentsTable.parentUserId, userId));
    return { studentId: null, classId: null, parentOfStudentId: student?.id ?? null, parentOfClassId: student?.classId ?? null };
  }
  return { studentId: null, classId: null, parentOfStudentId: null, parentOfClassId: null };
}

router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Login va parol talab qilinadi" });
    }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.username, username));

    if (!user) {
      return res.status(401).json({ message: "Noto'g'ri login yoki parol" });
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ message: "Noto'g'ri login yoki parol" });
    }

    req.session.userId = user.id;
    const token = signToken(user.id);

    const teacherInfo = await getTeacherInfo(user.id, user.role);
    const studentInfo = await getStudentInfo(user.id, user.role);

    res.json({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      token,
      teacherId: teacherInfo.id,
      teacherSubject: teacherInfo.subject,
      studentId: studentInfo.studentId,
      classId: studentInfo.classId,
      parentOfStudentId: studentInfo.parentOfStudentId,
      parentOfClassId: studentInfo.parentOfClassId,
    });
  } catch (err) {
    req.log.error({ err }, "Error during login");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("session");
    res.json({ message: "Chiqildi" });
  });
});

router.get("/me", async (req, res) => {
  try {
    let userId: number | null = req.session?.userId ?? null;

    if (!userId) {
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith("Bearer ")) {
        const token = authHeader.slice(7);
        const payload = verifyToken(token);
        if (payload) userId = payload.userId;
      }
    }

    if (!userId) {
      return res.status(401).json({ message: "Kirish talab qilinadi" });
    }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
    if (!user) {
      return res.status(401).json({ message: "Foydalanuvchi topilmadi" });
    }

    const teacherInfo = await getTeacherInfo(user.id, user.role);
    const studentInfo = await getStudentInfo(user.id, user.role);

    res.json({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      teacherId: teacherInfo.id,
      teacherSubject: teacherInfo.subject,
      studentId: studentInfo.studentId,
      classId: studentInfo.classId,
      parentOfStudentId: studentInfo.parentOfStudentId,
      parentOfClassId: studentInfo.parentOfClassId,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching current user");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export { getTeacherInfo, getStudentInfo };
export default router;
