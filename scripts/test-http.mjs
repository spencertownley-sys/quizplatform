// Runs src/test/public-pages.http.test.ts against the production build (`npm run build` first).
// Needs a throwaway Postgres in TEST_DATABASE_URL: it is migrated and its data wiped.
//   TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/quizplatform_test npm run test:http
import { spawn } from "node:child_process";
import postgres from "postgres";

const db = process.env.TEST_DATABASE_URL;
if (!db) {
  console.error("Set TEST_DATABASE_URL to a throwaway Postgres database (it gets wiped).");
  process.exit(1);
}
const port = process.env.TEST_PORT ?? "3999";
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  NODE_ENV: "production",
  DATABASE_URL: db,
  APP_SECRET: process.env.APP_SECRET ?? "test-only-secret-0123456789abcdef0123456789",
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
  CLERK_SECRET_KEY: "",
  STRIPE_SECRET_KEY: "",
  RESEND_API_KEY: "",
};

const run = (cmd, args, extra = {}) =>
  new Promise((resolve) => spawn(cmd, args, { stdio: "inherit", env: { ...env, ...extra } }).on("exit", (code) => resolve(code ?? 1)));

if ((await run("node", ["scripts/migrate.mjs"])) !== 0) process.exit(1);
const sql = postgres(db, { max: 1, onnotice: () => {} });
await sql`truncate reviews, purchases, comparisons, attempts, guest_sessions, subscriptions, emails, funnel_daily, rate_limits, quiz_overrides restart identity cascade`;
// One published quiz so its result page shows the real options.
await sql`insert into quiz_overrides (slug, status) values ('big-five-personality-test', 'live')`;
await sql.end();

const server = spawn("npx", ["next", "start", "-p", port, "-H", "127.0.0.1"], { stdio: ["ignore", "inherit", "inherit"], env, detached: true });
const stop = () => {
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {}
};
process.on("exit", stop);

let up = false;
for (let i = 0; i < 60 && !up; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  up = await fetch(`${base}/robots.txt`).then((r) => r.ok, () => false);
}
if (!up) {
  console.error("Server didn't start.");
  stop();
  process.exit(1);
}

const code = await run("npx", ["vitest", "run", "src/test/public-pages.http.test.ts"], { TEST_BASE_URL: base, TEST_DATABASE_URL: db });
stop();
process.exit(code);
