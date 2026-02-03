import { describe, it, expect } from "vitest";
import {
  matchPatterns,
  patternMatches,
  validatePatterns,
  PatternError,
} from "../../src/evaluator/pattern-matcher.js";

describe("matchPatterns", () => {
  describe("expected patterns", () => {
    it("should return matched patterns that exist in content", () => {
      const content = `
        import express from "express";
        import { Router } from "express";
        
        const app = express();
        app.listen(3000);
      `;

      const result = matchPatterns(content, ["import.*express", "app\\.listen"]);

      expect(result.matchedExpected).toContain("import.*express");
      expect(result.matchedExpected).toContain("app\\.listen");
      expect(result.missingExpected).toHaveLength(0);
      expect(result.findings).toHaveLength(0);
    });

    it("should return missing patterns that do not exist in content", () => {
      const content = "const x = 1;";

      const result = matchPatterns(content, ["import.*express", "export default"]);

      expect(result.matchedExpected).toHaveLength(0);
      expect(result.missingExpected).toContain("import.*express");
      expect(result.missingExpected).toContain("export default");
      expect(result.findings).toHaveLength(2);
      expect(result.findings[0].severity).toBe("error");
      expect(result.findings[0].source).toBe("pattern");
      expect(result.findings[0].rule).toBe("expected-pattern");
    });

    it("should handle multiline patterns", () => {
      const content = `
        function hello() {
          return "world";
        }
      `;

      const result = matchPatterns(content, ["function\\s+hello"]);

      expect(result.matchedExpected).toContain("function\\s+hello");
    });

    it("should handle empty expected patterns array", () => {
      const content = "some content";

      const result = matchPatterns(content, []);

      expect(result.matchedExpected).toHaveLength(0);
      expect(result.missingExpected).toHaveLength(0);
      expect(result.findings).toHaveLength(0);
    });
  });

  describe("forbidden patterns", () => {
    it("should detect forbidden patterns in content", () => {
      const content = `
        const password = "hardcoded123";
        const secret = "my-secret-key";
      `;

      const result = matchPatterns(
        content,
        [],
        ['password\\s*=\\s*["\'].*["\']', 'secret\\s*=\\s*["\'].*["\']']
      );

      expect(result.matchedForbidden).toHaveLength(2);
      expect(result.findings).toHaveLength(2);
      expect(result.findings[0].severity).toBe("error");
      expect(result.findings[0].rule).toBe("forbidden-pattern");
      expect(result.findings[0].codeSnippet).toBeDefined();
    });

    it("should not flag forbidden patterns that are not present", () => {
      const content = `
        const username = process.env.USERNAME;
        const apiKey = process.env.API_KEY;
      `;

      const result = matchPatterns(content, [], ['password\\s*=\\s*["\'].*["\']']);

      expect(result.matchedForbidden).toHaveLength(0);
      expect(result.findings).toHaveLength(0);
    });

    it("should include code snippets for forbidden pattern matches", () => {
      const content = `line1
line2
const secret = "oops";
line4
line5`;

      const result = matchPatterns(content, [], ["secret"]);

      expect(result.findings[0].codeSnippet).toContain("secret");
      expect(result.findings[0].codeSnippet).toContain(">");
    });
  });

  describe("combined patterns", () => {
    it("should evaluate both expected and forbidden patterns", () => {
      const content = `
        import jwt from "jsonwebtoken";
        const token = jwt.sign(payload, "hardcoded-secret");
      `;

      const result = matchPatterns(
        content,
        ["import.*jsonwebtoken", "jwt\\.sign"],
        ["hardcoded-secret"]
      );

      expect(result.matchedExpected).toHaveLength(2);
      expect(result.matchedForbidden).toHaveLength(1);
      expect(result.findings).toHaveLength(1); // Only forbidden pattern creates finding
    });
  });

  describe("options", () => {
    it("should support case-insensitive matching", () => {
      const content = "IMPORT Express FROM 'express'";

      const result = matchPatterns(
        content,
        ["import express"],
        [],
        { caseInsensitive: true }
      );

      expect(result.matchedExpected).toContain("import express");
    });

    it("should respect multiline mode by default", () => {
      const content = `first line
second line with pattern`;

      const result = matchPatterns(content, ["^second"]);

      expect(result.matchedExpected).toContain("^second");
    });
  });

  describe("invalid patterns", () => {
    it("should throw PatternError for invalid regex", () => {
      expect(() => {
        matchPatterns("content", ["[invalid"]);
      }).toThrow(PatternError);
    });

    it("should include pattern in error", () => {
      try {
        matchPatterns("content", ["[invalid"]);
      } catch (error) {
        expect(error).toBeInstanceOf(PatternError);
        expect((error as PatternError).pattern).toBe("[invalid");
      }
    });
  });
});

describe("patternMatches", () => {
  it("should return true when pattern matches", () => {
    expect(patternMatches("hello world", "world")).toBe(true);
  });

  it("should return false when pattern does not match", () => {
    expect(patternMatches("hello world", "goodbye")).toBe(false);
  });

  it("should support regex patterns", () => {
    expect(patternMatches("hello123world", "hello\\d+world")).toBe(true);
  });
});

describe("validatePatterns", () => {
  it("should not throw for valid patterns", () => {
    expect(() => {
      validatePatterns(["valid", "also\\.valid", "regex\\d+"]);
    }).not.toThrow();
  });

  it("should throw for invalid patterns", () => {
    expect(() => {
      validatePatterns(["valid", "[invalid"]);
    }).toThrow(PatternError);
  });
});
