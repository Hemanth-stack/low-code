/**
 * Console Timing Utilities
 * 
 * Provides unique timer labels to avoid conflicts and proper cleanup.
 */

const activeTimers = new Map<string, string>();

export function startTimer(label: string, id?: string): string {
  const uniqueLabel = id ? `${label}-${id}` : `${label}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  // Clean up any existing timer with the same label
  if (activeTimers.has(label)) {
    const oldLabel = activeTimers.get(label)!;
    try {
      console.timeEnd(oldLabel);
    } catch (e) {
      // Timer might not exist, ignore
    }
  }
  
  activeTimers.set(label, uniqueLabel);
  console.time(uniqueLabel);
  return uniqueLabel;
}

export function endTimer(label: string): void {
  const uniqueLabel = activeTimers.get(label);
  if (uniqueLabel) {
    try {
      console.timeEnd(uniqueLabel);
      activeTimers.delete(label);
    } catch (e) {
      console.warn(`Timer "${uniqueLabel}" was not found or already ended`);
      activeTimers.delete(label);
    }
  } else {
    console.warn(`No active timer found for label "${label}"`);
  }
}

export function cleanupTimers(): void {
  for (const [label, uniqueLabel] of activeTimers.entries()) {
    try {
      console.timeEnd(uniqueLabel);
    } catch (e) {
      // Timer might not exist, ignore
    }
  }
  activeTimers.clear();
}

// Cleanup on process exit
if (typeof process !== 'undefined') {
  process.on('exit', cleanupTimers);
  process.on('SIGINT', cleanupTimers);
  process.on('SIGTERM', cleanupTimers);
}
