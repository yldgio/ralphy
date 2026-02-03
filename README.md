# Ralphy

A TypeScript CLI tool that runs agentic development tasks using the GitHub Copilot SDK with iterative quality improvement.

## Overview

Ralphy automates software development tasks by:

1. **Executing tasks** via GitHub Copilot SDK with customizable prompts
2. **Evaluating results** against acceptance criteria (pattern matching, command execution)
3. **Iterating with feedback** until quality thresholds are met
4. **Managing dependencies** between tasks with proper ordering
5. **Tracking progress** for resumable execution

## Installation

```bash
# Clone the repository
git clone https://github.com/anthropics/ralphy.git
cd ralphy

# Install dependencies
pnpm install

# Build
pnpm build

# Link globally (optional)
pnpm link --global
```

## Quick Start

### 1. Create a task configuration

```yaml
# tasks.yaml
version: "1.0"

settings:
  model: "gpt-4.1"
  workDir: "./output"

  loopDefaults:
    maxIterations: 5
    acceptanceThreshold: 85

tasks:
  - id: "hello-world"
    name: "Create Hello World"
    prompt: |
      Create a hello.ts file that exports a greet function
      taking a name parameter and returning "Hello, {name}!"
    acceptance:
      expectedPatterns:
        - "export.*function.*greet"
        - "Hello"
```

### 2. Run the tasks

```bash
ralphy run tasks.yaml
```

### 3. View the results

```bash
# Generate a markdown report
ralphy run tasks.yaml --output markdown --output-file report.md

# Output as JSON
ralphy run tasks.yaml --output json
```

## CLI Commands

### `ralphy run <config>`

Execute tasks from a configuration file.

```bash
# Basic execution
ralphy run tasks.yaml

# Run with verbose output
ralphy run tasks.yaml --verbose

# Run a specific task
ralphy run tasks.yaml --task hello-world

# Filter tasks by tag or name
ralphy run tasks.yaml --filter security

# Resume from previous state
ralphy run tasks.yaml --resume

# Dry run (don't execute, just validate)
ralphy run tasks.yaml --dry-run

# Use mock executor (for testing)
ralphy run tasks.yaml --mock
```

**Options:**

| Option | Description |
|--------|-------------|
| `-t, --task <id>` | Run only the specified task |
| `-f, --filter <pattern>` | Filter tasks by name, tag, or ID |
| `--resume` | Resume from previous progress |
| `--dry-run` | Validate config without executing |
| `--mock` | Use mock executor instead of Copilot |
| `-v, --verbose` | Enable verbose output |
| `-o, --output <format>` | Output format: text, json, markdown |
| `--output-file <path>` | Write report to file |
| `--no-commit` | Disable auto-commit even if enabled in config |

### `ralphy validate <config>`

Validate a configuration file without executing.

```bash
ralphy validate tasks.yaml
```

### `ralphy list <config>`

List tasks from a configuration file.

```bash
# List in table format
ralphy list tasks.yaml

# List as JSON
ralphy list tasks.yaml --format json
```

## Configuration Reference

### Config File Structure

```yaml
version: "1.0"

settings:
  # Required: Model to use
  model: "gpt-4.1"
  
  # Working directory for task execution
  workDir: "."
  
  # Enable streaming responses
  streaming: true
  
  # Auto-commit after successful tasks
  autoCommit: false
  
  # Permission profile: safe, standard, unrestricted
  permissionProfile: "safe"
  
  # Default loop settings for all tasks
  loopDefaults:
    maxIterations: 5
    acceptanceThreshold: 85
    improvementThreshold: 5
    earlyStopOnPerfect: true
    includeFeedback: true

tasks:
  - id: "task-id"
    name: "Task Name"
    description: "Optional description"
    priority: 10
    dependsOn: ["other-task-id"]
    
    # Prompt can be inline or from file
    prompt: "Inline prompt text"
    # OR
    prompt:
      file: "prompts/task-prompt.md"
    
    # Acceptance criteria
    acceptance:
      expectedPatterns:
        - "regex pattern"
      forbiddenPatterns:
        - "pattern to avoid"
      commands:
        - command: "pnpm test"
          expectedExitCode: 0
          weight: 2
    
    # Optional: Override loop settings per task
    loop:
      maxIterations: 3
      acceptanceThreshold: 90
    
    # Optional: Tags for filtering
    tags:
      - "feature"
      - "api"
```

### Acceptance Criteria

#### Pattern Matching

```yaml
acceptance:
  # Patterns that MUST be present (regex)
  expectedPatterns:
    - "export.*function"
    - "interface\\s+\\w+"
  
  # Patterns that MUST NOT be present (regex)
  forbiddenPatterns:
    - "console\\.log"
    - "any"
```

#### Command Execution

```yaml
acceptance:
  commands:
    - command: "pnpm typecheck"
      expectedExitCode: 0      # Default: 0
      weight: 1                # Scoring weight (default: 1)
      timeout: 30000           # Timeout in ms (default: 30000)
    
    - command: "pnpm test"
      weight: 2                # Worth twice as much in scoring
```

### Task Dependencies

Tasks can depend on other tasks. Dependencies are resolved automatically:

