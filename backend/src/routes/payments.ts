import { Router } from "express";
import { db } from "@workspace/db";
import { paymentsTable, studentsTable, classesTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const { studentId, status } = req.query;

    const payments = await db
      .select({
        id: paymentsTable.id,
        studentId: paymentsTable.studentId,
        studentName: sql<string>`${studentsTable.firstName} || ' ' || ${studentsTable.lastName}`,
        className: classesTable.name,
        amount: paymentsTable.amount,
        month: paymentsTable.month,
        status: paymentsTable.status,
        paidDate: paymentsTable.paidDate,
        dueDate: paymentsTable.dueDate,
        createdAt: paymentsTable.createdAt,
      })
      .from(paymentsTable)
      .leftJoin(studentsTable, eq(paymentsTable.studentId, studentsTable.id))
      .leftJoin(classesTable, eq(studentsTable.classId, classesTable.id))
      .orderBy(paymentsTable.dueDate);

    let filtered = payments;
    if (studentId) {
      filtered = filtered.filter(p => p.studentId === parseInt(studentId as string));
    }
    if (status) {
      filtered = filtered.filter(p => p.status === status);
    }

    res.json(filtered.map(p => ({ ...p, className: p.className ?? "" })));
  } catch (err) {
    req.log.error({ err }, "Error fetching payments");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { studentId, amount, month, dueDate, status } = req.body;
    const [payment] = await db.insert(paymentsTable).values({
      studentId, amount: amount.toString(), month, dueDate, status: status || "pending"
    }).returning();

    const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, studentId));
    const [cls] = student ? await db.select().from(classesTable).where(eq(classesTable.id, student.classId)) : [null];
    
    res.status(201).json({
      ...payment,
      studentName: student ? `${student.firstName} ${student.lastName}` : "",
      className: cls?.name ?? "",
    });
  } catch (err) {
    req.log.error({ err }, "Error creating payment");
    res.status(500).json({ message: "Server xatosi" });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { status, paidDate, amount } = req.body;
    
    const updateData: Record<string, unknown> = { status };
    if (paidDate !== undefined) updateData.paidDate = paidDate;
    if (amount !== undefined) updateData.amount = amount.toString();

    const [payment] = await db.update(paymentsTable)
      .set(updateData as Partial<typeof paymentsTable.$inferInsert>)
      .where(eq(paymentsTable.id, id))
      .returning();

    if (!payment) return res.status(404).json({ message: "To'lov topilmadi" });

    const [student] = await db.select().from(studentsTable).where(eq(studentsTable.id, payment.studentId));
    const [cls] = student ? await db.select().from(classesTable).where(eq(classesTable.id, student.classId)) : [null];
    
    res.json({
      ...payment,
      studentName: student ? `${student.firstName} ${student.lastName}` : "",
      className: cls?.name ?? "",
    });
  } catch (err) {
    req.log.error({ err }, "Error updating payment");
    res.status(500).json({ message: "Server xatosi" });
  }
});

export default router;
