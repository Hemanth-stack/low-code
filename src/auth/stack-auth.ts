import "server-only";

import { StackServerApp } from "@stackframe/stack";
import { freestyle } from "@/lib/freestyle";
import { getUser as getLocalUser } from "./local-auth";

export const stackServerApp = new StackServerApp({
  tokenStore: "nextjs-cookie",
});

export async function getUser() {
  // Use local auth bypass during development
  if (process.env.AUTH_DISABLED === 'true' || process.env.NODE_ENV === 'development') {
    return getLocalUser();
  }

  const user = await stackServerApp.getUser();

  if (!user) {
    throw new Error("User not found");
  }

  if (!user?.serverMetadata?.freestyleIdentity) {
    const gitIdentity = await freestyle.createGitIdentity();

    await user.update({
      serverMetadata: {
        freestyleIdentity: gitIdentity.id,
      },
    });

    user.serverMetadata.freestyleIdentity = gitIdentity.id;
  }

  return {
    userId: user.id,
    freestyleIdentity: user.serverMetadata.freestyleIdentity,
  };
}