```yaml
tasks:
  - id: "setup"
    name: "Initialize Project"
    prompt: "..."

  - id: "add-feature"
    name: "Add Feature"
    dependsOn: ["setup"]
    prompt: "..."

  - id: "add-tests"
    name: "Add Tests"
    dependsOn: ["setup", "add-feature"]
    prompt: "..."
```

Ralphy will:
- Execute tasks in dependency order
- Skip dependent tasks if a dependency fails
- Detect circular dependencies

### Loop Settings

The "Ralph Loop" iterates until acceptance criteria are met:

```yaml
loopDefaults:
  # Maximum iterations before giving up
  maxIterations: 5
  
  # Score threshold (0-100) to consider task passed
  acceptanceThreshold: 85
  
  # Minimum improvement required to continue
  improvementThreshold: 5
  
  # Stop immediately on 100% score
  earlyStopOnPerfect: true
  
  # Include evaluation feedback in retry prompts
  includeFeedback: true
```

## Examples

See the `examples/` directory for complete examples:

- `examples/tasks/simple.yaml` - Minimal single-task example
- `examples/tasks/full-project.yaml` - Multi-task project with dependencies
- `examples/prompts/default.md` - Default system prompt template
- `examples/prompts/feature.md` - Feature implementation prompt template

### Running Examples

```bash
# Simple example
ralphy run examples/tasks/simple.yaml --mock --verbose

# Full project example (with mock executor)
ralphy run examples/tasks/full-project.yaml --mock --verbose

# Validate configuration
ralphy validate examples/tasks/full-project.yaml
```

## Architecture

```
src/
├── index.ts              # CLI entry point
├── runner.ts             # Main RalphRunner orchestrator
├── config/               # Configuration loading and validation
├── evaluator/            # Acceptance criteria evaluation
├── executor/             # Task execution (Copilot, Mock)
├── loop/                 # Ralph Loop (iterate with feedback)
├── state/                # Progress tracking, dependency sorting
├── reporters/            # Output formatting (console, markdown, json)
└── utils/                # Shared utilities (git, prompts)
```

### Key Components

- **ConfigLoader**: Loads and validates YAML/JSON configuration files
- **TaskEvaluator**: Evaluates task output against acceptance criteria
- **CopilotExecutor**: Executes tasks via GitHub Copilot SDK
- **MockExecutor**: Test executor with configurable responses
- **RalphLoop**: Iterates execution until acceptance threshold met
- **TaskSorter**: Topological sort of tasks by dependencies
- **ProgressManager**: Persists and resumes execution state
- **Reporters**: Format output for console, markdown, or JSON

## Development

### Setup

```bash
pnpm install
```

### Commands

```bash
# Run tests
pnpm test

# Run tests in watch mode
pnpm test:watch

# Type check
pnpm typecheck

# Build
pnpm build

# Run CLI in development
pnpm dev run examples/tasks/simple.yaml --mock
```

### Testing

```bash
# Run all tests
pnpm test

# Run specific test file
pnpm test tests/runner.test.ts

# Run with coverage
pnpm test --coverage
```

## Troubleshooting

### Common Issues

#### "Configuration file not found"

```
✗ tasks.yaml is invalid
  - Configuration file not found: tasks.yaml
```

**Solution**: Ensure the config file path is correct and the file exists. Use an absolute path or run from the directory containing the config.

#### "Invalid literal value, expected 1.0"

```
✗ tasks.yaml is invalid
  - version: Invalid literal value, expected "1.0"
```

**Solution**: Your config file must include `version: "1.0"` at the top level.

#### "Circular dependency detected"

```
Error: Circular dependency detected: task-a -> task-b -> task-a
```

**Solution**: Review your `dependsOn` fields and remove the circular reference. Tasks cannot depend on each other directly or indirectly.

#### "Task X skipped: dependency_failed"

**Solution**: A task this one depends on failed to meet its acceptance criteria. Fix the failing dependency first, or use `--task <id>` to run tasks individually.

#### Pattern not matching as expected

**Solution**: Patterns use JavaScript regex syntax. Common fixes:
- Escape special characters: `\.` instead of `.`
- Use `\\s` for whitespace in YAML (single `\` gets consumed)
- Test patterns at [regex101.com](https://regex101.com) with JavaScript flavor

#### Command times out

**Solution**: The default timeout is 30 seconds. For long-running commands, increase the timeout:

```yaml
commands:
  - command: "pnpm test"
    timeout: 120000  # 2 minutes
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GITHUB_TOKEN` | GitHub token for Copilot SDK authentication | Required |
| `RALPHY_WORK_DIR` | Override working directory | Config `workDir` or `.` |
| `RALPHY_MODEL` | Override model | Config `model` or `gpt-4.1` |

### Debug Mode

For verbose output including evaluation details:

```bash
ralphy run tasks.yaml --verbose
```

For even more detail, set the DEBUG environment variable:

```bash
DEBUG=ralphy:* ralphy run tasks.yaml
```

### Getting Help

- Check the [examples](./examples/) directory for working configurations
- Run `ralphy validate <config>` to check for configuration errors
- Use `ralphy list <config>` to verify task dependencies

## License

MIT
