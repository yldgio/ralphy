/**
 * Tests for prompt utilities
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { writeFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import {
  isPromptFile,
  loadPromptFile,
  resolvePrompt,
  loadSkills,
  buildPrompt,
  buildFeedback,
  replaceVariables,
  extractVariables,
  PromptError,
} from "../../src/utils/prompts.js";
import type { TaskDefinition } from "../../src/types/task.js";
import type { Finding } from "../../src/types/result.js";

// Helper to create a minimal task definition
function createTask(
  prompt: string | { file: string },
  overrides: Partial<TaskDefinition> = {}
): TaskDefinition {
  return {
    id: "test-task",
    name: "Test Task",
    prompt,
    acceptance: {},
    ...overrides,
  };
}

describe("isPromptFile", () => {
  it("should return true for prompt file objects", () => {
    expect(isPromptFile({ file: "test.md" })).toBe(true);
  });

  it("should return false for string prompts", () => {
    expect(isPromptFile("This is a prompt")).toBe(false);
  });

  it("should return false for empty string", () => {
    expect(isPromptFile("")).toBe(false);
  });
});

describe("loadPromptFile", () => {
  const testDir = path.join(process.cwd(), "test-prompts-temp");

  beforeEach(async () => {
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  it("should load prompt from file", async () => {
    const filePath = path.join(testDir, "test.md");
    await writeFile(filePath, "Test prompt content");

    const content = await loadPromptFile({ file: filePath });
    expect(content).toBe("Test prompt content");
  });

  it("should resolve relative paths", async () => {
    const filePath = path.join(testDir, "relative.md");
    await writeFile(filePath, "Relative content");

    const content = await loadPromptFile({ file: "relative.md" }, testDir);
    expect(content).toBe("Relative content");
  });

  it("should throw PromptError for missing file", async () => {
    await expect(loadPromptFile({ file: "nonexistent.md" }, testDir)).rejects.toThrow(
      PromptError
    );
  });
});

describe("resolvePrompt", () => {
  const testDir = path.join(process.cwd(), "test-prompts-temp");

  beforeEach(async () => {
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  it("should return string prompt as-is", async () => {
    const task = createTask("Inline prompt");
    const result = await resolvePrompt(task);
    expect(result).toBe("Inline prompt");
  });

  it("should load prompt from file", async () => {
    const filePath = path.join(testDir, "prompt.md");
    await writeFile(filePath, "File prompt content");

    const task = createTask({ file: filePath });
    const result = await resolvePrompt(task);
    expect(result).toBe("File prompt content");
  });
});

describe("loadSkills", () => {
  const testDir = path.join(process.cwd(), "test-skills-temp");

  beforeEach(async () => {
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  it("should return empty string for empty skills array", async () => {
    const result = await loadSkills([]);
    expect(result).toBe("");
  });

  it("should load and combine skill files", async () => {
    await writeFile(path.join(testDir, "skill1.md"), "Skill 1 content");
    await writeFile(path.join(testDir, "skill2.md"), "Skill 2 content");

    const result = await loadSkills(["skill1.md", "skill2.md"], testDir);

    expect(result).toContain("# Skill: skill1.md");
    expect(result).toContain("Skill 1 content");
    expect(result).toContain("# Skill: skill2.md");
    expect(result).toContain("Skill 2 content");
  });

  it("should continue on missing skill file with warning", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    await writeFile(path.join(testDir, "exists.md"), "Existing skill");

    const result = await loadSkills(["exists.md", "missing.md"], testDir);

    expect(result).toContain("Existing skill");
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
  });
});

describe("buildPrompt", () => {
  const testDir = path.join(process.cwd(), "test-build-temp");

  beforeEach(async () => {
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  it("should build prompt from task", async () => {
    const task = createTask("Main prompt");
    const result = await buildPrompt(task);
    expect(result).toBe("Main prompt");
  });

  it("should prepend skills", async () => {
    await writeFile(path.join(testDir, "skill.md"), "Skill content");

    const task = createTask("Main prompt", { skills: ["skill.md"] });
    const result = await buildPrompt(task, { basePath: testDir });

    expect(result).toContain("Skill content");
    expect(result).toContain("Main prompt");
    expect(result.indexOf("Skill")).toBeLessThan(result.indexOf("Main"));
  });

  it("should add additional context", async () => {
    const task = createTask("Main prompt");
    const result = await buildPrompt(task, {
      additionalContext: "Context info",
    });

    expect(result).toContain("Context info");
    expect(result).toContain("Main prompt");
  });

  it("should append feedback", async () => {
    const task = createTask("Main prompt");
    const result = await buildPrompt(task, {
      feedback: "Previous feedback",
    });

    expect(result).toContain("Previous feedback");
    expect(result.indexOf("Main")).toBeLessThan(result.indexOf("feedback"));
  });

  it("should combine all parts in correct order", async () => {
    await writeFile(path.join(testDir, "skill.md"), "Skill");

    const task = createTask("Main", { skills: ["skill.md"] });
    const result = await buildPrompt(task, {
      basePath: testDir,
      additionalContext: "Context",
      feedback: "Feedback",
    });

    const skillIdx = result.indexOf("Skill");
    const contextIdx = result.indexOf("Context");
    const mainIdx = result.indexOf("Main");
    const feedbackIdx = result.indexOf("Feedback");

    expect(skillIdx).toBeLessThan(contextIdx);
    expect(contextIdx).toBeLessThan(mainIdx);
    expect(mainIdx).toBeLessThan(feedbackIdx);
  });
});

describe("buildFeedback", () => {
  it("should build feedback with score", () => {
    const findings: Finding[] = [];
    const result = buildFeedback(findings, 75, 85);

    expect(result).toContain("75/100");
    expect(result).toContain("Target score is **85**");
  });

  it("should group errors", () => {
    const findings: Finding[] = [
      {
        severity: "error",
        source: "pattern",
        rule: "expected-pattern",
        message: "Missing pattern",
        suggestion: "Add the pattern",
      },
    ];

    const result = buildFeedback(findings, 70, 80);

    expect(result).toContain("### ERRORS (Must Fix)");
    expect(result).toContain("[expected-pattern]");
    expect(result).toContain("Missing pattern");
    expect(result).toContain("SUGGESTION: Add the pattern");
  });

  it("should group warnings", () => {
    const findings: Finding[] = [
      {
        severity: "warning",
        source: "command",
        rule: "command:pnpm test",
        message: "Tests failed",
      },
    ];

    const result = buildFeedback(findings, 80, 90);

    expect(result).toContain("### WARNINGS (Should Fix)");
    expect(result).toContain("[command:pnpm test]");
  });

  it("should group info", () => {
    const findings: Finding[] = [
      {
        severity: "info",
        source: "criteria-file",
        rule: "info-rule",
        message: "Info message",
      },
    ];

    const result = buildFeedback(findings, 90, 95);

    expect(result).toContain("### INFO");
    expect(result).toContain("Info message");
  });

  it("should include code snippets", () => {
    const findings: Finding[] = [
      {
        severity: "error",
        source: "pattern",
        rule: "forbidden-pattern",
        message: "Found forbidden code",
        codeSnippet: "const secret = 'password123'",
      },
    ];

    const result = buildFeedback(findings, 60, 80);

    expect(result).toContain("CODE:");
    expect(result).toContain("const secret");
  });

  it("should end with improvement instruction", () => {
    const result = buildFeedback([], 50, 80);

    expect(result).toContain("Generate improved code");
    expect(result).toContain("fixes these issues");
  });
});

describe("replaceVariables", () => {
  it("should replace mustache-style variables", () => {
    const template = "Hello {{name}}, welcome to {{place}}!";
    const result = replaceVariables(template, {
      name: "World",
      place: "Earth",
    });

    expect(result).toBe("Hello World, welcome to Earth!");
  });

  it("should replace dollar-style variables", () => {
    const template = "User: ${user}, Role: ${role}";
    const result = replaceVariables(template, {
      user: "admin",
      role: "superuser",
    });

    expect(result).toBe("User: admin, Role: superuser");
  });

  it("should handle mixed variable styles", () => {
    const template = "{{greeting}} ${name}!";
    const result = replaceVariables(template, {
      greeting: "Hello",
      name: "World",
    });

    expect(result).toBe("Hello World!");
  });

  it("should handle whitespace in variables", () => {
    const template = "{{ spaced }} and ${ another }";
    const result = replaceVariables(template, {
      spaced: "value1",
      another: "value2",
    });

    expect(result).toBe("value1 and value2");
  });

  it("should leave unknown variables unchanged", () => {
    const template = "Hello {{unknown}}!";
    const result = replaceVariables(template, {});

    expect(result).toBe("Hello {{unknown}}!");
  });

  it("should handle multiple occurrences", () => {
    const template = "{{x}} + {{x}} = {{x}}{{x}}";
    const result = replaceVariables(template, { x: "1" });

    expect(result).toBe("1 + 1 = 11");
  });
});

describe("extractVariables", () => {
  it("should extract mustache-style variables", () => {
    const template = "Hello {{name}}, welcome to {{place}}!";
    const vars = extractVariables(template);

    expect(vars).toContain("name");
    expect(vars).toContain("place");
    expect(vars).toHaveLength(2);
  });

  it("should extract dollar-style variables", () => {
    const template = "User: ${user}, Role: ${role}";
    const vars = extractVariables(template);

    expect(vars).toContain("user");
    expect(vars).toContain("role");
  });

  it("should deduplicate variables", () => {
    const template = "{{x}} + {{x}} = ${x}";
    const vars = extractVariables(template);

    expect(vars).toContain("x");
    expect(vars).toHaveLength(1);
  });

  it("should handle whitespace in variables", () => {
    const template = "{{ spaced }} ${ another }";
    const vars = extractVariables(template);

    expect(vars).toContain("spaced");
    expect(vars).toContain("another");
  });

  it("should return empty array for no variables", () => {
    const template = "No variables here!";
    const vars = extractVariables(template);

    expect(vars).toHaveLength(0);
  });

  it("should handle empty string", () => {
    const vars = extractVariables("");
    expect(vars).toHaveLength(0);
  });
});
