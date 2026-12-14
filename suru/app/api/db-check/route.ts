import { neon } from "@neondatabase/serverless";
import { connection } from "next/server";

export async function GET() {
  await connection();

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    return Response.json(
      { connected: false, error: "DATABASE_URL is missing." },
      { status: 500 }
    );
  }

  try {
    const sql = neon(databaseUrl);

    await sql`SELECT 1`;

    return Response.json({ connected: true });
  } catch {
    return Response.json(
      { connected: false, error: "Database connection failed." },
      { status: 503 }
    );
  }
}