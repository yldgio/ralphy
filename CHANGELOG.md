# Changelog

All notable changes to Ralphy will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2025-02-03

### Added

#### Core Features
- **Configuration System**: YAML/JSON config loading with Zod schema validation
- **Task Execution**: Execute tasks via GitHub Copilot SDK with customizable prompts
- **Ralph Loop**: Iterative execution with feedback until quality thresholds are met
- **Evaluation System**: Score task output against acceptance criteria
  - Pattern matching (expected and forbidden patterns)
  - Command execution validation
  - Criteria file parsing (markdown format)
- **Dependency Management**: Topological sorting with cycle detection
- **Progress Tracking**: Resumable execution with persisted state

#### CLI Commands
- `ralphy run <config>` - Execute tasks from configuration file
- `ralphy validate <config>` - Validate configuration without executing
- `ralphy list <config>` - List tasks with dependency info

#### CLI Options
- `--task <id>` - Run specific task by ID
- `--filter <pattern>` - Filter tasks by name, tag, or ID
- `--resume` - Resume from previous progress
- `--dry-run` - Show execution plan without running
- `--mock` - Use mock executor for testing
- `--verbose` - Enable detailed output
- `--output <format>` - Output format (text, json, markdown)
- `--output-file <path>` - Write report to file
- `--no-commit` - Disable auto-commit

#### Reporters
- **ConsoleReporter**: Colored CLI output with progress indicators
- **MarkdownReporter**: Generate markdown reports with summary tables
- **JsonReporter**: Structured JSON output for programmatic use

#### Executors
- **CopilotExecutor**: Production executor using GitHub Copilot SDK
- **MockExecutor**: Test executor with configurable responses

#### Examples
- `examples/tasks/simple.yaml` - Minimal single-task example
- `examples/tasks/full-project.yaml` - Multi-task project with dependencies
- `examples/prompts/default.md` - Default system prompt template
- `examples/prompts/feature.md` - Feature implementation prompt
- `examples/prompts/express-setup.md` - Express server setup prompt

#### Documentation
- Comprehensive README with installation, usage, and configuration reference
- AGENTS.md with coding guidelines
- Implementation plan in plans/ralphy/plan.md

#### Testing
- 348 unit and integration tests
- Full test coverage for core modules
- End-to-end integration tests with mock executor

### Technical Details

- TypeScript with strict mode
- ES modules (ESM)
- Node.js 18+ required
- Dependencies:
  - `@github/copilot-sdk` - Copilot integration
  - `commander` - CLI framework
  - `chalk` - Terminal colors
  - `zod` - Schema validation
  - `js-yaml` - YAML parsing
  - `simple-git` - Git operations

[0.1.0]: https://github.com/anthropics/ralphy/releases/tag/v0.1.0
