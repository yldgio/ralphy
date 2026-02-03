/**
 * Mock Executor - provides canned responses for testing
 *
 * This executor doesn't call Copilot SDK - it returns predefined
 * responses based on configuration or patterns in the prompt.
 */

import type { TaskDefinition, PromptFile } from "../types/task.js";
import type {
  Executor,
  ExecutorOptions,
  ExecutionContext,
  ExecutionResult,
  ExecutorEvent,
  ExecutorEventHandler,
} from "./types.js";

/** Response configuration for the mock executor */
export interface MockResponse {
  /** Pattern to match in the prompt (string or regex) */
  pattern?: string | RegExp;

  /** Task ID to match (exact match) */
  taskId?: string;

  /** The output to return */
  output: string;

  /** Whether this should be treated as a success (default: true) */
  success?: boolean;

  /** Simulated execution duration in ms (default: 100) */
  duration?: number;

  /** Error message to include */
  error?: string;
}

/** Options for creating a mock executor */
export interface MockExecutorOptions extends ExecutorOptions {
  /** Default response when no pattern matches */
  defaultResponse?: string;

  /** Whether default should be success (default: true) */
  defaultSuccess?: boolean;

  /** Predefined responses */
  responses?: MockResponse[];

  /** Simulate execution delay in ms (default: 10) */
  delay?: number;

  /** Callback before execution (for assertions in tests) */
  onExecute?: (task: TaskDefinition, context?: ExecutionContext) => void;
}

/**
 * Extracts the prompt string from a TaskDefinition
 */
function getPromptString(prompt: string | PromptFile): string {
  if (typeof prompt === "string") {
    return prompt;
  }
  // For mock, just return the file reference
  return `[FILE: ${prompt.file}]`;
}

/**
 * MockExecutor - returns predefined responses for testing
 */
export class MockExecutor implements Executor {
  private options: MockExecutorOptions;
  private onEvent?: ExecutorEventHandler;
  private isDisposed = false;
  private executionCount = 0;
  private executionHistory: Array<{ task: TaskDefinition; context?: ExecutionContext }> = [];

  constructor(options: MockExecutorOptions = {}) {
    this.options = {
      defaultResponse: "Mock execution completed successfully.",
      defaultSuccess: true,
      delay: 10,
      responses: [],
      ...options,
    };
    this.onEvent = options.onEvent;
  }

  /**
   * Emit an executor event
   */
  private emit(event: ExecutorEvent): void {
    if (this.onEvent) {
      this.onEvent(event);
    }
  }

  /**
   * Create and capture an executor event
   */
  private createEvent(
    type: ExecutorEvent["type"],
    data?: unknown
  ): ExecutorEvent {
    return {
      type,
      timestamp: Date.now(),
      data,
    };
  }

  /**
   * Find matching response for a task
   */
  private findResponse(task: TaskDefinition): MockResponse | undefined {
    const prompt = getPromptString(task.prompt);

    for (const response of this.options.responses ?? []) {
      // Match by task ID first
      if (response.taskId && response.taskId === task.id) {
        return response;
      }

      // Match by pattern
      if (response.pattern) {
        const regex =
          response.pattern instanceof RegExp
            ? response.pattern
            : new RegExp(response.pattern, "i");
        if (regex.test(prompt)) {
          return response;
        }
      }
    }

    return undefined;
  }

  /**
   * Simulate waiting for the configured delay
   */
  private async wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Execute a task (mock implementation)
   */
  async execute(
    task: TaskDefinition,
    context: ExecutionContext = {}
  ): Promise<ExecutionResult> {
    if (this.isDisposed) {
      return {
        output: "",
        success: false,
        duration: 0,
        error: "Executor has been disposed",
      };
    }

    const startTime = Date.now();
    const events: ExecutorEvent[] = [];

    // Create local event handler that captures events
    const captureEvent = (
      type: ExecutorEvent["type"],
      data?: unknown
    ): void => {
      const event = this.createEvent(type, data);
      events.push(event);
      this.emit(event);
    };

    // Track execution
    this.executionCount++;
    this.executionHistory.push({ task, context });

    // Call the onExecute callback if provided
    if (this.options.onExecute) {
      this.options.onExecute(task, context);
    }

    captureEvent("start", { taskId: task.id });

    // Find matching response
    const matchedResponse = this.findResponse(task);

    // Determine response values
    const output = matchedResponse?.output ?? this.options.defaultResponse!;
    const success = matchedResponse?.success ?? this.options.defaultSuccess!;
    const error = matchedResponse?.error;
    const delay = matchedResponse?.duration ?? this.options.delay!;

    // Simulate execution delay
    await this.wait(delay);

    // Emit completion or error
    if (success) {
      captureEvent("complete", { content: output });
    } else {
      captureEvent("error", { message: error ?? "Mock execution failed" });
    }

    captureEvent("idle");

    const duration = Date.now() - startTime;

    return {
      output,
      success,
      duration,
      sessionId: `mock-session-${this.executionCount}`,
      error: success ? undefined : error,
      events,
    };
  }

  /**
   * Clean up resources (no-op for mock)
   */
  async dispose(): Promise<void> {
    this.isDisposed = true;
  }

  /**
   * Check if executor is ready
   */
  isReady(): boolean {
    return !this.isDisposed;
  }

  // Test helper methods

  /**
   * Get the number of times execute was called
   */
  getExecutionCount(): number {
    return this.executionCount;
  }

  /**
   * Get the execution history
   */
  getExecutionHistory(): Array<{ task: TaskDefinition; context?: ExecutionContext }> {
    return [...this.executionHistory];
  }

  /**
   * Get the last executed task
   */
  getLastExecution(): { task: TaskDefinition; context?: ExecutionContext } | undefined {
    return this.executionHistory[this.executionHistory.length - 1];
  }

  /**
   * Reset execution tracking
   */
  reset(): void {
    this.executionCount = 0;
    this.executionHistory = [];
  }

  /**
   * Add a response dynamically
   */
  addResponse(response: MockResponse): void {
    this.options.responses = this.options.responses ?? [];
    this.options.responses.push(response);
  }

  /**
   * Clear all responses
   */
  clearResponses(): void {
    this.options.responses = [];
  }
}

/**
 * Create a mock executor
 */
export async function createMockExecutor(
  options: MockExecutorOptions = {}
): Promise<MockExecutor> {
  return new MockExecutor(options);
}

/**
 * Create a mock executor with a simple string response
 */
export function createSimpleMockExecutor(
  response: string,
  success = true
): MockExecutor {
  return new MockExecutor({
    defaultResponse: response,
    defaultSuccess: success,
  });
}
