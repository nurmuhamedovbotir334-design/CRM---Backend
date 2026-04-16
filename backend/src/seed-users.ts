import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import bcrypt from "bcryptjs";

async function seedUsers() {
  const adminHash = await bcrypt.hash("admin123", 10);
  const managerHash = await bcrypt.hash("manager123", 10);

  await db.insert(usersTable).values([
    { username: "admin", passwordHash: adminHash, name: "Administrator", role: "admin" },
    { username: "manager", passwordHash: managerHash, name: "Abdullayev Sherzod", role: "manager" },
  ]).onConflictDoUpdate({
    target: usersTable.username,
    set: {
      passwordHash: adminHash,
      name: "Administrator",
      role: "admin",
    },
  });

  console.log("✅ Admin va Manager foydalanuvchilar yaratildi!");
  process.exit(0);
}

seedUsers().catch(err => {
  console.error(err);
  process.exit(1);
});
