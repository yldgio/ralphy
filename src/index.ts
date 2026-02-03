#!/usr/bin/env node

/**
 * Ralphy CLI - Entry Point
 *
 * Command-line interface for the Ralphy task runner.
 */

import { Command } from "commander";
import chalk from "chalk";

import { run, listTasks, type RunOptions } from "./runner.js";
import {
  createReporter,
  type OutputFormat,
} from "./reporters/index.js";

const VERSION = "0.1.0";

/**
 * Create the CLI program
 */
function createProgram(): Command {
  const program = new Command();

  program
    .name("ralphy")
    .description(
      "AI task runner with GitHub Copilot - implements the Ralph Loop pattern for iterative quality improvement"
    )
    .version(VERSION);

  // Run command
  program
    .command("run <config>")
    .description("Run tasks from a configuration file")
    .option("-t, --task <id>", "Run specific task by ID")
    .option("-f, --filter <pattern>", "Filter tasks by name or tag")
    .option("-r, --resume", "Resume from previous run")
    .option("--force", "Force fresh start (ignore existing progress)")
    .option("--dry-run", "Show execution plan without running")
    .option("--mock", "Use mock executor (for testing)")
    .option("-v, --verbose", "Verbose output")
    .option("--max-iterations <n>", "Override max iterations", parseInt)
    .option("--threshold <n>", "Override acceptance threshold (0-100)", parseInt)
    .option("--no-commit", "Disable auto-commit")
    .option(
      "-o, --output <format>",
      "Output format: text, json, markdown",
      "text"
    )
    .option("--output-file <path>", "Write results to file")
    .action(async (configPath: string, options) => {
      try {
        await runCommand(configPath, options);
      } catch (error) {
        handleError(error);
        process.exit(1);
      }
    });

  // Validate command
  program
    .command("validate <config>")
    .description("Validate a configuration file")
    .action(async (configPath: string) => {
      try {
        await validateCommand(configPath);
      } catch (error) {
        handleError(error);
        process.exit(1);
      }
    });

  // List command
  program
    .command("list <config>")
    .description("List tasks from a configuration file")
    .option("--format <format>", "Output format: text, json", "text")
    .action(async (configPath: string, options) => {
      try {
        await listCommand(configPath, options);
      } catch (error) {
        handleError(error);
        process.exit(1);
      }
    });

  return program;
}

/**
 * Run command handler
 */
async function runCommand(
  configPath: string,
  options: {
    task?: string;
    filter?: string;
    resume?: boolean;
    force?: boolean;
    dryRun?: boolean;
    mock?: boolean;
    verbose?: boolean;
    maxIterations?: number;
    threshold?: number;
    commit?: boolean; // --no-commit sets this to false
    output?: string;
    outputFile?: string;
  }
): Promise<void> {
  // Validate output format
  const outputFormat = validateOutputFormat(options.output ?? "text");

  // Create reporter based on output format
  const reporter = createReporter(outputFormat, {
    verbose: options.verbose,
  });

  // Build run options
  const runOptions: RunOptions = {
    configPath,
    taskId: options.task,
    filter: options.filter,
    resume: options.resume,
    force: options.force,
    dryRun: options.dryRun,
    mock: options.mock,
    verbose: options.verbose,
    maxIterations: options.maxIterations,
    threshold: options.threshold,
    noCommit: options.commit === false,
    reporter,
  };

  // Run tasks
  const result = await run(runOptions);

  // Write final report
  if (options.outputFile || outputFormat !== "text") {
    await reporter.writeReport(result.results, options.outputFile);
  }

  // Exit with appropriate code
  if (!result.success) {
    process.exit(1);
  }
}

/**
 * Validate command handler
 */
async function validateCommand(configPath: string): Promise<void> {
  // Use validateConfigFile directly to avoid duplicate output from reporter
  const { validateConfigFile } = await import("./config/loader.js");

  console.log(chalk.cyan(`Validating ${configPath}...`));

  const result = await validateConfigFile(configPath);

  if (result.valid) {
    console.log(chalk.green(`✓ ${configPath} is valid`));
  } else {
    console.log(chalk.red(`✗ ${configPath} is invalid`));
    if (result.errors) {
      for (const error of result.errors) {
        console.log(chalk.red(`  - ${error}`));
      }
    }
    process.exit(1);
  }
}

/**
 * List command handler
 */
async function listCommand(
  configPath: string,
  options: { format?: string }
): Promise<void> {
  const tasks = await listTasks(configPath);

  if (options.format === "json") {
    console.log(JSON.stringify(tasks, null, 2));
    return;
  }

  // Text format
  console.log(chalk.bold.cyan("\nTasks:"));
  console.log(chalk.gray("─".repeat(60)));

  if (tasks.length === 0) {
    console.log(chalk.yellow("  No tasks defined"));
    return;
  }

  for (const task of tasks) {
    const priority = task.priority ? chalk.gray(`[P${task.priority}]`) : "";
    const deps = task.dependsOn?.length
      ? chalk.gray(` ← ${task.dependsOn.join(", ")}`)
      : "";
    const tags = task.tags?.length
      ? chalk.blue(` #${task.tags.join(" #")}`)
      : "";

    console.log(`  ${chalk.white(task.name)} ${priority}${deps}${tags}`);
    console.log(chalk.gray(`    ID: ${task.id}`));

    if (task.description) {
      console.log(chalk.gray(`    ${task.description}`));
    }
  }

  console.log(chalk.gray("─".repeat(60)));
  console.log(chalk.gray(`Total: ${tasks.length} task(s)\n`));
}

/**
 * Validate and return output format
 */
function validateOutputFormat(format: string): OutputFormat {
  const validFormats: OutputFormat[] = ["text", "json", "markdown"];
  if (!validFormats.includes(format as OutputFormat)) {
    console.error(
      chalk.red(
        `Invalid output format: ${format}. Use: ${validFormats.join(", ")}`
      )
    );
    process.exit(1);
  }
  return format as OutputFormat;
}

/**
 * Handle errors
 */
function handleError(error: unknown): void {
  if (error instanceof Error) {
    console.error(chalk.red(`Error: ${error.message}`));
    if (process.env.DEBUG) {
      console.error(chalk.gray(error.stack ?? ""));
    }
  } else {
    console.error(chalk.red(`Error: ${String(error)}`));
  }
}

// Run CLI
const program = createProgram();
program.parse();
