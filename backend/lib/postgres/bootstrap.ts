import type { RowDataPacket } from "./types";
import { getPostgresPool } from "./pool";

declare global {
  // eslint-disable-next-line no-var
  var __youamyDbInitPromise: Promise<void> | undefined;
}

export async function ensureDatabaseReady() {
  const pool = getPostgresPool();
  if (!global.__youamyDbInitPromise) {
    global.__youamyDbInitPromise = (async () => {
      await pool.query("SELECT 1 FROM yel.admin_users LIMIT 1");
      const { rows } = await global.__youamyPostgresPool!.query<RowDataPacket>(
        "SELECT id FROM yel.admin_users LIMIT 1",
      );
      if (rows.length === 0) {
        throw new Error(
          "No staff account exists. Run `npm run admin:bootstrap` with Supabase Auth and database credentials before starting the staff workspace.",
        );
      }
    })().catch((error) => {
      global.__youamyDbInitPromise = undefined;
      throw error;
    });
  }
  await global.__youamyDbInitPromise;
  return pool;
}
