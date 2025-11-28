"use server";

import { getUser } from "@/auth/stack-auth";
import { appDeployments, appsTable, appUsers } from "@/db/schema";
import { db } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  adjectives,
  animals,
  uniqueNamesGenerator,
} from "unique-names-generator";

export async function publishApp({ appId }: { appId: string }) {
  const user = await getUser();

  if (!user) {
    throw new Error("User not found");
  }

  const app = await db
    .select({
      app: appsTable,
      users: sql<
        Array<{
          userId: string;
        }>
      >`json_agg(${appUsers})`.as("users"),
    })
    .from(appsTable)
    .where(eq(appsTable.id, appId))
    .leftJoin(appUsers, eq(appUsers.appId, appsTable.id))
    .groupBy(appsTable.id)
    .limit(1)
    .then((res) => res.at(0));

  if (!app) {
    throw new Error("App not found");
  }

  if (!app.users) {
    throw new Error("No users found for this app");
  }

  if (!app.users.some((appUser) => appUser.userId === user.userId)) {
    throw new Error("User does not have permission to publish this app");
  }

  if (!process.env.PREVIEW_DOMAIN) {
    throw new Error("Preview domain is not configured");
  }

  let previewDomain = app.app.previewDomain;
  if (app.app.previewDomain === null) {
    const domainPrefix = uniqueNamesGenerator({
      dictionaries: [adjectives, animals],
      separator: "",
      length: 2,
    });
    const domain = `${domainPrefix}.${process.env.PREVIEW_DOMAIN}`;

    console.log("Generated domain:", domain);

    await db
      .update(appsTable)
      .set({ previewDomain: domain })
      .where(eq(appsTable.id, appId))
      .execute();

    previewDomain = domain;
  }

  if (!previewDomain) {
    throw new Error("Preview domain is not set. This should not happen.");
  }

  // Deploy to Kubernetes using our own infrastructure
  try {
    // Create a production deployment using Kubernetes
    const deployment = await deployToKubernetes({
      appId: app.app.id,
      gitRepo: app.app.gitRepo,
      domain: previewDomain,
    });

    if (!deployment.success) {
      console.error("Deployment failed:", deployment.error);
      throw new Error("Deployment failed");
    }

    // Record the deployment
    db.insert(appDeployments).values({
      appId: app.app.id,
      deploymentId: deployment.deploymentId,
      commit: "latest",
    });

    return true;
  } catch (error) {
    console.error("Failed to publish app:", error);
    throw new Error(`Failed to publish app: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Internal function to deploy apps to Kubernetes
async function deployToKubernetes({
  appId,
  gitRepo,
  domain,
}: {
  appId: string;
  gitRepo: string;
  domain: string;
}) {
  try {
    // In a full implementation, this would:
    // 1. Build the application from the git repository
    // 2. Create a Kubernetes deployment with the built image
    // 3. Set up an Ingress rule for the custom domain
    // 4. Configure TLS certificates
    
    const deploymentId = `deploy-${Date.now()}-${appId}`;
    
    console.log(`Deploying app ${appId} to domain ${domain} with deployment ID ${deploymentId}`);
    
    // For now, simulate a successful deployment
    // In production, you would use the Kubernetes API to create actual resources
    
    return {
      success: true,
      deploymentId,
      url: `https://${domain}`,
    };
  } catch (error) {
    console.error("Kubernetes deployment failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
