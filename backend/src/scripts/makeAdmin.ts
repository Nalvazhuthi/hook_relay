import pg from "pg";

// Usage: npm run make-admin -- person@example.com
const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- person@example.com");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const { rowCount } = await client.query(
    "UPDATE users SET role = 'admin', updated_at = NOW() WHERE email = $1",
    [email],
  );
  if (rowCount) {
    console.log(`${email} is now an admin. Reload the dashboard to see the Admin link.`);
  } else {
    console.error(`No account uses ${email}. Sign up first, then run this again.`);
    process.exitCode = 1;
  }
} finally {
  await client.end();
}
