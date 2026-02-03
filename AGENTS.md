# AGENTS.md - Ralphy

> Guidelines for AI coding agents working in this repository.

## Project Overview

Ralphy is a TypeScript CLI tool that runs agentic development tasks using the GitHub Copilot SDK. It implements the **Ralph Loop pattern** for iterative quality improvement: generate → evaluate → feedback → retry.

## Tech Stack

- **Runtime**: Node.js 18+
- **Language**: TypeScript 5.x (strict mode)
- **Package Manager**: pnpm
- **Testing**: vitest
- **CLI**: commander
- **Validation**: zod
- **Config**: YAML (js-yaml)

## Build & Development Commands

```bash
# Install dependencies
pnpm install

# Build
pnpm build

# Type check (no emit)
pnpm typecheck

# Run CLI in development
pnpm dev run <config.yaml>

# Run compiled CLI
pnpm start run <config.yaml>
```

## Testing Commands

```bash
# Run all tests
pnpm test

# Run tests in watch mode
pnpm test:watch

# Run a single test file
pnpm test src/evaluator/pattern-matcher.test.ts

# Run tests matching a pattern
pnpm test -t "pattern matcher"

# Run tests for a specific module
pnpm test evaluator

# Coverage report
pnpm test:coverage
```

## Code Style Guidelines

### File Structure

- Source code in `src/`
- Tests alongside source as `*.test.ts` or in `tests/` directory
- Each module has an `index.ts` for exports
- Types in `src/types/` directory

### Imports

```typescript
// 1. Node.js built-ins (node: prefix)
import { readFile } from "node:fs/promises";
import path from "node:path";

// 2. External packages
import { z } from "zod";
import chalk from "chalk";

// 3. Internal absolute imports
import { RalphConfig } from "./types/config.js";
import { TaskEvaluator } from "./evaluator/index.js";

// Always use .js extension for relative imports (ESM requirement)
```

### TypeScript Conventions

```typescript
// Use interfaces for object shapes
export interface TaskResult {
  taskId: string;
  passed: boolean;
  score: number;
}

// Use type for unions, primitives, and aliases
export type StopReason = "quality_threshold_met" | "max_iterations_reached";
export type TaskStatus = "pending" | "completed" | "failed";

// Use const assertions for literal types
const DEFAULT_THRESHOLD = 80 as const;

// Prefer explicit return types on exported functions
export function calculateScore(findings: Finding[]): number {
  // ...
}

// Use JSDoc for public APIs
/** Evaluates task output against acceptance criteria */
export class TaskEvaluator {
  // ...
}
```

### Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| Files | kebab-case | `pattern-matcher.ts` |
| Classes | PascalCase | `RalphRunner` |
| Interfaces | PascalCase | `TaskDefinition` |
| Types | PascalCase | `StopReason` |
| Functions | camelCase | `loadConfig()` |
| Variables | camelCase | `maxIterations` |
| Constants | SCREAMING_SNAKE | `DEFAULT_THRESHOLD` |
| Enum values | PascalCase | `Severity.Error` |

### Error Handling

```typescript
// Use custom error classes for domain errors
export class ConfigValidationError extends Error {
  constructor(message: string, public readonly path: string) {
    super(message);
    this.name = "ConfigValidationError";
  }
}

// Prefer early returns for guard clauses
if (!config.tasks.length) {
  throw new ConfigValidationError("No tasks defined", configPath);
}

// Use Result pattern for expected failures (optional)
type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };
```

### Async Patterns

```typescript
// Always use async/await over raw promises
async function runTask(task: TaskDefinition): Promise<TaskResult> {
  const result = await executor.execute(task);
  return result;
}

// Handle cleanup with try/finally
async function withSession<T>(fn: (session: Session) => Promise<T>): Promise<T> {
  const session = await client.createSession();
  try {
    return await fn(session);
  } finally {
    await session.destroy();
  }
}
```

### Zod Schemas

```typescript
// Define schemas alongside types
export const loopConfigSchema = z.object({
  maxIterations: z.number().min(1).max(20).default(5),
  acceptanceThreshold: z.number().min(0).max(100).default(80),
  improvementThreshold: z.number().min(0).max(50).default(5),
});

export type LoopConfig = z.infer<typeof loopConfigSchema>;
```

## Project Structure

```
src/
├── index.ts              # CLI entry point
├── runner.ts             # Main orchestrator
├── types/                # TypeScript types
├── config/               # Config loading & validation
├── executor/             # Copilot SDK integration
├── evaluator/            # Pattern matching, command execution
├── loop/                 # Ralph loop controller
├── state/                # Progress persistence
├── reporters/            # Output formatters
└── utils/                # Shared utilities
```

## Key Patterns

### Ralph Loop Flow

1. Load task prompt (inline or from file)
2. Execute via Copilot SDK
3. Evaluate output (patterns + commands + criteria files)
4. If score < threshold: build feedback, retry
5. Stop on: threshold met, perfect score, max iterations, no improvement

### Evaluation Strategies

- **Pattern matching**: `expectedPatterns` must exist, `forbiddenPatterns` must not
- **Command execution**: Run shell commands, check exit codes
- **Criteria files**: Parse markdown with ✅/❌ code blocks

## Testing Guidelines

- Use vitest with `describe`/`it` blocks
- Mock external dependencies (Copilot SDK, file system)
- Test files: `*.test.ts` next to source
- Fixtures in `tests/fixtures/`

```typescript
import { describe, it, expect, vi } from "vitest";

describe("PatternMatcher", () => {
  it("should match expected patterns", () => {
    const matcher = new PatternMatcher();
    const result = matcher.match("import express", ["import.*express"]);
    expect(result.matched).toContain("import.*express");
  });
});
```

## Git Commit Convention

Use conventional commits:

```
feat: add pattern matching evaluator
fix: handle empty task list gracefully
docs: update CLI usage examples
test: add evaluator unit tests
refactor: extract feedback builder
chore: update dependencies
```
