/**
 * Shell command execution for validation
 */

import { spawn } from "node:child_process";
import type { ValidationCommand } from "../types/task.js";
import type { CommandResult, Finding } from "../types/result.js";

/** Options for command execution */
export interface CommandRunnerOptions {
  /** Working directory for commands */
  cwd?: string;

  /** Environment variables */
  env?: Record<string, string>;

  /** Timeout in milliseconds (default: 60000) */
  timeout?: number;

  /** Shell to use (default: platform default) */
  shell?: boolean | string;
}

const DEFAULT_TIMEOUT = 60_000; // 1 minute

/**
 * Execute a shell command and return the result
 */
export async function runCommand(
  command: string,
  options: CommandRunnerOptions = {}
): Promise<CommandResult> {
  const startTime = Date.now();
  const timeout = options.timeout ?? DEFAULT_TIMEOUT;

  return new Promise((resolve) => {
    const child = spawn(command, {
      shell: options.shell ?? true,
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let killed = false;
    let resolved = false;

    const doResolve = (result: CommandResult) => {
      if (!resolved) {
        resolved = true;
        resolve(result);
      }
    };

    // Set up timeout with forceful kill
    const timeoutId = setTimeout(() => {
      killed = true;
      // Try SIGTERM first, then SIGKILL after a short delay
      child.kill("SIGTERM");
      setTimeout(() => {
        if (!resolved) {
          child.kill("SIGKILL");
          // Force resolve if still not resolved
          setTimeout(() => {
            doResolve({
              command,
              exitCode: -1,
              stdout,
              stderr: stderr + "\n[Command timed out]",
              passed: false,
              duration: Date.now() - startTime,
            });
          }, 100);
        }
      }, 500);
    }, timeout);

    child.stdout?.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr?.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("close", (code) => {
      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;

      if (killed) {
        doResolve({
          command,
          exitCode: -1,
          stdout,
          stderr: stderr + "\n[Command timed out]",
          passed: false,
          duration,
        });
      } else {
        doResolve({
          command,
          exitCode: code ?? 0,
          stdout,
          stderr,
          passed: code === 0,
          duration,
        });
      }
    });

    child.on("error", (error) => {
      clearTimeout(timeoutId);
      const duration = Date.now() - startTime;

      doResolve({
        command,
        exitCode: -1,
        stdout,
        stderr: error.message,
        passed: false,
        duration,
      });
    });
  });
}

/**
 * Execute a validation command and check expectations
 */
export async function runValidationCommand(
  validationCommand: ValidationCommand,
  options: CommandRunnerOptions = {}
): Promise<CommandResult> {
  const result = await runCommand(validationCommand.command, options);

  // Check expected exit code
  const expectedExitCode = validationCommand.expectedExitCode ?? 0;
  const exitCodePassed = result.exitCode === expectedExitCode;

  // Check output patterns if specified
  let outputPatternsPassed = true;
  if (validationCommand.outputPatterns && validationCommand.outputPatterns.length > 0) {
    const combinedOutput = result.stdout + result.stderr;
    outputPatternsPassed = validationCommand.outputPatterns.every((pattern) => {
      try {
        const regex = new RegExp(pattern, "m");
        return regex.test(combinedOutput);
      } catch {
        // Invalid regex, treat as failed
        return false;
      }
    });
  }

  return {
    ...result,
    passed: exitCodePassed && outputPatternsPassed,
  };
}

/**
 * Run multiple validation commands and return all results
 */
export async function runValidationCommands(
  commands: ValidationCommand[],
  options: CommandRunnerOptions = {}
): Promise<{ results: CommandResult[]; findings: Finding[] }> {
  const results: CommandResult[] = [];
  const findings: Finding[] = [];

  for (const command of commands) {
    const result = await runValidationCommand(command, options);
    results.push(result);

    if (!result.passed) {
      findings.push(createFindingFromCommandResult(command, result));
    }
  }

  return { results, findings };
}

/**
 * Create a finding from a failed command result
 */
function createFindingFromCommandResult(
  command: ValidationCommand,
  result: CommandResult
): Finding {
  const expectedExitCode = command.expectedExitCode ?? 0;

  let message: string;
  let suggestion: string;

  if (result.exitCode === -1) {
    message = `Command failed to execute: ${command.command}`;
    suggestion = "Check that the command is valid and dependencies are installed";
  } else if (result.exitCode !== expectedExitCode) {
    message = `Command "${command.command}" exited with code ${result.exitCode} (expected ${expectedExitCode})`;
    suggestion = "Fix the issues reported by the command";
  } else {
    message = `Command "${command.command}" output did not match expected patterns`;
    suggestion = `Ensure output matches: ${command.outputPatterns?.join(", ")}`;
  }

  // Extract relevant error info from stderr/stdout
  const codeSnippet = extractErrorSnippet(result);

  return {
    severity: "error",
    source: "command",
    rule: `command:${command.command.split(" ")[0]}`,
    message,
    suggestion,
    codeSnippet,
  };
}

/**
 * Extract a relevant error snippet from command output
 */
function extractErrorSnippet(result: CommandResult): string | undefined {
  // Prefer stderr for errors
  const output = result.stderr.trim() || result.stdout.trim();

  if (!output) {
    return undefined;
  }

  // Take first 10 lines max
  const lines = output.split("\n");
  const snippetLines = lines.slice(0, 10);

  if (lines.length > 10) {
    snippetLines.push(`... (${lines.length - 10} more lines)`);
  }

  return snippetLines.join("\n");
}

/**
 * Calculate weighted score for command results
 */
export function calculateCommandScore(
  commands: ValidationCommand[],
  results: CommandResult[]
): number {
  if (commands.length === 0 || results.length === 0) {
    return 100; // No commands = full score
  }

  let totalWeight = 0;
  let passedWeight = 0;

  for (let i = 0; i < commands.length; i++) {
    const command = commands[i];
    if (!command) continue;
    const weight = command.weight ?? 1;
    totalWeight += weight;

    if (results[i]?.passed) {
      passedWeight += weight;
    }
  }

  if (totalWeight === 0) {
    return 100;
  }

  return (passedWeight / totalWeight) * 100;
}
