import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { writeFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { Evaluator, evaluate } from "../../src/evaluator/evaluator.js";
import type { AcceptanceCriteria } from "../../src/types/task.js";

const TEST_DIR = path.join(process.cwd(), "tests", "fixtures", "evaluator-test");

describe("Evaluator", () => {
  describe("pattern matching only", () => {
    it("should pass when all expected patterns are found", async () => {
      const content = `
        import express from "express";
        const app = express();
        app.listen(3000);
      `;

      const criteria: AcceptanceCriteria = {
        expectedPatterns: ["import.*express", "app\\.listen"],
      };

      const result = await evaluate(content, criteria);

      expect(result.passed).toBe(true);
      expect(result.score).toBeGreaterThan(80);
      expect(result.matchedCorrect).toHaveLength(2);
      expect(result.findings).toHaveLength(0);
    });

    it("should fail when expected patterns are missing", async () => {
      const content = "const x = 1;";

      const criteria: AcceptanceCriteria = {
        expectedPatterns: ["import.*express"],
      };

      const result = await evaluate(content, criteria);

      expect(result.passed).toBe(false);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0].rule).toBe("expected-pattern");
    });

    it("should fail when forbidden patterns are found", async () => {
      const content = `
        const password = "hardcoded123";
      `;

      const criteria: AcceptanceCriteria = {
        forbiddenPatterns: ['password\\s*=\\s*["\']'],
      };

      const result = await evaluate(content, criteria);

      expect(result.passed).toBe(false);
      expect(result.matchedIncorrect).toHaveLength(1);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0].rule).toBe("forbidden-pattern");
    });

    it("should calculate correct score with mixed results", async () => {
      const content = `
        import jwt from "jsonwebtoken";
        const secret = "hardcoded";
      `;

      const criteria: AcceptanceCriteria = {
        expectedPatterns: ["import.*jsonwebtoken", "jwt\\.verify"],
        forbiddenPatterns: ["hardcoded"],
      };

      const result = await evaluate(content, criteria);

      // One expected found (+5), one expected missing (-20), one forbidden found (-20, -15)
      // Base 100 + 5 - 20 - 20 - 15 = 50
      expect(result.score).toBeLessThan(80);
      expect(result.passed).toBe(false);
    });
  });

  describe("command execution", () => {
    it("should pass when all commands succeed", async () => {
      const criteria: AcceptanceCriteria = {
        commands: [
          { command: "echo success" },
          { command: "echo another" },
        ],
      };

      const result = await evaluate("any content", criteria);

      expect(result.commandResults).toHaveLength(2);
      expect(result.commandResults.every((r) => r.passed)).toBe(true);
    });

    it("should fail when commands fail", async () => {
      const criteria: AcceptanceCriteria = {
        commands: [{ command: "exit 1" }],
      };

      const result = await evaluate("any content", criteria);

      expect(result.passed).toBe(false);
      expect(result.commandResults[0].passed).toBe(false);
      expect(result.findings.some((f) => f.source === "command")).toBe(true);
    });

    it("should weight command scores correctly", async () => {
      const criteria: AcceptanceCriteria = {
        expectedPatterns: [],
        commands: [
          { command: "echo pass", weight: 1 },
          { command: "exit 1", weight: 1 },
        ],
      };

      const result = await evaluate("content", criteria);

      // Pattern score: 100 (no patterns)
      // Command score: 50% (1 of 2 pass)
      // Weighted: 100 * 0.7 + 50 * 0.3 = 70 + 15 = 85
      expect(result.score).toBeGreaterThanOrEqual(80);
    });
  });

  describe("score calculation", () => {
    it("should return 100 for perfect content", async () => {
      const content = `
        import express from "express";
        const app = express();
      `;

      const criteria: AcceptanceCriteria = {
        expectedPatterns: ["import.*express"],
      };

      const result = await evaluate(content, criteria);

      // Base 100 + 5 (one correct pattern) = 100 (clamped)
      expect(result.score).toBe(100);
    });

    it("should clamp score to 0-100 range", async () => {
      const content = "xyz"; // Content that won't match any expected patterns

      const criteria: AcceptanceCriteria = {
        expectedPatterns: ["pattern1", "pattern2", "pattern3", "pattern4", "pattern5", "pattern6"],
      };

      const result = await evaluate(content, criteria);

      // Base 100 - 20*6 = -20, clamped to 0
      // With 6 missing patterns (6 error findings), score should be 0
      expect(result.score).toBe(0);
    });

    it("should give bonus for matched correct patterns", async () => {
      const content = "pattern1 pattern2 pattern3";

      const criteria: AcceptanceCriteria = {
        expectedPatterns: ["pattern1", "pattern2", "pattern3"],
      };

      const result = await evaluate(content, criteria);

      // Base 100 + 5*3 = 115, clamped to 100
      expect(result.score).toBe(100);
    });
  });

  describe("combined evaluation", () => {
    it("should evaluate patterns and commands together", async () => {
      const content = `
        import express from "express";
        const app = express();
      `;

      const criteria: AcceptanceCriteria = {
        expectedPatterns: ["import.*express"],
        commands: [{ command: "echo test" }],
      };

      const result = await evaluate(content, criteria);

      expect(result.matchedCorrect).toHaveLength(1);
      expect(result.commandResults).toHaveLength(1);
      expect(result.commandResults[0].passed).toBe(true);
      expect(result.passed).toBe(true);
    });
  });
});

