import { auth } from "~/server/auth";
import { db } from "~/server/db";

export async function getCurrentUser() {
  const session = await auth();

  if (!session?.user) {
    return null;
  }

  // Get full user from database with company info
  const dbUser = await db.user.findUnique({
    where: { id: session.user.id },
    include: { company: true },
  });

  return dbUser;
}

export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Unauthorized");
  }
  return user;
}
