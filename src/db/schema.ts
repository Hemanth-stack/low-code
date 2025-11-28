import {
  pgTable,
  text,
  timestamp,
  uuid,
  json,
  pgEnum,
} from "drizzle-orm/pg-core";
import { getDatabase } from "@/lib/database";

import type { UIMessage } from "ai";

export const db = getDatabase();

export const appsTable = pgTable("apps", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().default("Unnamed App"),
  description: text("description").notNull().default("No description"),
  gitRepo: text("git_repo").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  baseId: text("base_id").notNull().default("nextjs-dkjfgdf"),
  previewDomain: text("preview_domain").unique(),
});

export const appPermissions = pgEnum("app_user_permission", [
  "read",
  "write",
  "admin",
]);

export const appUsers = pgTable("app_users", {
  userId: text("user_id").notNull(),
  appId: uuid("app_id")
    .notNull()
    .references(() => appsTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  permissions: appPermissions("permissions"),
  sandboxId: text("sandbox_id"), // Reference to Kubernetes sandbox
  gitAccessToken: text("git_access_token"), // For git operations
  gitAccessTokenId: text("git_access_token_id"), // Token ID for revocation
});

export const messagesTable = pgTable("messages", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  appId: uuid("app_id")
    .notNull()
    .references(() => appsTable.id),
  message: json("message").notNull().$type<UIMessage>(),
});

export const appDeployments = pgTable("app_deployments", {
  appId: uuid("app_id")
    .notNull()
    .references(() => appsTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  deploymentId: text("deployment_id").notNull(),
  commit: text("commit").notNull(), // sha of the commit
});

export const sandboxStatus = pgEnum("sandbox_status", [
  "creating",
  "ready",
  "error",
  "stopping",
  "stopped",
]);

export const sandboxesTable = pgTable("sandboxes", {
  id: text("id").primaryKey(), // Kubernetes sandbox ID
  userId: text("user_id").notNull(),
  appId: uuid("app_id")
    .notNull()
    .references(() => appsTable.id, { onDelete: "cascade" }),
  repoUrl: text("repo_url").notNull(),
  namespace: text("namespace").notNull(),
  url: text("url"),
  mcpUrl: text("mcp_url"),
  status: sandboxStatus("status").notNull().default("creating"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
