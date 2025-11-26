// Simple local authentication bypass for development
import { cookies } from 'next/headers';
import { freestyle } from '@/lib/freestyle';

export interface LocalUser {
  id: string;
  userId?: string;  // For compatibility with existing code
  email: string;
  name: string;
  freestyleIdentity?: string;
  serverMetadata?: {
    freestyleIdentity?: string;
  };
}

let cachedFreestyleIdentity: string | null = null;

export async function getUser(): Promise<LocalUser> {
  // For local development, return a default user with proper freestyle identity
  if (process.env.AUTH_DISABLED === 'true') {
    // Create or get cached freestyle identity for local development
    if (!cachedFreestyleIdentity) {
      try {
        const gitIdentity = await freestyle.createGitIdentity();
        cachedFreestyleIdentity = gitIdentity.id || 'local-fallback-identity';
        console.log('Created local freestyle identity:', cachedFreestyleIdentity);
      } catch (error) {
        console.error('Failed to create freestyle identity:', error);
        // Fallback to a mock identity for local development
        cachedFreestyleIdentity = 'local-freestyle-identity-' + Date.now();
      }
    }

    return {
      id: 'local-user-1',
      userId: 'local-user-1',  // For compatibility
      email: 'user@adorable.local',
      name: 'Local Developer',
      freestyleIdentity: cachedFreestyleIdentity || undefined,
      serverMetadata: {
        freestyleIdentity: cachedFreestyleIdentity || undefined,
      },
    };
  }

  // TODO: Implement actual authentication when not in local mode
  throw new Error("Authentication not configured");
}

export async function getServerSession() {
  if (process.env.AUTH_DISABLED === 'true') {
    return {
      user: await getUser(),
    };
  }
  
  return null;
}

// Export for compatibility with existing code
export { getUser as default };
