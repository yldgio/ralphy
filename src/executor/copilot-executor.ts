/**
 * Copilot Executor - executes tasks via GitHub Copilot SDK
 *
 * This module provides the main executor implementation that uses
 * the @github/copilot-sdk to run prompts through Copilot CLI.
 */

import {
  CopilotClient,
  CopilotSession,
  type SessionConfig,
  type SessionEvent,
  type PermissionRequest,
  type PermissionRequestResult,
} from "@github/copilot-sdk";
import type { TaskDefinition, PromptFile } from "../types/task.js";
import type { PermissionProfile } from "../types/config.js";
import type {
  Executor,
  ExecutorOptions,
  ExecutionContext,
  ExecutionResult,
  ExecutorEvent,
  ExecutorEventHandler,
} from "./types.js";

/** Default execution timeout (5 minutes) */
const DEFAULT_TIMEOUT = 300_000;

/** Default model to use */
const DEFAULT_MODEL = "gpt-4.1";

/**
 * Error thrown when execution fails
 */
export class ExecutionError extends Error {
  constructor(
    message: string,
    public readonly cause?: string,
    public readonly sessionId?: string
  ) {
    super(message);
    this.name = "ExecutionError";
  }
}

/**
 * Creates a permission handler based on the permission profile
 *
 * Permission profiles:
 * - locked: Only write operations (file edits, no shell)
 * - safe: Write + pnpm + git (normal dev workflow)
 * - dev: All tools allowed
 */
function createPermissionHandler(
  profile: PermissionProfile,
  allowTools?: string[],
  denyTools?: string[]
): (request: PermissionRequest) => PermissionRequestResult {
  return (request: PermissionRequest): PermissionRequestResult => {
    // Check explicit deny list first
    if (denyTools && request.kind === "shell") {
      const shellRequest = request as PermissionRequest & { command?: string };
      if (
        shellRequest.command &&
        denyTools.some((tool) => shellRequest.command?.includes(tool))
      ) {
        return { kind: "denied-by-rules" };
      }
    }

    // Check explicit allow list
    if (allowTools && allowTools.length > 0) {
      const isAllowed = allowTools.some((tool) => {
        if (request.kind === "shell") {
          const shellRequest = request as PermissionRequest & {
            command?: string;
          };
          return shellRequest.command?.includes(tool);
        }
        return request.kind === tool;
      });
      if (isAllowed) {
        return { kind: "approved" };
      }
    }

    // Apply profile-based rules
    switch (profile) {
      case "locked":
        // Only allow write operations
        if (request.kind === "write" || request.kind === "read") {
          return { kind: "approved" };
        }
        return { kind: "denied-by-rules" };

      case "safe":
        // Allow write, read, and safe shell commands
        if (
          request.kind === "write" ||
          request.kind === "read" ||
          request.kind === "url"
        ) {
          return { kind: "approved" };
        }
        if (request.kind === "shell") {
          const shellRequest = request as PermissionRequest & {
            command?: string;
          };
          const safeCommands = [
            "pnpm",
            "npm",
            "yarn",
            "git",
            "node",
            "tsc",
            "vitest",
            "jest",
            "eslint",
            "prettier",
          ];
          const isSafe = safeCommands.some((cmd) =>
            shellRequest.command?.startsWith(cmd)
          );
          if (isSafe) {
            return { kind: "approved" };
          }
        }
        return { kind: "denied-by-rules" };

      case "dev":
        // Allow all operations
        return { kind: "approved" };

      default:
        // Default to safe profile
        return { kind: "denied-by-rules" };
    }
  };
}

/**
 * Extracts the prompt string from a TaskDefinition
 */
function getPromptString(prompt: string | PromptFile): string {
  if (typeof prompt === "string") {
    return prompt;
  }
  // PromptFile case - the actual file loading happens in prompts.ts
  throw new Error(
    `Prompt file must be resolved before execution: ${prompt.file}`
  );
}

/**
 * CopilotExecutor - executes tasks using the GitHub Copilot SDK
 */
export class CopilotExecutor implements Executor {
  private client: CopilotClient | null = null;
  private session: CopilotSession | null = null;
  private options: ExecutorOptions;
  private onEvent?: ExecutorEventHandler;
  private isDisposed = false;

  constructor(options: ExecutorOptions = {}) {
    this.options = options;
    this.onEvent = options.onEvent;
  }

