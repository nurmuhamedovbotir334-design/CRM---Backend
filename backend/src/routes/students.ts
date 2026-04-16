import { Router } from "express";
import { db } from "@workspace/db";
import { studentsTable, classesTable, usersTable, teachersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import bcrypt from "bcryptjs";

const router = Router();

const studentUsers = alias(usersTable, "student_users");
const parentUsers = alias(usersTable, "parent_users");

function normalizeUsername(str: string): string {
  return str.toLowerCase().trim()
    .replace(/['\s]+/g, ".")
    .replace(/[^a-z0-9.]/g, "")
    .replace(/\.+/g, ".")
    .replace(/^\.+|\.+$/g, "");
}

function generatePassword(length = 8): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

async function uniqueUsername(base: string): Promise<string> {
  let candidate = base;
  let suffix = Math.floor(10 + Math.random() * 90);
  const existing = await db.select({ id: usersTable.id, username: usersTable.username }).from(usersTable);
  const taken = new Set(existing.map(u => u.username));
  while (taken.has(candidate)) {
    candidate = base + suffix;
    suffix = Math.floor(100 + Math.random() * 900);
  }
  return candidate;
}

async function createStudentWithCredentials(data: {
  firstName: string; lastName: string; birthDate: string; classId: number;
  parentName: string; parentPhone: string; address: string;
}) {
  const year = data.birthDate?.slice(0, 4) || "2000";
  const studentBase = normalizeUsername(data.firstName + "." + data.lastName) || "student";
  const parentBase = normalizeUsername(data.parentName.split(/\s+/)[0] || "ota") + ".ota";

  const studentUsername = await uniqueUsername(studentBase + year);
  const parentUsername = await uniqueUsername(parentBase + Math.floor(100 + Math.random() * 900));
  const studentPassword = generatePassword();
  const parentPassword = generatePassword();

  const [studentUser] = await db.insert(usersTable).values({
    username: studentUsername, passwordHash: await bcrypt.hash(studentPassword, 10),
    name: `${data.firstName} ${data.lastName}`, role: "student",
  }).returning();

  const [parentUser] = await db.insert(usersTable).values({
    username: parentUsername, passwordHash: await bcrypt.hash(parentPassword, 10),
    name: data.parentName, role: "parent",
  }).returning();

  const studentCred = JSON.stringify({ username: studentUsername, password: studentPassword });
  const parentCred = JSON.stringify({ username: parentUsername, password: parentPassword });

  const [student] = await db.insert(studentsTable).values({
    ...data,
    userId: studentUser.id,
    parentUserId: parentUser.id,
    studentCredential: studentCred,
    parentCredential: parentCred,
  }).returning();

  return {
    student,
    studentCredentials: { username: studentUsername, password: studentPassword },
    parentCredentials: { username: parentUsername, password: parentPassword },
  };
}

function parseCredential(raw: string | null | undefined): { username: string; password: string } | null {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function getStudentsList() {
  const results = await db
    .select({
      id: studentsTable.id,
      firstName: studentsTable.firstName,
      lastName: studentsTable.lastName,
      birthDate: studentsTable.birthDate,
      classId: studentsTable.classId,
      className: classesTable.name,
      parentName: studentsTable.parentName,
      parentPhone: studentsTable.parentPhone,
      address: studentsTable.address,
      photoUrl: studentsTable.photoUrl,
      userId: studentsTable.userId,
      parentUserId: studentsTable.parentUserId,
      studentCredential: studentsTable.studentCredential,
      parentCredential: studentsTable.parentCredential,
      studentUsername: studentUsers.username,
      parentUsername: parentUsers.username,
      createdAt: studentsTable.createdAt,
    })
    .from(studentsTable)
    .leftJoin(classesTable, eq(studentsTable.classId, classesTable.id))
    .leftJoin(studentUsers, eq(studentsTable.userId, studentUsers.id))
    .leftJoin(parentUsers, eq(studentsTable.parentUserId, parentUsers.id));

  return results.map(s => ({
    ...s,
    className: s.className ?? "",
    studentCredentials: parseCredential(s.studentCredential),
    parentCredentials: parseCredential(s.parentCredential),
  }));
}

router.get("/", async (req, res) => {
  try {
    const data = await getStudentsList();
    const { classId, search } = req.query as { classId?: string; search?: string };
    let filtered = data;
    if (classId) filtered = filtered.filter(s => s.classId === parseInt(classId));
    if (search) {
      const s = search.toLowerCase();
      filtered = filtered.filter(st =>
        st.firstName.toLowerCase().includes(s) ||
        st.lastName.toLowerCase().includes(s) ||
        st.parentName.toLowerCase().includes(s)
      );
    }
    res.json(filtered);
  } catch (err) {
    req.log.error({ err }, "Error fetching students");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/import", async (req, res) => {
  try {
    const { students } = req.body as {
      students: Array<{ firstName: string; lastName: string; birthDate: string; className: string; parentName: string; parentPhone: string; address: string }>
    };
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ message: "O'quvchilar ro'yxati bo'sh" });
    }

    const allClasses = await db.select().from(classesTable);
    const classMap = new Map(allClasses.map(c => [c.name.toLowerCase().trim(), c.id]));

    const results: any[] = [];
    const errors: Array<{ row: number; name: string; error: string }> = [];

    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      try {
        const classId = classMap.get((s.className || "").toLowerCase().trim());
        if (!classId) {
          errors.push({ row: i + 2, name: `${s.firstName} ${s.lastName}`, error: `"${s.className}" sinfi topilmadi` });
          continue;
        }
        const result = await createStudentWithCredentials({
          firstName: (s.firstName || "").trim(),
          lastName: (s.lastName || "").trim(),
          birthDate: (s.birthDate || "2010-01-01").trim(),
          classId,
          parentName: (s.parentName || "").trim(),
          parentPhone: (s.parentPhone || "").trim(),
          address: (s.address || "-").trim(),
        });
        const cls = allClasses.find(c => c.id === classId);
        results.push({ ...result, className: cls?.name ?? "" });
      } catch (e: any) {
        errors.push({ row: i + 2, name: `${s.firstName} ${s.lastName}`, error: e.message });
      }
    }

    res.json({ imported: results.length, failed: errors.length, results, errors });
  } catch (err) {
    req.log.error({ err }, "Error importing students");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/:id/reset-credentials", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, id));
    if (!student) return res.status(404).json({ message: "O'quvchi topilmadi" });

    const newStudentPassword = generatePassword();
    const newParentPassword = generatePassword();
    let studentUsername = "";
    let parentUsername = "";

    if (student.userId) {
      const [u] = await db.update(usersTable)
        .set({ passwordHash: await bcrypt.hash(newStudentPassword, 10) })
        .where(eq(usersTable.id, student.userId))
        .returning();
      studentUsername = u?.username || "";
    }

    if (student.parentUserId) {
      const [u] = await db.update(usersTable)
        .set({ passwordHash: await bcrypt.hash(newParentPassword, 10) })
        .where(eq(usersTable.id, student.parentUserId))
        .returning();
      parentUsername = u?.username || "";
    }

    const studentCred = JSON.stringify({ username: studentUsername, password: newStudentPassword });
    const parentCred = JSON.stringify({ username: parentUsername, password: newParentPassword });

    await db.update(studentsTable)
      .set({ studentCredential: studentCred, parentCredential: parentCred })
      .where(eq(studentsTable.id, id));

    res.json({
      studentCredentials: { username: studentUsername, password: newStudentPassword },
      parentCredentials: { username: parentUsername, password: newParentPassword },
    });
  } catch (err) {
    req.log.error({ err }, "Error resetting credentials");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [student] = await db
      .select({
        id: studentsTable.id,
        firstName: studentsTable.firstName,
        lastName: studentsTable.lastName,
        birthDate: studentsTable.birthDate,
        classId: studentsTable.classId,
        className: classesTable.name,
        classTeacherId: classesTable.teacherId,
        parentName: studentsTable.parentName,
        parentPhone: studentsTable.parentPhone,
        address: studentsTable.address,
        photoUrl: studentsTable.photoUrl,
        createdAt: studentsTable.createdAt,
      })
      .from(studentsTable)
      .leftJoin(classesTable, eq(studentsTable.classId, classesTable.id))
      .where(eq(studentsTable.id, id));
    if (!student) return res.status(404).json({ message: "O'quvchi topilmadi" });

    let classTeacherName: string | null = null;
    if (student.classTeacherId) {
      const [teacher] = await db
        .select({ firstName: teachersTable.firstName, lastName: teachersTable.lastName })
        .from(teachersTable)
        .where(eq(teachersTable.id, student.classTeacherId));
      if (teacher) classTeacherName = `${teacher.firstName} ${teacher.lastName}`;
    }

    res.json({ ...student, className: student.className ?? "", classTeacherName });
  } catch (err) {
    req.log.error({ err }, "Error fetching student");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { firstName, lastName, birthDate, classId, parentName, parentPhone, address } = req.body;
    const result = await createStudentWithCredentials({
      firstName, lastName, birthDate, classId: Number(classId), parentName, parentPhone, address,
    });
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, Number(classId)));
    res.status(201).json({ ...result, className: cls?.name ?? "" });
  } catch (err) {
    req.log.error({ err }, "Error creating student");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { firstName, lastName, birthDate, classId, parentName, parentPhone, address } = req.body;
    const [student] = await db.update(studentsTable)
      .set({ firstName, lastName, birthDate, classId, parentName, parentPhone, address })
      .where(eq(studentsTable.id, id))
      .returning();
    if (!student) return res.status(404).json({ message: "O'quvchi topilmadi" });
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, student.classId));
    res.json({ ...student, className: cls?.name ?? "" });
  } catch (err) {
    req.log.error({ err }, "Error updating student");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, id));
    if (student?.userId) await db.delete(usersTable).where(eq(usersTable.id, student.userId));
    if (student?.parentUserId) await db.delete(usersTable).where(eq(usersTable.id, student.parentUserId));
    await db.delete(studentsTable).where(eq(studentsTable.id, id));
    res.json({ message: "O'quvchi o'chirildi" });
  } catch (err) {
    req.log.error({ err }, "Error deleting student");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
