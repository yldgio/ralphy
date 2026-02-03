/**
 * State Module
 *
 * Task dependency resolution and progress persistence.
 *
 * @example
 * ```typescript
 * import { sortTasks, ProgressManager, loadOrCreateProgress } from './state';
 *
 * // Sort tasks by dependencies
 * const { sortedTasks, levels } = sortTasks(tasks);
 *
 * // Manage progress
 * const { manager, isResume, state } = loadOrCreateProgress({
 *   configPath: 'ralph.yaml',
 *   configContent: configYaml,
 * });
 *
 * // Record task completion
 * manager.recordTaskComplete(taskResult);
 * ```
 */

// Task sorter
export {
  buildDependencyGraph,
  detectCircularDependencies,
  validateDependencies,
  sortTasks,
  getTasksAtLevel,
  getTaskDepth,
  isTaskReady,
  getReadyTasks,
  CircularDependencyError,
  MissingDependencyError,
  type TaskSortResult,
} from "./task-sorter.js";

// Progress manager
export {
  ProgressManager,
  createProgressManager,
  loadOrCreateProgress,
  calculateConfigHash,
  DEFAULT_PROGRESS_FILE,
  type ProgressManagerOptions,
  type ProgressSummary,
} from "./progress-manager.js";
