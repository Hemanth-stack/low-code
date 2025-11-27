"use server";

import { getUser } from "@/auth/stack-auth";
import { appsTable, appUsers } from "@/db/schema";
import { db } from "@/db/schema";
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

    startTimer("create sandbox", appId);
    // Create sandbox using Kubernetes
    const sandboxInfo = await sandbox.createSandbox({
      repoUrl: templates[templateId].repo,
      userId: userId,
      appId: appId,
      name: initialMessage || "Unnamed App",
    });
    endTimer("create sandbox");
    console.log("✅ Sandbox created:", sandboxInfo.id);

    startTimer("database: create app", appId);
    const app = await db.transaction(async (tx) => {
      const appInsertion = await tx
        .insert(appsTable)
        .values({
          gitRepo: `sandbox-${sandboxInfo.id}`, // Reference to sandbox instead of freestyle repo
          name: initialMessage || "Unnamed App",
        })
        .returning();

      await tx
        .insert(appUsers)
        .values({
          appId: appInsertion[0].id,
          userId: userId,
          permissions: "admin",
          sandboxId: sandboxInfo.id,
          gitAccessToken: `sandbox-token-${sandboxInfo.id}`,
          gitAccessTokenId: `sandbox-token-id-${sandboxInfo.id}`,
        })
        .returning();

      console.log("✅ Database records created for app:", appInsertion[0].id);
      return appInsertion[0];
    });
    endTimer("database: create app");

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
        // Create a mock filesystem interface that matches FreestyleDevServerFilesystem
        const mockFs = {
          readFile: async (path: string) => '',
          writeFile: async (path: string, content: string) => {},
          readdir: async (path: string) => [],
          mkdir: async (path: string) => {},
          rmdir: async (path: string) => {},
          exists: async (path: string) => false,
          stat: async (path: string) => ({ isFile: () => false, isDirectory: () => false }),
        } as any;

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
    throw error;
  }
}
