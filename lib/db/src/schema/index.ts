import { pgTable, serial, text, integer, numeric, timestamp, date, boolean, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull().default("manager"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ id: true, createdAt: true });
export type User = typeof usersTable.$inferSelect;

export const classesTable = pgTable("classes", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  grade: integer("grade").notNull(),
  teacherId: integer("teacher_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const teachersTable = pgTable("teachers", {
  id: serial("id").primaryKey(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  subject: text("subject").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  photoUrl: text("photo_url"),
  userId: integer("user_id"),
  teacherCredential: text("teacher_credential"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const studentsTable = pgTable("students", {
  id: serial("id").primaryKey(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  birthDate: date("birth_date").notNull(),
  classId: integer("class_id").notNull(),
  parentName: text("parent_name").notNull(),
  parentPhone: text("parent_phone").notNull(),
  address: text("address").notNull(),
  photoUrl: text("photo_url"),
  userId: integer("user_id"),
  parentUserId: integer("parent_user_id"),
  studentCredential: text("student_credential"),
  parentCredential: text("parent_credential"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const gradesTable = pgTable("grades", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  subject: text("subject").notNull(),
  score: numeric("score", { precision: 5, scale: 2 }).notNull(),
  maxScore: numeric("max_score", { precision: 5, scale: 2 }).notNull(),
  type: text("type").notNull(),
  date: date("date").notNull(),
  teacherId: integer("teacher_id").notNull(),
  comment: text("comment"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const attendanceTable = pgTable("attendance", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  classId: integer("class_id").notNull(),
  date: date("date").notNull(),
  status: text("status").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => ({
  uniqueStudentClassDate: unique("attendance_student_class_date_unique").on(t.studentId, t.classId, t.date),
}));

export const paymentsTable = pgTable("payments", {
  id: serial("id").primaryKey(),
  studentId: integer("student_id").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  month: text("month").notNull(),
  status: text("status").notNull().default("pending"),
  paidDate: date("paid_date"),
  dueDate: date("due_date").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const roomsTable = pgTable("rooms", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const scheduleTable = pgTable("schedule", {
  id: serial("id").primaryKey(),
  classId: integer("class_id").notNull(),
  subject: text("subject").notNull(),
  teacherId: integer("teacher_id").notNull(),
  dayOfWeek: integer("day_of_week").notNull(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  room: text("room"),
});

export const announcementsTable = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  authorName: text("author_name").notNull(),
  targetAudience: text("target_audience").notNull().default("all"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const menuTable = pgTable("menu", {
  id: serial("id").primaryKey(),
  dayOfWeek: integer("day_of_week").notNull(),
  mealType: text("meal_type").notNull(),
  description: text("description").notNull(),
  week: text("week").notNull(),
});

export const insertClassSchema = createInsertSchema(classesTable).omit({ id: true, createdAt: true });
export const insertTeacherSchema = createInsertSchema(teachersTable).omit({ id: true, createdAt: true });
export const insertStudentSchema = createInsertSchema(studentsTable).omit({ id: true, createdAt: true });
export const insertGradeSchema = createInsertSchema(gradesTable).omit({ id: true, createdAt: true });
export const insertAttendanceSchema = createInsertSchema(attendanceTable).omit({ id: true, createdAt: true });
export const insertPaymentSchema = createInsertSchema(paymentsTable).omit({ id: true, createdAt: true });
export const insertRoomSchema = createInsertSchema(roomsTable).omit({ id: true, createdAt: true });
export const insertScheduleSchema = createInsertSchema(scheduleTable).omit({ id: true });
export const insertAnnouncementSchema = createInsertSchema(announcementsTable).omit({ id: true, createdAt: true });
export const insertMenuSchema = createInsertSchema(menuTable).omit({ id: true });

export type Class = typeof classesTable.$inferSelect;
export type Teacher = typeof teachersTable.$inferSelect;
export type Student = typeof studentsTable.$inferSelect;
export type Grade = typeof gradesTable.$inferSelect;
export type Attendance = typeof attendanceTable.$inferSelect;
export type Payment = typeof paymentsTable.$inferSelect;
export type Schedule = typeof scheduleTable.$inferSelect;
export type Announcement = typeof announcementsTable.$inferSelect;
export type MenuItem = typeof menuTable.$inferSelect;
export type Room = typeof roomsTable.$inferSelect;

export const storiesTable = pgTable("stories", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  authorName: text("author_name").notNull(),
  authorRole: text("author_role").notNull(),
  videoUrl: text("video_url").notNull(),
  thumbnailUrl: text("thumbnail_url"),
  caption: text("caption"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

export type Story = typeof storiesTable.$inferSelect;
