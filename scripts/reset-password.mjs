// Recovery for a forgotten password (mainly the owner's, since the owner can
// reset the manager from the dashboard). Runs against the database in .env
// (DATABASE_URL) and signs that account out on every device.
//
//   npm run reset-password                       list accounts
//   npm run reset-password -- <username> <new-password>
import "dotenv/config";
import bcrypt from "bcryptjs";
import postgres from "postgres";

const [username, newPassword] = process.argv.slice(2);
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is missing (copy .env.example to .env).");
  process.exit(1);
}
const sql = postgres(url, { ssl: "require", prepare: false, max: 1, onnotice: () => {} });

try {
  if (!username) {
    const users = await sql`select username, name, role from users order by id`;
    console.log("Accounts:");
    for (const u of users) console.log(`  ${u.username}  (${u.name ?? "-"}, ${u.role})`);
    console.log("\nUsage: npm run reset-password -- <username> <new-password>");
  } else {
    if (!newPassword || newPassword.length < 8) {
      console.error("New password must be at least 8 characters.");
      process.exitCode = 1;
    } else {
      const hash = await bcrypt.hash(newPassword, 10);
      const rows = await sql`
        update users
        set password_hash = ${hash}, token_version = token_version + 1
        where username = ${username.trim().toLowerCase()}
        returning username, role`;
      if (rows.length === 0) {
        console.error(`No account with username "${username}".`);
        process.exitCode = 1;
      } else {
        console.log(`Password reset for "${rows[0].username}" (${rows[0].role}). Signed out everywhere.`);
      }
    }
  }
} finally {
  await sql.end();
}
