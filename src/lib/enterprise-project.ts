/**
 * Enterprise Project Management System
 * 
 * Features:
 * - Session persistence across browser sessions
 * - Advanced file tracking and version control integration
 * - Business logic execution monitoring
 * - Scalable architecture for complex enterprise workflows
 * - Real-time collaboration support
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { conversationManager } from '@/lib/enterprise-memory';

interface FileChange {
  id: string;
  path: string;
  type: 'created' | 'modified' | 'deleted';
  timestamp: Date;
  content?: string;
  diff?: string;
  businessContext?: string;
}

interface BusinessRule {
  id: string;
  name: string;
  description: string;
  conditions: any[];
  actions: any[];
  isActive: boolean;
  executionCount: number;
  lastExecuted?: Date;
}

interface EnterpriseProject {
  id: string;
  name: string;
  description: string;
  createdAt: Date;
  lastAccessed: Date;
  sessionActive: boolean;
  
  // Conversation state
  conversationHistory: any[];
  activeStreams: string[];
  
  // File management
  fileChanges: FileChange[];
  watchedFiles: string[];
  
  // Business logic
  businessRules: BusinessRule[];
  workflowTemplates: any[];
  
  // Performance metrics
  metrics: {
    totalMessages: number;
    totalFileChanges: number;
    businessRuleExecutions: number;
    sessionDuration: number;
    lastActivity: Date;
  };
}

interface EnterpriseProjectState {
  projects: Record<string, EnterpriseProject>;
  currentProjectId: string | null;
  isLoading: boolean;
  error: string | null;
  
  // Actions
  createProject: (name: string, description?: string) => Promise<string>;
  loadProject: (id: string) => Promise<void>;
  updateProject: (id: string, updates: Partial<EnterpriseProject>) => void;
  deleteProject: (id: string) => Promise<void>;
  
  // Session management
  resumeSession: (projectId: string) => Promise<void>;
  pauseSession: (projectId: string) => Promise<void>;
  
  // File operations
  trackFileChange: (projectId: string, change: Omit<FileChange, 'id' | 'timestamp'>) => void;
  addWatchedFile: (projectId: string, filePath: string) => void;
  removeWatchedFile: (projectId: string, filePath: string) => void;
  
  // Business logic
  addBusinessRule: (projectId: string, rule: Omit<BusinessRule, 'id' | 'executionCount' | 'lastExecuted'>) => void;
  executeBusinessRule: (projectId: string, ruleId: string, context: any) => Promise<any>;
  updateBusinessRule: (projectId: string, ruleId: string, updates: Partial<BusinessRule>) => void;
  
  // Analytics
  getProjectMetrics: (projectId: string) => any;
  exportProject: (projectId: string) => Promise<Blob>;
}

export const useEnterpriseProject = create<EnterpriseProjectState>()(
  persist(
    (set, get) => ({
      projects: {},
      currentProjectId: null,
      isLoading: false,
      error: null,

      createProject: async (name: string, description = '') => {
        const projectId = `proj_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const newProject: EnterpriseProject = {
          id: projectId,
          name,
          description,
          createdAt: new Date(),
          lastAccessed: new Date(),
          sessionActive: true,
          conversationHistory: [],
          activeStreams: [],
          fileChanges: [],
          watchedFiles: [],
          businessRules: [],
          workflowTemplates: [],
          metrics: {
            totalMessages: 0,
            totalFileChanges: 0,
            businessRuleExecutions: 0,
            sessionDuration: 0,
            lastActivity: new Date(),
          },
        };

        set(state => ({
          projects: { ...state.projects, [projectId]: newProject },
          currentProjectId: projectId,
        }));

        // Initialize enterprise session
        await conversationManager.initializeSession(projectId);
        
        console.log(`🚀 Created enterprise project: ${name} (${projectId})`);
        return projectId;
      },

      loadProject: async (id: string) => {
        set({ isLoading: true, error: null });
        
        try {
          const state = get();
          const project = state.projects[id];
          
          if (!project) {
            throw new Error(`Project ${id} not found`);
          }

          // Update last accessed
          set(state => ({
            projects: {
              ...state.projects,
              [id]: {
                ...project,
                lastAccessed: new Date(),
                sessionActive: true,
              }
            },
            currentProjectId: id,
            isLoading: false,
          }));

          // Resume conversation session
          await conversationManager.initializeSession(id);
          
          console.log(`📂 Loaded enterprise project: ${project.name} (${id})`);
          
        } catch (error) {
          set({ 
            error: error instanceof Error ? error.message : 'Failed to load project',
            isLoading: false,
          });
        }
      },

      updateProject: (id: string, updates: Partial<EnterpriseProject>) => {
        set(state => ({
          projects: {
            ...state.projects,
            [id]: {
              ...state.projects[id],
              ...updates,
              lastAccessed: new Date(),
            }
          }
        }));
      },

      deleteProject: async (id: string) => {
        try {
          // Clear conversation history
          await conversationManager.clearConversation(id);
          
          set(state => {
            const { [id]: deletedProject, ...remainingProjects } = state.projects;
            return {
              projects: remainingProjects,
              currentProjectId: state.currentProjectId === id ? null : state.currentProjectId,
            };
          });
          
          console.log(`🗑️ Deleted enterprise project: ${id}`);
        } catch (error) {
          console.error('Failed to delete project:', error);
        }
      },

      resumeSession: async (projectId: string) => {
        const state = get();
        const project = state.projects[projectId];
        
        if (project) {
          set(state => ({
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                sessionActive: true,
                lastAccessed: new Date(),
              }
            }
          }));

          await conversationManager.initializeSession(projectId);
          console.log(`▶️ Resumed session for project ${projectId}`);
        }
      },

      pauseSession: async (projectId: string) => {
        const state = get();
        const project = state.projects[projectId];
        
        if (project) {
          set(state => ({
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                sessionActive: false,
              }
            }
          }));

          console.log(`⏸️ Paused session for project ${projectId}`);
        }
      },

      trackFileChange: (projectId: string, change: Omit<FileChange, 'id' | 'timestamp'>) => {
        const fileChange: FileChange = {
          ...change,
          id: `fc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          timestamp: new Date(),
        };

        set(state => {
          const project = state.projects[projectId];
          if (!project) return state;

          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                fileChanges: [...project.fileChanges, fileChange],
                metrics: {
                  ...project.metrics,
                  totalFileChanges: project.metrics.totalFileChanges + 1,
                  lastActivity: new Date(),
                }
              }
            }
          };
        });

        // Save to persistent storage
        conversationManager.saveToolExecution(projectId, 'file_change', fileChange);
      },

      addWatchedFile: (projectId: string, filePath: string) => {
        set(state => {
          const project = state.projects[projectId];
          if (!project || project.watchedFiles.includes(filePath)) return state;

          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                watchedFiles: [...project.watchedFiles, filePath],
              }
            }
          };
        });
      },

      removeWatchedFile: (projectId: string, filePath: string) => {
        set(state => {
          const project = state.projects[projectId];
          if (!project) return state;

          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                watchedFiles: project.watchedFiles.filter(path => path !== filePath),
              }
            }
          };
        });
      },

      addBusinessRule: (projectId: string, rule: Omit<BusinessRule, 'id' | 'executionCount' | 'lastExecuted'>) => {
        const businessRule: BusinessRule = {
          ...rule,
          id: `br_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          executionCount: 0,
        };

        set(state => {
          const project = state.projects[projectId];
          if (!project) return state;

          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                businessRules: [...project.businessRules, businessRule],
              }
            }
          };
        });
      },

      executeBusinessRule: async (projectId: string, ruleId: string, context: any) => {
        const state = get();
        const project = state.projects[projectId];
        const rule = project?.businessRules.find(r => r.id === ruleId);

        if (!rule || !rule.isActive) {
          throw new Error(`Business rule ${ruleId} not found or inactive`);
        }

        try {
          // Execute business logic (this would integrate with your business engine)
          const result = await executeBusinessLogic(rule, context);

          // Update execution metrics
          set(state => ({
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                businessRules: project.businessRules.map(r => 
                  r.id === ruleId 
                    ? { ...r, executionCount: r.executionCount + 1, lastExecuted: new Date() }
                    : r
                ),
                metrics: {
                  ...project.metrics,
                  businessRuleExecutions: project.metrics.businessRuleExecutions + 1,
                  lastActivity: new Date(),
                }
              }
            }
          }));

          // Log execution
          await conversationManager.saveToolExecution(projectId, 'business_rule', {
            ruleId,
            ruleName: rule.name,
            context,
            result,
            executedAt: new Date(),
          });

          return result;
        } catch (error) {
          console.error(`Business rule execution failed for ${ruleId}:`, error);
          throw error;
        }
      },

      updateBusinessRule: (projectId: string, ruleId: string, updates: Partial<BusinessRule>) => {
        set(state => {
          const project = state.projects[projectId];
          if (!project) return state;

          return {
            projects: {
              ...state.projects,
              [projectId]: {
                ...project,
                businessRules: project.businessRules.map(rule =>
                  rule.id === ruleId ? { ...rule, ...updates } : rule
                ),
              }
            }
          };
        });
      },

      getProjectMetrics: (projectId: string) => {
        const state = get();
        const project = state.projects[projectId];
        return project?.metrics || null;
      },

      exportProject: async (projectId: string) => {
        const state = get();
        const project = state.projects[projectId];
        
        if (!project) {
          throw new Error(`Project ${projectId} not found`);
        }

        const exportData = {
          ...project,
          conversationHistory: await conversationManager.getConversationHistory(projectId),
          exportedAt: new Date().toISOString(),
          version: '1.0',
        };

        return new Blob([JSON.stringify(exportData, null, 2)], {
          type: 'application/json',
        });
      },
    }),
    {
      name: 'enterprise-projects-storage',
      version: 1,
    }
  )
);

// Business logic execution engine (to be implemented based on your needs)
async function executeBusinessLogic(rule: BusinessRule, context: any): Promise<any> {
  // This is where you'd integrate with your business logic engine
  // For now, return a mock result
  console.log(`Executing business rule: ${rule.name}`, { rule, context });
  
  return {
    success: true,
    message: `Business rule '${rule.name}' executed successfully`,
    result: `Processed ${JSON.stringify(context)}`,
    timestamp: new Date().toISOString(),
  };
}
