// Server-side admin role assignment. Run by an operator with the service-role key:
//   node scripts/make-admin.mjs someone@example.com           (grant)
//   node scripts/make-admin.mjs someone@example.com --revoke  (revoke)
// There is intentionally no UI or API for this: users can never change their own role.
import { adminClient } from "./env.mjs";

const email = process.argv[2]?.trim().toLowerCase();
const revoke = process.argv.includes("--revoke");
if (!email || !email.includes("@")) {
  console.error("Usage: node scripts/make-admin.mjs <email> [--revoke]");
  process.exit(1);
}
const db = adminClient();
let user = null;
for (let page = 1; !user; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  user = data.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (data.users.length < 1000) break;
}
if (!user) {
  console.error(`No account found for ${email}. The person must sign up and verify their email first.`);
  process.exit(1);
}
if (!user.email_confirmed_at) {
  console.error("That account has not verified its email yet.");
  process.exit(1);
}
const role = revoke ? "student" : "admin";
const { error } = await db.from("profiles").update({ role }).eq("id", user.id);
if (error) throw error;
await db.from("admin_audit_log").insert({ actor_id: null, action: revoke ? "role.revoke_admin" : "role.grant_admin", target: user.id, details: { via: "cli", email } });
console.log(`${email} is now ${role === "admin" ? "an administrator" : "a student"}.`);
