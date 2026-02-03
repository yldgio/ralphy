/**
 * Executor module exports
 *
 * Provides execution backends for running tasks:
 * - CopilotExecutor: Production executor using GitHub Copilot SDK
 * - MockExecutor: Test executor with configurable responses
 */

// Types
export type {
  Executor,
  ExecutorOptions,
  ExecutionContext,
  ExecutionResult,
  ExecutorEvent,
  ExecutorEventHandler,
  ExecutorFactory,
} from "./types.js";

// Copilot Executor
export {
  CopilotExecutor,
  ExecutionError,
  createCopilotExecutor,
} from "./copilot-executor.js";

// Mock Executor
export type { MockResponse, MockExecutorOptions } from "./mock-executor.js";
export {
  MockExecutor,
  createMockExecutor,
  createSimpleMockExecutor,
} from "./mock-executor.js";
