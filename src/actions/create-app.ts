"use server";

import { getUser } from "@/auth/stack-auth";
import { appsTable, appUsers } from "@/db/schema";
import { db } from "@/db/schema";
import { freestyle } from "@/lib/freestyle";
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
      freestyleIdentity: (user as any).freestyleIdentity 
    });

    if (!templates[templateId]) {
      const availableTemplates = Object.keys(templates).join(", ");
      console.error(`❌ Template ${templateId} not found. Available: ${availableTemplates}`);
      throw new Error(
        `Template ${templateId} not found. Available templates: ${availableTemplates}`
      );
    }

    // Handle freestyle identity for local development
    let freestyleIdentity = (user as any).freestyleIdentity;
    if (!freestyleIdentity && (user as any).serverMetadata) {
      freestyleIdentity = (user as any).serverMetadata.freestyleIdentity;
    }
    
    if (!freestyleIdentity) {
      if (process.env.AUTH_DISABLED === 'true') {
        // For local development, create a freestyle identity if needed
        try {
          const gitIdentity = await freestyle.createGitIdentity();
          freestyleIdentity = gitIdentity.id;
          console.log('✅ Created freestyle identity for local dev:', freestyleIdentity);
        } catch (error) {
          console.error('❌ Failed to create freestyle identity:', error);
          throw new Error('Failed to create freestyle identity for local development');
        }
      } else {
        console.error('❌ No freestyle identity found');
        throw new Error('User freestyle identity not found');
      }
    }

    // Get user ID (handle different user object structures)
    const userId = (user as any).userId || (user as any).id || 'local-user-1';
    console.log("👤 Using userId:", userId);

    startTimer("git", appId);
    const repo = await freestyle.createGitRepository({
      name: "Unnamed App",
      public: true,
      source: {
        type: "git",
        url: templates[templateId].repo,
      },
    });
    
    await freestyle.grantGitPermission({
      identityId: freestyleIdentity,
      repoId: repo.repoId,
      permission: "write",
    });

    const token = await freestyle.createGitAccessToken({
      identityId: freestyleIdentity,
    });

    endTimer("git");
    console.log("✅ Git repository created:", repo.repoId);

    startTimer("dev server", appId);
    const { mcpEphemeralUrl, fs } = await freestyle.requestDevServer({
      repoId: repo.repoId,
    });
    endTimer("dev server");
    console.log("✅ Dev server created");

    startTimer("database: create app", appId);
    const app = await db.transaction(async (tx) => {
      const appInsertion = await tx
        .insert(appsTable)
        .values({
          gitRepo: repo.repoId,
          name: initialMessage || "Unnamed App",
        })
        .returning();

      await tx
        .insert(appUsers)
        .values({
          appId: appInsertion[0].id,
          userId: userId,
          permissions: "admin",
          freestyleAccessToken: token.token,
          freestyleAccessTokenId: token.id,
          freestyleIdentity: freestyleIdentity,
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
        // Send the initial message using the same infrastructure as the chat API
        await sendMessageWithStreaming(builderAgent, app.id, mcpEphemeralUrl, fs, {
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
