"use server";

import { getUser } from "@/auth/stack-auth";
import { appsTable, appUsers } from "@/db/schema";
import { db } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sandbox } from "@/lib/kubernetes-sandbox";
import { templates } from "@/lib/templates";
import { memory, builderAgent } from "@/mastra/agents/builder";
import { sendMessageWithStreaming } from "@/lib/internal/stream-manager";
import { startTimer, endTimer } from "@/lib/timing";
import { nanoid } from "nanoid";
import { randomUUID } from "crypto";

export async function createApp({
  initialMessage,
  templateId,
}: {
  initialMessage?: string;
  templateId: string;
}) {
  const appId = nanoid(6);
  console.log("🚀 Starting app creation with appId:", appId);
  
  // Variables to track cleanup
  let sandboxInfo: any = null;
  let app: any = null;
  
  try {
    startTimer("get user", appId);
    const user = await getUser();
    endTimer("get user");

    console.log("🔍 User details:", { 
      userId: (user as any).userId || (user as any).id,
    });

    if (!templates[templateId]) {
      const availableTemplates = Object.keys(templates).join(", ");
      console.error(`❌ Template ${templateId} not found. Available: ${availableTemplates}`);
      throw new Error(
        `Template ${templateId} not found. Available templates: ${availableTemplates}`
      );
    }

    // Get user ID (handle different user object structures)
    const userId = (user as any).userId || (user as any).id || 'local-user-1';
    console.log("👤 Using userId:", userId);

    startTimer("database: create app", appId);
    // Create app in database FIRST to ensure we have a proper record
    app = await db.transaction(async (tx) => {
      const appInsertion = await tx
        .insert(appsTable)
        .values({
          gitRepo: `template-${templateId}-${appId}`, // Temporary reference until sandbox is created
          name: initialMessage || "Unnamed App",
        })
        .returning();

      await tx
        .insert(appUsers)
        .values({
          appId: appInsertion[0].id,
          userId: userId,
          permissions: "admin",
          sandboxId: null, // Will be updated after sandbox creation
          gitAccessToken: null,
          gitAccessTokenId: null,
        })
        .returning();

      console.log("✅ Database records created for app:", appInsertion[0].id);
      return appInsertion[0];
    });
    endTimer("database: create app");

    startTimer("create sandbox", appId);
    // Now create sandbox with proper error handling
    try {
      sandboxInfo = await sandbox.createSandbox({
        repoUrl: templates[templateId].repo,
        userId: userId,
        appId: app.id, // Use the actual app ID from database
        name: app.name,
      });
      
      // Update database with sandbox information
      await db.transaction(async (tx) => {
        await tx
          .update(appsTable)
          .set({
            gitRepo: `sandbox-${sandboxInfo.id}`,
          })
          .where(eq(appsTable.id, app.id));

        await tx
          .update(appUsers)
          .set({
            sandboxId: sandboxInfo.id,
            gitAccessToken: `sandbox-token-${sandboxInfo.id}`,
            gitAccessTokenId: `sandbox-token-id-${sandboxInfo.id}`,
          })
          .where(eq(appUsers.appId, app.id));
      });
      
      console.log("✅ Sandbox created and linked:", sandboxInfo.id);
    } catch (sandboxError) {
      console.error("❌ Sandbox creation failed:", sandboxError);
      // Cleanup database record since sandbox failed
      await db.delete(appsTable).where(eq(appsTable.id, app.id));
      throw new Error(`Failed to create development environment: ${sandboxError instanceof Error ? sandboxError.message : 'Unknown error'}`);
    }
    endTimer("create sandbox");

    startTimer("mastra: create thread", appId);
    await memory.createThread({
      threadId: app.id,
      resourceId: app.id,
    });
    endTimer("mastra: create thread");
    console.log("✅ Memory thread created");

    if (initialMessage) {
      startTimer("send initial message", appId);

      try {
        // Create a mock filesystem interface that matches SandboxFilesystem
        const mockFs = {
          readFile: async (path: string) => '',
          writeFile: async (path: string, content: string) => {},
          readdir: async (path: string) => [],
          mkdir: async (path: string) => {},
          rmdir: async (path: string) => {},
          exists: async (path: string) => false,
          stat: async (path: string) => ({ isDirectory: false, isFile: false }),
          deleteFile: async (path: string) => {},
        };

        // Send the initial message using the sandbox MCP URL
        await sendMessageWithStreaming(builderAgent, app.id, sandboxInfo.mcpUrl, mockFs, {
          id: randomUUID(),
          parts: [
            {
              text: initialMessage,
              type: "text",
            },
          ],
          role: "user",
        });
        console.log("✅ Initial message sent");
      } catch (error) {
        console.error("⚠️ Failed to send initial message (non-critical):", error);
        // Don't fail the entire app creation if message sending fails
      }

      endTimer("send initial message");
    }

    console.log("✅ App creation completed successfully:", app.id);
    return app;
    
  } catch (error) {
    console.error("❌ App creation failed:", error);
    
    // Cleanup on failure
    if (sandboxInfo && sandboxInfo.id) {
      try {
        console.log("🧹 Cleaning up sandbox due to failure:", sandboxInfo.id);
        await sandbox.deleteSandbox(sandboxInfo.id);
      } catch (cleanupError) {
        console.error("⚠️ Failed to cleanup sandbox:", cleanupError);
      }
    }
    
    if (app && app.id) {
      try {
        console.log("🧹 Cleaning up database records due to failure:", app.id);
        await db.delete(appsTable).where(eq(appsTable.id, app.id));
      } catch (cleanupError) {
        console.error("⚠️ Failed to cleanup database:", cleanupError);
      }
    }
    
    throw error;
  }
}
