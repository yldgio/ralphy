# Implementation Plan: `ralphy`

> A TypeScript CLI tool that runs agentic development tasks using the GitHub Copilot SDK, implementing the **Ralph Loop pattern** for iterative quality improvement.

---

## Table of Contents

1. [Overview](#overview)
2. [Research Sources](#research-sources)
3. [Tech Stack](#tech-stack)
4. [Project Structure](#project-structure)
5. [Core Types](#core-types)
6. [Configuration Schema](#configuration-schema)
7. [Core Features](#core-features)
8. [CLI Interface](#cli-interface)
9. [Dependencies](#dependencies)
10. [Implementation Phases](#implementation-phases)
11. [Example Usage](#example-usage)

---

## Overview

`ralphy` is a task runner that leverages GitHub Copilot CLI (via the official SDK) to execute development tasks iteratively until quality thresholds are met. It combines the best patterns from:

- **Ralph (soderlind/ralph)**: PRD-driven task execution with progress tracking
- **Ralph Loop (microsoft/agent-skills)**: Iterative generate-evaluate-feedback cycle
- **Sensei Pattern**: Threshold-based quality improvement with scoring

### Key Concepts

```
┌─────────────────────────────────────────────────────────────────┐
│                         RALPH LOOP                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   1. GENERATE  → Copilot executes task with prompt              │
│   2. EVALUATE  → Score output against acceptance criteria       │
│   3. CHECK     → Stop if threshold met or stop condition        │
│   4. FEEDBACK  → Build improvement suggestions from findings    │
│   5. RETRY     → Re-run with feedback appended to prompt        │
│   6. REPEAT    → Until pass or max iterations reached           │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Research Sources

### 1. soderlind/ralph
**URL**: https://github.com/soderlind/ralph

A shell-based runner implementing the "Ralph Wiggum" technique:
- Reads PRD (Product Requirements Document) from JSON
- Picks highest-priority incomplete task
- Implements code, runs tests, updates status
- Commits and repeats until `<promise>COMPLETE</promise>` or max iterations
- Uses permission profiles (`locked`, `safe`, `dev`)

**Key Takeaways**:
- PRD-driven task definitions
- Progress tracking in `progress.txt`
- Permission profiles for tool access control
- Context attachment via temp files

### 2. microsoft/agent-skills Test Harness
**URL**: https://github.com/microsoft/agent-skills/tree/main/tests

TypeScript test harness with Ralph Loop implementation:
- Pattern-based code evaluation
- Acceptance criteria in Markdown with ✅/❌ blocks
- Scoring system (0-100)
- Feedback builder for LLM-actionable suggestions
- Stop conditions (threshold met, no improvement, regression)

**Key Takeaways**:
- `RalphLoopConfig`: maxIterations, qualityThreshold, improvementThreshold
- `StopReason`: quality_threshold_met, perfect_score, max_iterations_reached, no_improvement, score_regression
- Pattern matching for correct/incorrect code
- Feedback enriched prompts for retry

### 3. Sensei Pattern (microsoft/GitHub-Copilot-for-Azure)
**URL**: https://github.com/microsoft/GitHub-Copilot-for-Azure/tree/main/.github/skills/sensei

Skill improvement workflow:
- READ → SCORE → SCAFFOLD → IMPROVE → TEST → TOKENS → SUMMARY → PROMPT → REPEAT
- Scoring levels: Low, Medium, Medium-High, High
- Target: Medium-High compliance
- User action prompt: Commit, Create Issue, or Skip

**Key Takeaways**:
- Multi-step improvement workflow
- Scoring criteria definitions
- User interaction points

### 4. GitHub Copilot SDK
**URL**: https://github.com/github/copilot-sdk

Official SDK for programmatic Copilot CLI integration:
- `CopilotClient`: Session management, server lifecycle
- `CopilotSession`: Message sending, event handling
- Custom tools via `defineTool()`
- Streaming support
- System message customization

**Key Takeaways**:
- `@github/copilot-sdk` npm package
- Session-based conversation model
- Event-driven responses
- Tool permission hooks

---

## Tech Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Runtime | Node.js 18+ | JavaScript runtime |
| Language | TypeScript 5.x (strict) | Type safety |
| Package Manager | pnpm | Fast, disk efficient |
| CLI Framework | commander | Command-line interface |
| Validation | zod | Schema validation |
| Config Format | YAML (js-yaml) | Human-readable config |
| Testing | vitest | Fast unit testing |
| Console Output | chalk | Colored terminal output |
| AI Engine | @github/copilot-sdk | Copilot integration |
| Git Operations | simple-git | Git commands |

---

## Project Structure

```
D:\projects\training\vibe\ralphy\
├── src/
│   ├── index.ts                    # CLI entry point
│   ├── runner.ts                   # Main RalphRunner class
│   │
│   ├── types/
│   │   ├── index.ts                # Type exports
│   │   ├── config.ts               # Configuration types
│   │   ├── task.ts                 # Task definition types
│   │   └── result.ts               # Evaluation result types
│   │
│   ├── config/
│   │   ├── index.ts                # Config exports
│   │   ├── loader.ts               # YAML/JSON config loader
│   │   ├── schema.ts               # Zod validation schemas
│   │   └── defaults.ts             # Default configuration values
│   │
│   ├── executor/
│   │   ├── index.ts                # Executor exports
│   │   ├── types.ts                # Executor interface
│   │   ├── copilot-executor.ts     # Copilot SDK integration
│   │   └── mock-executor.ts        # Mock executor for testing
│   │
│   ├── evaluator/
│   │   ├── index.ts                # Evaluator exports
│   │   ├── evaluator.ts            # Main evaluator orchestrator
│   │   ├── pattern-matcher.ts      # Regex pattern matching
│   │   ├── command-runner.ts       # Shell command execution
│   │   └── criteria-loader.ts      # Markdown criteria parser
│   │
│   ├── loop/
│   │   ├── index.ts                # Loop exports
│   │   ├── ralph-loop.ts           # Core loop controller
│   │   ├── feedback-builder.ts     # LLM feedback generation
│   │   └── stop-conditions.ts      # Stop condition logic
│   │
│   ├── state/
│   │   ├── index.ts                # State exports
│   │   ├── progress-manager.ts     # Progress persistence
│   │   └── task-sorter.ts          # Dependency resolution
│   │
│   ├── reporters/
│   │   ├── index.ts                # Reporter exports
│   │   ├── types.ts                # Reporter interface
│   │   ├── console.ts              # CLI output with chalk
│   │   ├── markdown.ts             # Markdown report generation
│   │   └── json.ts                 # JSON report output
│   │
│   └── utils/
│       ├── index.ts                # Utility exports
│       ├── git.ts                  # Git operations
│       ├── prompts.ts              # Prompt template handling
│       ├── files.ts                # File utilities
│       └── logger.ts               # Logging utilities
│
├── examples/
│   ├── tasks/
│   │   ├── simple.yaml             # Simple task example
│   │   └── full-project.yaml       # Complex multi-task example
│   └── prompts/
│       ├── default.md              # Default system prompt
│       └── feature.md              # Feature implementation prompt
│
├── tests/
│   ├── config/
│   │   └── loader.test.ts
│   ├── evaluator/
│   │   ├── evaluator.test.ts
│   │   └── pattern-matcher.test.ts
│   ├── loop/
│   │   └── ralph-loop.test.ts
│   ├── state/
│   │   └── task-sorter.test.ts
│   └── fixtures/
│       ├── valid-config.yaml
│       └── criteria.md
│
├── plans/
│   └── ralphy/
│       └── plan.md                 # This file
│
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

---

## Core Types

### Configuration Types

```typescript
// src/types/config.ts

export interface RalphConfig {
  /** Config file format version */
  version: "1.0";
  
  /** Global settings */
  settings: GlobalSettings;
  
  /** Tasks to execute */
  tasks: TaskDefinition[];
}

export interface GlobalSettings {
  /** Model to use (default: "gpt-4.1") */
  model?: string;
  
  /** Working directory for Copilot */
  workDir?: string;
  
  /** Default loop configuration */
  loopDefaults?: LoopConfig;
  
  /** Enable streaming output */
  streaming?: boolean;
  
  /** Auto-commit on task completion */
  autoCommit?: boolean;
  
  /** Permission profile: "locked" | "safe" | "dev" */
  permissionProfile?: PermissionProfile;
  
  /** Custom tools to allow */
  allowTools?: string[];
  
  /** Tools to deny */
  denyTools?: string[];
}

export type PermissionProfile = "locked" | "safe" | "dev";

export interface LoopConfig {
  /** Maximum iterations per task (default: 5) */
  maxIterations: number;
  
  /** Score threshold to pass (0-100, default: 80) */
  acceptanceThreshold: number;
  
  /** Minimum improvement between iterations (default: 5) */
  improvementThreshold: number;
  
  /** Stop on perfect score (default: true) */
  earlyStopOnPerfect: boolean;
  
  /** Include feedback in retry prompts (default: true) */
  includeFeedback: boolean;
}
```

### Task Types

```typescript
// src/types/task.ts

export interface TaskDefinition {
  /** Unique task identifier */
  id: string;
  
  /** Human-readable name */
  name: string;
  
  /** Task description */
  description?: string;
  
  /** Priority (higher = more important, default: 0) */
  priority?: number;
  
  /** The prompt - inline string or path to file */
  prompt: string | PromptFile;
  
  /** Skills to prepend to context */
  skills?: string[];
  
  /** Acceptance criteria for evaluation */
  acceptance: AcceptanceCriteria;
  
  /** Loop config override for this task */
  loop?: Partial<LoopConfig>;
  
  /** Tags for filtering */
  tags?: string[];
  
  /** Dependencies (task IDs that must complete first) */
  dependsOn?: string[];
  
  /** Current task status (runtime) */
  status?: TaskStatus;
}

export interface PromptFile {
  file: string;
}

export type TaskStatus = 
  | "pending" 
  | "in_progress" 
  | "completed" 
  | "failed" 
  | "skipped";

export interface AcceptanceCriteria {
  /** Patterns that MUST appear in output/files */
  expectedPatterns?: string[];
  
  /** Patterns that MUST NOT appear */
  forbiddenPatterns?: string[];
  
  /** Commands to run for validation */
  commands?: ValidationCommand[];
  
  /** Path to acceptance criteria markdown file */
  criteriaFile?: string;
  
  /** Custom evaluator function path */
  customEvaluator?: string;
}

export interface ValidationCommand {
  /** Command to run */
  command: string;
  
  /** Expected exit code (default: 0) */
  expectedExitCode?: number;
  
  /** Patterns to check in output */
  outputPatterns?: string[];
  
  /** Weight for scoring (default: 1) */
  weight?: number;
}
```

### Result Types

```typescript
// src/types/result.ts

export interface TaskResult {
  /** Task identifier */
  taskId: string;
  
  /** Task name */
  taskName: string;
  
  /** Whether task passed acceptance criteria */
  passed: boolean;
  
  /** Final score achieved */
  finalScore: number;
  
  /** All iteration results */
  iterations: IterationResult[];
  
  /** Score improvement from first to last iteration */
  improvement: number;
  
  /** Whether quality threshold was met */
  converged: boolean;
  
  /** Which iteration had the best score */
  bestIteration: number;
  
  /** Why the loop stopped */
  stopReason: StopReason;
  
  /** Total duration in milliseconds */
  totalDurationMs: number;
}

export interface IterationResult {
  /** Iteration number (1-indexed) */
  iteration: number;
  
  /** Score from evaluation (0-100) */
  score: number;
  
  /** Findings from evaluation */
  findings: Finding[];
  
  /** Generated output from Copilot */
  generatedOutput: string;
  
  /** Feedback provided for next iteration */
  feedback: string;
  
  /** Duration of this iteration */
  durationMs: number;
}

export type StopReason =
  | "quality_threshold_met"   // Score >= acceptanceThreshold
  | "perfect_score"           // Score = 100
  | "max_iterations_reached"  // Hit maxIterations limit
  | "no_improvement"          // Improvement < improvementThreshold
  | "score_regression";       // Score decreased from previous

export interface EvaluationResult {
  /** Score from 0-100 */
  score: number;
  
  /** Whether all error-severity findings are resolved */
  passed: boolean;
  
  /** All findings from evaluation */
  findings: Finding[];
  
  /** Patterns that matched correctly */
  matchedCorrect: string[];
  
  /** Patterns that matched incorrectly (anti-patterns found) */
  matchedIncorrect: string[];
  
  /** Results from command executions */
  commandResults: CommandResult[];
}

export interface Finding {
  /** Severity level */
  severity: "error" | "warning" | "info";
  
  /** Source of finding */
  source: "pattern" | "command" | "criteria-file";
  
  /** Rule identifier */
  rule: string;
  
  /** Human-readable message */
  message: string;
  
  /** Suggestion for fixing */
  suggestion?: string;
  
  /** Relevant code snippet */
  codeSnippet?: string;
}

export interface CommandResult {
  /** Command that was run */
  command: string;
  
  /** Exit code returned */
  exitCode: number;
  
  /** Standard output */
  stdout: string;
  
  /** Standard error */
  stderr: string;
  
  /** Whether command passed */
  passed: boolean;
  
  /** Duration in milliseconds */
  duration: number;
}
```

---

## Configuration Schema

### YAML Configuration Example

```yaml
# tasks.yaml
version: "1.0"

settings:
  # Model to use for Copilot
  model: "gpt-4.1"
  
  # Working directory (default: current directory)
  workDir: "."
  
  # Enable streaming output
  streaming: true
  
  # Auto-commit on task completion
  autoCommit: true
  
  # Permission profile for tool access
  # - locked: write only (file edits, no shell)
  # - safe: write + pnpm + git (normal dev workflow)
  # - dev: all tools
  permissionProfile: "safe"
  
  # Default loop configuration
  loopDefaults:
    maxIterations: 5
    acceptanceThreshold: 85
    improvementThreshold: 5
    earlyStopOnPerfect: true
    includeFeedback: true

tasks:
  - id: "implement-auth"
    name: "Implement JWT Authentication"
    description: "Add JWT-based authentication to the Express API"
    priority: 10
    
    # Inline prompt
    prompt: |
      Implement JWT authentication for the Express API:
      
      Requirements:
      - Create auth middleware in src/middleware/auth.ts
      - Add login endpoint POST /api/auth/login
      - Add token verification for protected routes
      - Use environment variables for JWT secret
      
      Use jsonwebtoken package. Follow existing code patterns.
    
    # Or reference a file
    # prompt:
    #   file: "prompts/auth-implementation.md"
    
    # Skills to include in context
    skills:
      - "azure-identity-ts"
    
    # Acceptance criteria
    acceptance:
      # Patterns that MUST appear
      expectedPatterns:
        - "import.*jsonwebtoken"
        - "jwt\\.sign"
        - "jwt\\.verify"
        - "process\\.env\\.JWT"
      
      # Patterns that MUST NOT appear
      forbiddenPatterns:
        - "password.*=.*['\"].*['\"]"  # No hardcoded passwords
        - "secret.*=.*['\"].*['\"]"    # No hardcoded secrets
      
      # Commands to run for validation
      commands:
        - command: "pnpm typecheck"
          expectedExitCode: 0
        - command: "pnpm test -- --grep auth"
          expectedExitCode: 0
          weight: 2  # More important
    
    tags:
      - "auth"
      - "security"
      - "api"

  - id: "add-rate-limiting"
    name: "Add Rate Limiting Middleware"
    priority: 8
    
    # This task depends on auth being complete
    dependsOn:
      - "implement-auth"
    
    prompt: |
      Add rate limiting middleware to the Express app.
      
      Requirements:
      - Use express-rate-limit package
      - Configure 100 requests per 15 minutes per IP
      - Add bypass for authenticated admin users
      - Log rate limit hits to console
    
    acceptance:
      expectedPatterns:
        - "rateLimit"
        - "windowMs"
        - "max:"
      commands:
        - command: "pnpm typecheck"
        - command: "pnpm test"
    
    # Override loop config for this task
    loop:
      maxIterations: 3
      acceptanceThreshold: 90
    
    tags:
      - "security"
      - "middleware"

  - id: "update-readme"
    name: "Update README with Auth Documentation"
    priority: 5
    dependsOn:
      - "implement-auth"
    
    prompt:
      file: "prompts/update-docs.md"
    
    acceptance:
      expectedPatterns:
        - "## Authentication"
        - "JWT"
        - "Bearer"
      # Use markdown criteria file
      criteriaFile: "criteria/readme-criteria.md"
    
    tags:
      - "docs"
```

### Criteria File Format (Markdown)

```markdown
# README Acceptance Criteria

## 1. Structure

### 1.1 ✅ CORRECT: Has authentication section
```markdown
## Authentication

This API uses JWT-based authentication.
```

### 1.2 ❌ INCORRECT: Missing authentication section
```markdown
## API Endpoints

GET /api/users
```

## 2. Content

### 2.1 ✅ CORRECT: Explains token usage
```markdown
Include the token in the Authorization header:
Authorization: Bearer <your-token>
```

### 2.2 ❌ INCORRECT: No token explanation
```markdown
See the code for authentication details.
```
```

---

## Core Features

### 1. Evaluation System

The evaluator uses three strategies that work together:

#### Pattern Matching
- **Expected Patterns**: Regex patterns that MUST appear in output
- **Forbidden Patterns**: Regex patterns that MUST NOT appear
- Supports multiline patterns

#### Command Execution
- Run shell commands (tests, linters, type checks)
- Check exit codes
- Optionally check output patterns
- Weighted scoring

#### Criteria Files
- Markdown files with ✅ CORRECT and ❌ INCORRECT code blocks
- Parsed to extract patterns
- Matched against output

### 2. Scoring System

```
Score Calculation:
─────────────────
Base Score: 100

Deductions:
  - Error findings:      -20 each
  - Warning findings:    -5 each
  - Incorrect patterns:  -15 each

Bonuses:
  - Correct patterns:    +5 each

Command Scoring (30% weight):
  - (passed commands / total commands) × 30

Final Score = max(0, min(100, calculated))
```

### 3. Stop Conditions

| Condition | Description | Action |
|-----------|-------------|--------|
| `quality_threshold_met` | Score >= acceptanceThreshold | Stop, mark passed |
| `perfect_score` | Score = 100 | Stop immediately, mark passed |
| `max_iterations_reached` | Hit maxIterations limit | Stop, use best result |
| `no_improvement` | Improvement < improvementThreshold | Stop, use best result |
| `score_regression` | Score decreased from previous | Stop, use previous best |

### 4. Feedback Builder

When retrying, feedback is appended to the prompt:

```markdown
---

## Feedback from Previous Attempt

Your previous attempt scored 72/100. Please address the following issues:

### ERRORS (Must Fix)
- **[expected-pattern]** Expected pattern not found: `jwt\.verify`
  SUGGESTION: Add JWT token verification logic

### WARNINGS (Should Fix)  
- **[command:pnpm test]** 2 tests failed
  SUGGESTION: Fix failing test cases

### INCORRECT PATTERNS DETECTED
- Found hardcoded secret in auth.ts line 15

---

Generate improved code that fixes these issues while maintaining the original requirements.
```

### 5. State Persistence

Progress is saved to `ralphy-progress.json`:

```json
{
  "configPath": "tasks.yaml",
  "configHash": "abc123def456...",
  "startedAt": "2025-01-15T10:00:00.000Z",
  "updatedAt": "2025-01-15T10:25:00.000Z",
  "completedTasks": ["implement-auth", "add-rate-limiting"],
  "failedTasks": ["update-readme"],
  "taskResults": {
    "implement-auth": {
      "taskId": "implement-auth",
      "status": "completed",
      "score": 92,
      "iterations": 2,
      "stopReason": "quality_threshold_met",
      "completedAt": "2025-01-15T10:15:00.000Z"
    },
    "add-rate-limiting": {
      "taskId": "add-rate-limiting", 
      "status": "completed",
      "score": 95,
      "iterations": 1,
      "stopReason": "quality_threshold_met",
      "completedAt": "2025-01-15T10:20:00.000Z"
    },
    "update-readme": {
      "taskId": "update-readme",
      "status": "failed",
      "score": 68,
      "iterations": 5,
      "stopReason": "max_iterations_reached",
      "completedAt": "2025-01-15T10:25:00.000Z"
    }
  }
}
```

### 6. Dependency Resolution

Tasks are sorted using topological sort with priority ordering:

1. Build dependency graph
2. Detect circular dependencies (error)
3. Sort by dependency order
4. Within each level, sort by priority (higher first)
5. Skip tasks if dependencies failed

---

## CLI Interface

### Commands

```bash
# Main command - run tasks
ralphy run <config-file> [options]

# List tasks in config
ralphy list <config-file> [options]

# Validate config syntax
ralphy validate <config-file>

# Show version
ralphy --version

# Show help
ralphy --help
ralphy run --help
```

### Run Options

| Option | Short | Description | Default |
|--------|-------|-------------|---------|
| `--task <id>` | `-t` | Run specific task by ID | All tasks |
| `--filter <pattern>` | `-f` | Filter tasks by name/tag | None |
| `--resume` | `-r` | Resume from previous run | false |
| `--dry-run` | | Show plan without executing | false |
| `--mock` | | Use mock responses (testing) | false |
| `--verbose` | `-v` | Verbose output | false |
| `--max-iterations <n>` | | Override max iterations | Config value |
| `--threshold <n>` | | Override acceptance threshold | Config value |
| `--no-commit` | | Disable auto-commit | Config value |
| `--output <format>` | `-o` | Output format: text/json/markdown | text |
| `--output-file <path>` | | Write results to file | stdout |

### Examples

```bash
# Run all tasks from config
ralphy run tasks.yaml

# Run with verbose output
ralphy run tasks.yaml -v

# Run specific task
ralphy run tasks.yaml --task implement-auth

# Filter by tag
ralphy run tasks.yaml --filter security

# Resume from previous run
ralphy run tasks.yaml --resume

# Override loop settings
ralphy run tasks.yaml --max-iterations 10 --threshold 90

# Dry run to see execution plan
ralphy run tasks.yaml --dry-run

# Mock mode for testing (no Copilot calls)
ralphy run tasks.yaml --mock

# Output JSON report
ralphy run tasks.yaml --output json --output-file results.json

# Output Markdown report
ralphy run tasks.yaml -o markdown -o report.md

# List tasks
ralphy list tasks.yaml
ralphy list tasks.yaml --format json

# Validate config
ralphy validate tasks.yaml
```

---

## Dependencies

### Production Dependencies

```json
{
  "dependencies": {
    "@github/copilot-sdk": "^0.1.20",
    "commander": "^12.1.0",
    "chalk": "^5.3.0",
    "js-yaml": "^4.1.0",
    "zod": "^3.23.0",
    "simple-git": "^3.25.0"
  }
}
```

### Development Dependencies

```json
{
  "devDependencies": {
    "typescript": "^5.5.0",
    "vitest": "^2.0.0",
    "tsx": "^4.16.0",
    "@types/node": "^20.14.0",
    "@types/js-yaml": "^4.0.9"
  }
}
```

---

## Implementation Phases

### Phase 1: Project Setup & Core Types (Day 1)

**Files to create:**
- `package.json` - Project configuration
- `tsconfig.json` - TypeScript configuration
- `vitest.config.ts` - Test configuration
- `src/types/index.ts` - Type exports
- `src/types/config.ts` - Configuration types
- `src/types/task.ts` - Task types
- `src/types/result.ts` - Result types
- `src/config/defaults.ts` - Default values
- `src/config/schema.ts` - Zod schemas
- `src/config/loader.ts` - Config loading

**Deliverables:**
- [ ] Project initializes with `pnpm install`
- [ ] TypeScript compiles without errors
- [ ] Config loads and validates from YAML/JSON
- [ ] Unit tests for config loading

### Phase 2: Evaluator System (Day 2)

**Files to create:**
- `src/evaluator/index.ts` - Exports
- `src/evaluator/evaluator.ts` - Main evaluator
- `src/evaluator/pattern-matcher.ts` - Regex matching
- `src/evaluator/command-runner.ts` - Shell execution
- `src/evaluator/criteria-loader.ts` - Markdown parsing

**Deliverables:**
- [ ] Pattern matching works for expected/forbidden
- [ ] Commands execute and return results
- [ ] Criteria files parse correctly
- [ ] Score calculation works
- [ ] Unit tests for evaluator

### Phase 3: Copilot Integration (Day 3)

**Files to create:**
- `src/executor/index.ts` - Exports
- `src/executor/types.ts` - Executor interface
- `src/executor/copilot-executor.ts` - SDK integration
- `src/executor/mock-executor.ts` - Mock for testing
- `src/utils/prompts.ts` - Prompt building

**Deliverables:**
- [ ] Copilot client initializes
- [ ] Sessions create and send messages
- [ ] Streaming works
- [ ] Mock executor works for tests
- [ ] Prompt templates render correctly

### Phase 4: Loop Controller (Day 4)

**Files to create:**
- `src/loop/index.ts` - Exports
- `src/loop/ralph-loop.ts` - Main loop
- `src/loop/feedback-builder.ts` - Feedback generation
- `src/loop/stop-conditions.ts` - Stop logic
- `src/state/index.ts` - Exports
- `src/state/progress-manager.ts` - Persistence
- `src/state/task-sorter.ts` - Dependencies

**Deliverables:**
- [ ] Ralph loop executes iterations
- [ ] Stop conditions detect correctly
- [ ] Feedback builds from findings
- [ ] Progress saves/loads from file
- [ ] Dependencies resolve correctly
- [ ] Unit tests for loop

### Phase 5: Runner & CLI (Day 5)

**Files to create:**
- `src/runner.ts` - Main runner class
- `src/index.ts` - CLI entry point
- `src/reporters/index.ts` - Exports
- `src/reporters/types.ts` - Reporter interface
- `src/reporters/console.ts` - CLI output
- `src/reporters/markdown.ts` - MD reports
- `src/reporters/json.ts` - JSON reports
- `src/utils/git.ts` - Git operations

**Deliverables:**
- [ ] Runner orchestrates full flow
- [ ] CLI parses all options
- [ ] Console reporter shows progress
- [ ] JSON/Markdown reports generate
- [ ] Git commits work
- [ ] Integration test with mock

### Phase 6: Examples & Polish (Day 6)

**Files to create:**
- `examples/tasks/simple.yaml`
- `examples/tasks/full-project.yaml`
- `examples/prompts/default.md`
- `examples/prompts/feature.md`
- `README.md`

**Deliverables:**
- [ ] Example configs work end-to-end
- [ ] Error handling is comprehensive
- [ ] Logging is helpful
- [ ] README documents usage
- [ ] All tests pass

---

## Example Usage

### Minimal Example

```yaml
# simple-task.yaml
version: "1.0"

settings:
  model: "gpt-4.1"

tasks:
  - id: "hello-world"
    name: "Create Hello World"
    prompt: "Create a simple hello.ts file that exports a function returning 'Hello, World!'"
    acceptance:
      expectedPatterns:
        - "export.*function"
        - "Hello.*World"
```

```bash
ralphy run simple-task.yaml
```

### Full Project Example

```yaml
# project-setup.yaml
version: "1.0"

settings:
  model: "gpt-4.1"
  workDir: "./my-project"
  streaming: true
  autoCommit: true
  permissionProfile: "safe"
  
  loopDefaults:
    maxIterations: 5
    acceptanceThreshold: 85

tasks:
  - id: "init-project"
    name: "Initialize TypeScript Project"
    priority: 100
    prompt: |
      Initialize a new TypeScript project with:
      - package.json with type: module
      - tsconfig.json with strict mode
      - src/index.ts with a main function
      - Basic .gitignore
    acceptance:
      expectedPatterns:
        - '"type":\\s*"module"'
        - '"strict":\\s*true'
      commands:
        - command: "pnpm install"
        - command: "pnpm exec tsc --noEmit"

  - id: "add-express"
    name: "Add Express Server"
    priority: 90
    dependsOn: ["init-project"]
    prompt:
      file: "prompts/express-setup.md"
    acceptance:
      expectedPatterns:
        - "import.*express"
        - "app\\.listen"
      commands:
        - command: "pnpm typecheck"
        - command: "pnpm test"
          weight: 2

  - id: "add-tests"
    name: "Add Test Framework"
    priority: 80
    dependsOn: ["init-project"]
    prompt: |
      Add vitest as the test framework:
      - Install vitest
      - Add test script to package.json
      - Create tests/example.test.ts with a passing test
    acceptance:
      expectedPatterns:
        - '"test":'
        - "vitest"
        - "expect"
      commands:
        - command: "pnpm test"
```

```bash
# Run all tasks in order
ralphy run project-setup.yaml -v

# Resume if interrupted
ralphy run project-setup.yaml --resume

# Generate report
ralphy run project-setup.yaml -o markdown --output-file report.md
```

---

## Success Criteria

The implementation is complete when:

1. **Core Functionality**
   - [ ] Config loads from YAML/JSON with validation
   - [ ] Tasks execute via Copilot SDK
   - [ ] Evaluation scores output correctly
   - [ ] Ralph loop iterates with feedback
   - [ ] Stop conditions work as specified

2. **Reliability**
   - [ ] Progress persists and resumes correctly
   - [ ] Dependencies resolve in correct order
   - [ ] Failed dependencies skip dependent tasks
   - [ ] Errors are handled gracefully

3. **Usability**
   - [ ] CLI is intuitive with good help text
   - [ ] Console output is clear and colorful
   - [ ] Reports are informative
   - [ ] Examples work out of the box

4. **Quality**
   - [ ] TypeScript compiles with strict mode
   - [ ] Unit tests cover core logic
   - [ ] Integration test with mock executor
   - [ ] Documentation is complete

---

## References

- [soderlind/ralph](https://github.com/soderlind/ralph) - Original Ralph runner
- [microsoft/agent-skills](https://github.com/microsoft/agent-skills) - Ralph Loop and test harness
- [Sensei Skill](https://github.com/microsoft/GitHub-Copilot-for-Azure/tree/main/.github/skills/sensei) - Skill improvement pattern
- [GitHub Copilot SDK](https://github.com/github/copilot-sdk) - Official SDK documentation
- [Ralph Wiggum Technique](https://www.humanlayer.dev/blog/brief-history-of-ralph) - Background on the pattern
