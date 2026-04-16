import { Router } from "express";
import { db } from "@workspace/db";
import { scheduleTable, classesTable, teachersTable, attendanceTable, studentsTable } from "@workspace/db";
import { eq, sql, and } from "drizzle-orm";

const router = Router();

// Always uses Tashkent time (UTC+5) unless client provides explicit time
function getTashkentNow() {
  const now = new Date();
  const tashkent = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const hh = String(tashkent.getUTCHours()).padStart(2, "0");
  const mm = String(tashkent.getUTCMinutes()).padStart(2, "0");
  const time = `${hh}:${mm}`;
  const jsDay = tashkent.getUTCDay(); // 0=Sun
  const dayOfWeek = jsDay === 0 ? null : jsDay - 1; // 0=Mon..5=Sat
  const date = `${tashkent.getUTCFullYear()}-${String(tashkent.getUTCMonth() + 1).padStart(2, "0")}-${String(tashkent.getUTCDate()).padStart(2, "0")}`;
  return { time, dayOfWeek, date };
}

router.get("/missed-attendance", async (req, res) => {
  try {
    const { teacherId, clientTime, clientDay, clientDate } = req.query;

    const tashkent = getTashkentNow();

    // Prefer client-provided values, fall back to server Tashkent time
    const currentTime = (clientTime as string) || tashkent.time;
    const today = (clientDate as string) || tashkent.date;

    let todayDayOfWeek: number | null;
    if (clientDay !== undefined && clientDay !== "") {
      const parsed = parseInt(clientDay as string);
      todayDayOfWeek = (!isNaN(parsed) && parsed >= 0 && parsed <= 5) ? parsed : null;
    } else {
      todayDayOfWeek = tashkent.dayOfWeek;
    }

    if (todayDayOfWeek === null) {
      return res.json({ alerts: [] });
    }

    const schedule = await db
      .select({
        id: scheduleTable.id,
        classId: scheduleTable.classId,
        className: classesTable.name,
        subject: scheduleTable.subject,
        teacherId: scheduleTable.teacherId,
        teacherFirstName: teachersTable.firstName,
        teacherLastName: teachersTable.lastName,
        startTime: scheduleTable.startTime,
        endTime: scheduleTable.endTime,
      })
      .from(scheduleTable)
      .leftJoin(classesTable, eq(scheduleTable.classId, classesTable.id))
      .leftJoin(teachersTable, eq(scheduleTable.teacherId, teachersTable.id))
      .where(eq(scheduleTable.dayOfWeek, todayDayOfWeek));

    // Lessons that have fully ended
    const endedLessons = schedule.filter(s => s.endTime <= currentTime);

    const filtered = teacherId
      ? endedLessons.filter(s => s.teacherId === parseInt(teacherId as string))
      : endedLessons;

    if (filtered.length === 0) {
      return res.json({ alerts: [] });
    }

    const alerts: Array<{
      scheduleId: number; classId: number; className: string; subject: string;
      teacherId: number; teacherName: string; startTime: string; endTime: string;
      date: string; type: "attendance"; message: string;
    }> = [];

    for (const lesson of filtered) {
      if (!lesson.classId || !lesson.teacherId) continue;

      const [studentCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(studentsTable)
        .where(eq(studentsTable.classId, lesson.classId));

      // If class has no students, no attendance needed
      if (!studentCount || studentCount.count === 0) continue;

      const [attendanceCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(attendanceTable)
        .where(and(
          eq(attendanceTable.classId, lesson.classId),
          sql`${attendanceTable.date} = ${today}`
        ));

      const teacherName = `${lesson.teacherFirstName ?? ""} ${lesson.teacherLastName ?? ""}`.trim();

      if (!attendanceCount || attendanceCount.count < studentCount.count) {
        alerts.push({
          scheduleId: lesson.id,
          classId: lesson.classId,
          className: lesson.className ?? "",
          subject: lesson.subject,
          teacherId: lesson.teacherId,
          teacherName,
          startTime: lesson.startTime,
          endTime: lesson.endTime,
          date: today,
          type: "attendance",
          message: `${lesson.className ?? ""} sinfida ${lesson.subject} darsi (${lesson.startTime}–${lesson.endTime}) uchun davomat belgilanmagan`,
        });
      }
    }

    res.json({ alerts });
  } catch (err) {
    req.log.error({ err }, "Error fetching missed attendance notifications");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
