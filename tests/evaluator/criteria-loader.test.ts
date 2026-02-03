import { describe, it, expect, beforeAll } from "vitest";
import { writeFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import {
  loadCriteriaFile,
  parseCriteriaContent,
  evaluateCriteria,
} from "../../src/evaluator/criteria-loader.js";

const TEST_DIR = path.join(process.cwd(), "tests", "fixtures", "criteria-test");

describe("parseCriteriaContent", () => {
  it("should parse CORRECT criteria with code blocks", () => {
    const markdown = `
# Test Criteria

## 1. Structure

### 1.1 ✅ CORRECT: Has import statement
\`\`\`typescript
import express from "express";
\`\`\`
`;

    const result = parseCriteriaContent(markdown);

    expect(result.criteria).toHaveLength(1);
    expect(result.criteria[0].isCorrect).toBe(true);
    expect(result.criteria[0].title).toBe("Has import statement");
    expect(result.criteria[0].codeBlock).toContain("import express");
    expect(result.correctPatterns).toHaveLength(1);
    expect(result.incorrectPatterns).toHaveLength(0);
  });

  it("should parse INCORRECT criteria with code blocks", () => {
    const markdown = `
### 2.1 ❌ INCORRECT: Hardcoded password
\`\`\`typescript
const password = "secret123";
\`\`\`
`;

    const result = parseCriteriaContent(markdown);

    expect(result.criteria).toHaveLength(1);
    expect(result.criteria[0].isCorrect).toBe(false);
    expect(result.criteria[0].title).toBe("Hardcoded password");
    expect(result.incorrectPatterns).toHaveLength(1);
    expect(result.correctPatterns).toHaveLength(0);
  });

  it("should parse multiple criteria", () => {
    const markdown = `
# README Acceptance Criteria

## 1. Structure

### 1.1 ✅ CORRECT: Has authentication section
\`\`\`markdown
## Authentication

This API uses JWT-based authentication.
\`\`\`

### 1.2 ❌ INCORRECT: Missing authentication section
\`\`\`markdown
## API Endpoints

GET /api/users
\`\`\`

## 2. Content

### 2.1 ✅ CORRECT: Explains token usage
\`\`\`markdown
Authorization: Bearer <your-token>
\`\`\`
`;

    const result = parseCriteriaContent(markdown);

    expect(result.criteria).toHaveLength(3);
    expect(result.correctPatterns).toHaveLength(2);
    expect(result.incorrectPatterns).toHaveLength(1);
  });

  it("should capture language from code blocks", () => {
    const markdown = `
### 1.1 ✅ CORRECT: TypeScript function
\`\`\`typescript
function hello(): string {
  return "world";
}
\`\`\`
`;

    const result = parseCriteriaContent(markdown);

    expect(result.criteria[0].language).toBe("typescript");
  });

  it("should handle code blocks without language", () => {
    const markdown = `
### 1.1 ✅ CORRECT: Plain code
\`\`\`
some code here
\`\`\`
`;

    const result = parseCriteriaContent(markdown);

    expect(result.criteria[0].language).toBeUndefined();
  });

  it("should handle empty markdown", () => {
    const result = parseCriteriaContent("");

    expect(result.criteria).toHaveLength(0);
    expect(result.correctPatterns).toHaveLength(0);
    expect(result.incorrectPatterns).toHaveLength(0);
  });

  it("should handle markdown without criteria", () => {
    const markdown = `
# Just a heading

Some regular content without criteria markers.

\`\`\`javascript
// This code block has no criteria header
console.log("hello");
\`\`\`
`;

    const result = parseCriteriaContent(markdown);

    expect(result.criteria).toHaveLength(0);
  });
});

describe("evaluateCriteria", () => {
  it("should match correct patterns in content", () => {
    const content = `
import express from "express";
const app = express();
    `;

    const criteriaResult = parseCriteriaContent(`
### 1.1 ✅ CORRECT: Has express import
\`\`\`typescript
import express from "express";
\`\`\`
`);

    const result = evaluateCriteria(content, criteriaResult);

    expect(result.matchedCorrect).toContain("1.1");
    expect(result.missingCorrect).toHaveLength(0);
    expect(result.findings).toHaveLength(0);
  });

  it("should report missing correct patterns", () => {
    const content = "const x = 1;";

    const criteriaResult = parseCriteriaContent(`
### 1.1 ✅ CORRECT: Has express import
\`\`\`typescript
import express from "express";
\`\`\`
`);

    const result = evaluateCriteria(content, criteriaResult);

    expect(result.matchedCorrect).toHaveLength(0);
    expect(result.missingCorrect).toContain("1.1");
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].severity).toBe("warning");
    expect(result.findings[0].source).toBe("criteria-file");
  });

  it("should detect incorrect patterns in content", () => {
    const content = `
const password = "secret123";
    `;

    const criteriaResult = parseCriteriaContent(`
### 2.1 ❌ INCORRECT: Hardcoded password
\`\`\`typescript
const password = "secret123";
\`\`\`
`);

    const result = evaluateCriteria(content, criteriaResult);

    expect(result.matchedIncorrect).toContain("2.1");
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].severity).toBe("error");
  });

  it("should handle mixed correct and incorrect patterns", () => {
    const content = `
import express from "express";
const password = "secret123";
    `;

    const criteriaResult = parseCriteriaContent(`
### 1.1 ✅ CORRECT: Has express import
\`\`\`typescript
import express from "express";
\`\`\`

### 2.1 ❌ INCORRECT: Hardcoded password
\`\`\`typescript
const password = "secret123";
\`\`\`
`);

    const result = evaluateCriteria(content, criteriaResult);

    expect(result.matchedCorrect).toHaveLength(1);
    expect(result.matchedIncorrect).toHaveLength(1);
    expect(result.findings).toHaveLength(1); // Only incorrect pattern creates error
  });
});

describe("loadCriteriaFile", () => {
  beforeAll(async () => {
    await mkdir(TEST_DIR, { recursive: true });
  });

  it("should load and parse criteria from file", async () => {
    const filePath = path.join(TEST_DIR, "test-criteria.md");
    const content = `
### 1.1 ✅ CORRECT: Has function
\`\`\`typescript
function test() {}
\`\`\`
`;

    await writeFile(filePath, content, "utf-8");

    const result = await loadCriteriaFile(filePath);

    expect(result.filePath).toBe(filePath);
    expect(result.criteria).toHaveLength(1);
    expect(result.correctPatterns).toHaveLength(1);

    // Cleanup
    await rm(filePath);
  });

  it("should throw for non-existent file", async () => {
    await expect(loadCriteriaFile("/nonexistent/path.md")).rejects.toThrow();
  });
});
