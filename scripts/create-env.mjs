// Creates the .env files that are missing, with random secrets. Never changes existing ones.
import crypto from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const random = () => crypto.randomBytes(32).toString("hex");

for (const [example, target] of [
  [".env.example", ".env"],
  ["backend/.env.example", "backend/.env"],
  ["frontend/.env.example", "frontend/.env.local"],
]) {
  if (existsSync(new URL(target, root))) {
    console.log(`Kept the existing ${target}`);
    continue;
  }
  const text = readFileSync(new URL(example, root), "utf8").replace(
    /^(POSTGRES_PASSWORD|JWT_SECRET|ENCRYPTION_KEY)=\r?$/gm,
    (_line, name) => `${name}=${random()}`,
  );
  writeFileSync(new URL(target, root), text, { mode: 0o600 });
  console.log(`Created ${target}`);
}
