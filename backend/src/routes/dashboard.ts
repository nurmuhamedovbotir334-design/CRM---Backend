import { Router } from "express";
import { db } from "@workspace/db";
import { studentsTable, teachersTable, classesTable, paymentsTable, attendanceTable, announcementsTable, scheduleTable } from "@workspace/db";
import { count, eq, sql, and, between } from "drizzle-orm";

function getTashkentNow() {
  const now = new Date();
  const tashkent = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const hh = String(tashkent.getUTCHours()).padStart(2, "0");
  const mm = String(tashkent.getUTCMinutes()).padStart(2, "0");
  const time = `${hh}:${mm}`;
  const jsDay = tashkent.getUTCDay();
  const dayOfWeek = jsDay === 0 ? null : jsDay - 1; // 0=Mon..5=Sat
  const date = `${tashkent.getUTCFullYear()}-${String(tashkent.getUTCMonth() + 1).padStart(2, "0")}-${String(tashkent.getUTCDate()).padStart(2, "0")}`;
  return { time, dayOfWeek, date };
}

const router = Router();

router.get("/stats", async (req, res) => {
  try {
    const [studentsResult] = await db.select({ count: count() }).from(studentsTable);
    const [teachersResult] = await db.select({ count: count() }).from(teachersTable);
    const [classesResult] = await db.select({ count: count() }).from(classesTable);

    const [elementaryResult] = await db.select({ count: count() })
      .from(studentsTable)
      .leftJoin(classesTable, eq(studentsTable.classId, classesTable.id))
      .where(and(sql`${classesTable.grade} >= 1`, sql`${classesTable.grade} <= 4`));
    const [middleResult] = await db.select({ count: count() })
      .from(studentsTable)
      .leftJoin(classesTable, eq(studentsTable.classId, classesTable.id))
      .where(and(sql`${classesTable.grade} >= 5`, sql`${classesTable.grade} <= 9`));
    const [highResult] = await db.select({ count: count() })
      .from(studentsTable)
      .leftJoin(classesTable, eq(studentsTable.classId, classesTable.id))
      .where(and(sql`${classesTable.grade} >= 10`, sql`${classesTable.grade} <= 11`));
    const [pendingResult] = await db.select({ count: count() }).from(paymentsTable).where(eq(paymentsTable.status, "pending"));
    const [overdueResult] = await db.select({ count: count() }).from(paymentsTable).where(eq(paymentsTable.status, "overdue"));
    const [paidResult] = await db.select({ count: count() }).from(paymentsTable).where(eq(paymentsTable.status, "paid"));
    const [totalPaymentsResult] = await db.select({ count: count() }).from(paymentsTable);
    const revenueResult = await db.select({ total: sql<string>`COALESCE(SUM(amount), 0)` }).from(paymentsTable).where(eq(paymentsTable.status, "paid"));
    const pendingAmountResult = await db.select({ total: sql<string>`COALESCE(SUM(amount), 0)` }).from(paymentsTable).where(sql`${paymentsTable.status} IN ('pending', 'overdue')`);
    
    const today = new Date().toISOString().split("T")[0];
    const [presentResult] = await db.select({ count: count() }).from(attendanceTable).where(sql`${attendanceTable.date} = ${today} AND ${attendanceTable.status} = 'present'`);
    const [absentResult] = await db.select({ count: count() }).from(attendanceTable).where(sql`${attendanceTable.date} = ${today} AND ${attendanceTable.status} = 'absent'`);
    const [announcementsResult] = await db.select({ count: count() }).from(announcementsTable);

    res.json({
      totalStudents: studentsResult?.count ?? 0,
      totalTeachers: teachersResult?.count ?? 0,
      totalClasses: classesResult?.count ?? 0,
      elementaryStudents: elementaryResult?.count ?? 0,
      middleStudents: middleResult?.count ?? 0,
      highStudents: highResult?.count ?? 0,
      pendingPayments: (pendingResult?.count ?? 0) + (overdueResult?.count ?? 0),
      pendingAmount: parseFloat(pendingAmountResult[0]?.total ?? "0"),
      totalRevenue: parseFloat(revenueResult[0]?.total ?? "0"),
      totalPayments: totalPaymentsResult?.count ?? 0,
      paidPayments: paidResult?.count ?? 0,
      pendingOnlyPayments: pendingResult?.count ?? 0,
      overduePayments: overdueResult?.count ?? 0,
      presentToday: presentResult?.count ?? 0,
      absentToday: absentResult?.count ?? 0,
      recentAnnouncements: announcementsResult?.count ?? 0,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching dashboard stats");
    res.status(500).json({ message: "Server xatosi" });
  }
});

// Returns today's lessons and currently active lessons
// Accepts clientTime (HH:MM) and clientDay (0-6, 0=Mon) from client to handle timezone correctly
router.get("/lessons", async (req, res) => {
  try {
    const { teacherId, clientTime, clientDay } = req.query;

    const tashkent = getTashkentNow();

    // Prefer client-provided values, fall back to server Tashkent time
    let todayDayOfWeek: number | null;
    if (clientDay !== undefined && clientDay !== "") {
      const parsed = parseInt(clientDay as string);
      todayDayOfWeek = (!isNaN(parsed) && parsed >= 0 && parsed <= 5) ? parsed : null;
    } else {
      todayDayOfWeek = tashkent.dayOfWeek;
    }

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
      .orderBy(scheduleTable.startTime);

    let todayLessons = todayDayOfWeek !== null
      ? schedule.filter(s => s.dayOfWeek === todayDayOfWeek)
      : [];

    if (teacherId) {
      todayLessons = todayLessons.filter(s => s.teacherId === parseInt(teacherId as string));
    }

    // Use client time if provided, otherwise Tashkent server time
    const currentTime = (clientTime as string) || tashkent.time;

    const activeLessons = todayLessons.filter(s => s.startTime <= currentTime && currentTime <= s.endTime);

    res.json({
      todayLessons: todayLessons.map(s => ({ ...s, className: s.className ?? "", teacherName: s.teacherName ?? "" })),
      activeLessons: activeLessons.map(s => ({ ...s, className: s.className ?? "", teacherName: s.teacherName ?? "" })),
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching dashboard lessons");
    res.status(500).json({ message: "Server xatosi" });
  }
});

// Returns today's attendance detail list (present or absent students)
router.get("/today-attendance", async (req, res) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const records = await db
      .select({
        studentName: sql<string>`${studentsTable.firstName} || ' ' || ${studentsTable.lastName}`,
        className: classesTable.name,
        teacherName: sql<string>`${teachersTable.firstName} || ' ' || ${teachersTable.lastName}`,
        parentName: studentsTable.parentName,
        parentPhone: studentsTable.parentPhone,
        status: attendanceTable.status,
      })
      .from(attendanceTable)
      .leftJoin(studentsTable, eq(attendanceTable.studentId, studentsTable.id))
      .leftJoin(classesTable, eq(attendanceTable.classId, classesTable.id))
      .leftJoin(teachersTable, eq(classesTable.teacherId, teachersTable.id))
      .where(sql`${attendanceTable.date} = ${today}`)
      .orderBy(classesTable.name, sql`${studentsTable.firstName}`);
    res.json(records);
  } catch (err) {
    req.log.error({ err }, "Error fetching today attendance detail");
    res.status(500).json({ message: "Server xatosi" });
  }
});

// Returns teacher's assigned class (homeroom class)
router.get("/teacher-class", async (req, res) => {
  try {
    const { teacherId } = req.query;
    if (!teacherId) return res.json({ assignedClass: null });

    const [assignedClass] = await db
      .select({ id: classesTable.id, name: classesTable.name, grade: classesTable.grade })
      .from(classesTable)
      .where(eq(classesTable.teacherId, parseInt(teacherId as string)));

    res.json({ assignedClass: assignedClass ?? null });
  } catch (err) {
    req.log.error({ err }, "Error fetching teacher class");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