  /**
   * Initialize the Copilot client
   */
  private async ensureClient(): Promise<CopilotClient> {
    if (this.isDisposed) {
      throw new ExecutionError("Executor has been disposed");
    }

    if (!this.client) {
      this.client = new CopilotClient({
        autoStart: true,
        autoRestart: true,
        logLevel: this.options.debug ? "debug" : "error",
        cwd: this.options.settings?.workDir,
      });
    }

    return this.client;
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
   * Execute a task
   */
  async execute(
    task: TaskDefinition,
    context: ExecutionContext = {}
  ): Promise<ExecutionResult> {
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

    captureEvent("start", { taskId: task.id });

    try {
      const client = await this.ensureClient();

      // Build the full prompt
      let fullPrompt = getPromptString(task.prompt);

      // Prepend additional context (skills, etc.)
      if (context.additionalContext) {
        fullPrompt = `${context.additionalContext}\n\n---\n\n${fullPrompt}`;
      }

      // Append feedback from previous iteration
      if (context.feedback) {
        fullPrompt = `${fullPrompt}\n\n---\n\n## Feedback from Previous Attempt\n\n${context.feedback}`;
      }

      // Determine permission profile
      const permissionProfile: PermissionProfile =
        context.permissionProfile ||
        this.options.settings?.permissionProfile ||
        "safe";

      // Create permission handler
      const permissionHandler = createPermissionHandler(
        permissionProfile,
        context.allowTools ?? this.options.settings?.allowTools,
        context.denyTools ?? this.options.settings?.denyTools
      );

      // Build session config
      const sessionConfig: SessionConfig = {
        model: context.model || this.options.settings?.model || DEFAULT_MODEL,
        workingDirectory: context.workDir || this.options.settings?.workDir,
        streaming: context.streaming ?? this.options.settings?.streaming ?? true,
        onPermissionRequest: permissionHandler,
      };

      // Create a new session for this execution
      const session = await client.createSession(sessionConfig);
      this.session = session;

      // Collect output chunks
      let output = "";
      let error: string | undefined;

      // Subscribe to events
      const unsubscribe = session.on((event: SessionEvent) => {
        switch (event.type) {
          case "assistant.message":
            output = event.data.content;
            captureEvent("complete", { content: output });
            break;

          case "assistant.message_delta":
            captureEvent("chunk", event.data);
            break;

          case "tool.execution_start":
            captureEvent("tool_call", {
              name: event.data.toolName,
              arguments: event.data.arguments,
            });
            break;

          case "tool.execution_complete":
            captureEvent("tool_result", {
              name: event.data.toolCallId,
              result: event.data.result?.content,
            });
            break;

          case "session.error":
            error = event.data.message;
            captureEvent("error", { message: error });
            break;

          case "session.idle":
            captureEvent("idle");
            break;
        }
      });

      try {
        // Send the prompt and wait for completion
        const timeout = this.options.timeout ?? DEFAULT_TIMEOUT;
        const response = await session.sendAndWait({ prompt: fullPrompt }, timeout);

        if (response) {
          output = response.data.content;
        }

        const duration = Date.now() - startTime;

        return {
          output,
          success: !error,
          duration,
          sessionId: session.sessionId,
          error,
          events,
        };
      } finally {
        unsubscribe();
      }
    } catch (err) {
      const duration = Date.now() - startTime;
      const errorMessage =
        err instanceof Error ? err.message : "Unknown execution error";

      captureEvent("error", { message: errorMessage });

      return {
        output: "",
        success: false,
        duration,
        error: errorMessage,
        events,
      };
    }
  }

  /**
   * Clean up resources
   */
  async dispose(): Promise<void> {
    if (this.isDisposed) {
      return;
    }

    this.isDisposed = true;

    try {
      if (this.session) {
        await this.session.destroy();
        this.session = null;
      }

      if (this.client) {
        await this.client.stop();
        this.client = null;
      }
    } catch {
      // Force stop if graceful cleanup fails
      if (this.client) {
        await this.client.forceStop();
        this.client = null;
      }
    }
  }

  /**
   * Check if executor is ready
   */
  isReady(): boolean {
    return !this.isDisposed;
  }
}

/**
 * Create a Copilot executor
 */
export async function createCopilotExecutor(
  options: ExecutorOptions = {}
): Promise<Executor> {
  return new CopilotExecutor(options);
}
