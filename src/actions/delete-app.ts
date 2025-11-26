"use server";

import { getUser } from "@/auth/stack-auth";
import { appsTable, appUsers } from "@/db/schema";
import { db } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { freestyle } from "@/lib/freestyle";

export async function deleteApp(appId: string) {
  const user = await getUser();
  
  // Get user ID (handle different user object structures)
  const userId = (user as any).userId || (user as any).id || 'local-user-1';
  console.log("🗑️ Delete app request:", { appId, userId });

  // Check if user has permission to delete this app
  const userApp = await db
    .select()
    .from(appUsers)
    .where(and(eq(appUsers.appId, appId), eq(appUsers.userId, userId)))
    .limit(1)
    .then((apps) => apps.at(0));

  if (!userApp || userApp.permissions !== "admin") {
    throw new Error("Unauthorized to delete this app");
  }

  // Get app info before deletion
  const app = await db
    .select()
    .from(appsTable)
    .where(eq(appsTable.id, appId))
    .limit(1)
    .then((apps) => apps.at(0));

  if (!app) {
    throw new Error("App not found");
  }

  console.log("🗑️ Deleting app:", { appId, gitRepo: app.gitRepo });

  // Delete from database first
  await db.delete(appsTable).where(eq(appsTable.id, appId));
  console.log("✅ Database records deleted");

  // Try to clean up remote resources (non-critical)
  if (app.gitRepo) {
    try {
      console.log("🗑️ Attempting to delete remote git repository:", app.gitRepo);
      await freestyle.deleteGitRepository({
        repoId: app.gitRepo,
      });
      console.log("✅ Remote git repository deleted successfully");
    } catch (error) {
      console.warn("⚠️ Failed to delete remote repository (non-critical):", {
        repoId: app.gitRepo,
        error: error instanceof Error ? error.message : String(error)
      });
      // We still consider the deletion successful even if remote cleanup fails
      // This is expected in local development or when external services are unavailable
    }
  }

  console.log("✅ App deletion completed");
  return { success: true };
}