describe("Evaluator class", () => {
  it("should accept custom options", async () => {
    const evaluator = new Evaluator({
      cwd: process.cwd(),
      commandTimeout: 5000,
    });

    const result = await evaluator.evaluate("content", {
      expectedPatterns: ["content"],
    });

    expect(result.passed).toBe(true);
  });

  it("should accept custom scoring weights", async () => {
    const evaluator = new Evaluator({}, { commands: 0.5, patterns: 0.5 });

    const result = await evaluator.evaluate("content", {
      expectedPatterns: ["content"],
      commands: [{ command: "echo test" }],
    });

    expect(result.score).toBeGreaterThan(80);
  });
});

describe("criteria file evaluation", () => {
  beforeAll(async () => {
    await mkdir(TEST_DIR, { recursive: true });
  });

  afterAll(async () => {
    await rm(TEST_DIR, { recursive: true, force: true });
  });

  it("should evaluate content against criteria file", async () => {
    const criteriaPath = path.join(TEST_DIR, "criteria.md");
    const criteriaContent = `
### 1.1 ✅ CORRECT: Has express import
\`\`\`typescript
import express from "express";
\`\`\`

### 2.1 ❌ INCORRECT: Hardcoded password
\`\`\`typescript
const password = "secret";
\`\`\`
`;

    await writeFile(criteriaPath, criteriaContent, "utf-8");

    const content = `
      import express from "express";
      const app = express();
    `;

    const evaluator = new Evaluator();
    const result = await evaluator.evaluate(content, {
      criteriaFile: criteriaPath,
    });

    expect(result.matchedCorrect).toContain("criteria:1.1");
    expect(result.matchedIncorrect).toHaveLength(0);
  });

  it("should detect incorrect patterns from criteria file", async () => {
    const criteriaPath = path.join(TEST_DIR, "criteria2.md");
    const criteriaContent = `
### 2.1 ❌ INCORRECT: Hardcoded password
\`\`\`typescript
const password = "secret";
\`\`\`
`;

    await writeFile(criteriaPath, criteriaContent, "utf-8");

    const content = `
      const password = "secret";
    `;

    const evaluator = new Evaluator();
    const result = await evaluator.evaluate(content, {
      criteriaFile: criteriaPath,
    });

    expect(result.matchedIncorrect).toContain("criteria:2.1");
    expect(result.passed).toBe(false);
  });
});
