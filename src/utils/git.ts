/**
 * Git utilities for Ralphy
 *
 * Provides git operations for auto-commit and status checking.
 */

import { simpleGit, type SimpleGit, type StatusResult } from "simple-git";

/** Options for git operations */
export interface GitOptions {
  /** Working directory for git operations */
  cwd?: string;

  /** Enable debug logging */
  debug?: boolean;
}

/** Git operation result */
export interface GitResult {
  /** Whether the operation succeeded */
  success: boolean;

  /** Output message or error */
  message: string;

  /** Commit hash (for commit operations) */
  commitHash?: string;
}

/** Git status summary */
export interface GitStatusSummary {
  /** Whether the repo has uncommitted changes */
  isDirty: boolean;

  /** Number of modified files */
  modified: number;

  /** Number of added (staged) files */
  staged: number;

  /** Number of untracked files */
  untracked: number;

  /** Number of deleted files */
  deleted: number;

  /** Current branch name */
  branch: string;

  /** Whether there are changes to commit */
  hasChanges: boolean;
}

/**
 * Git utility class
 *
 * Wraps simple-git for common operations.
 */
export class GitUtil {
  private readonly git: SimpleGit;
  private readonly debug: boolean;

  constructor(options: GitOptions = {}) {
    this.git = simpleGit(options.cwd ?? process.cwd());
    this.debug = options.debug ?? false;
  }

  /**
   * Check if the current directory is a git repository
   */
  async isGitRepo(): Promise<boolean> {
    try {
      await this.git.status();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get the current git status
   */
  async getStatus(): Promise<GitStatusSummary> {
    const status: StatusResult = await this.git.status();

    const isDirty = !status.isClean();
    const hasChanges =
      status.modified.length > 0 ||
      status.staged.length > 0 ||
      status.created.length > 0 ||
      status.deleted.length > 0;

    return {
      isDirty,
      modified: status.modified.length,
      staged: status.staged.length,
      untracked: status.not_added.length,
      deleted: status.deleted.length,
      branch: status.current ?? "unknown",
      hasChanges,
    };
  }

  /**
   * Stage all changes
   */
  async stageAll(): Promise<GitResult> {
    try {
      await this.git.add(".");
      return {
        success: true,
        message: "All changes staged",
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to stage changes",
      };
    }
  }

  /**
   * Stage specific files
   */
  async stageFiles(files: string[]): Promise<GitResult> {
    try {
      await this.git.add(files);
      return {
        success: true,
        message: `Staged ${files.length} file(s)`,
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to stage files",
      };
    }
  }

  /**
   * Create a commit with the given message
   */
  async commit(message: string): Promise<GitResult> {
    try {
      const result = await this.git.commit(message);
      return {
        success: true,
        message: `Committed: ${message}`,
        commitHash: result.commit,
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to commit",
      };
    }
  }

  /**
   * Stage all changes and create a commit
   */
  async commitAll(message: string): Promise<GitResult> {
    try {
      // Check if there are changes to commit
      const status = await this.getStatus();
      if (!status.hasChanges && !status.isDirty) {
        return {
          success: true,
          message: "Nothing to commit",
        };
      }

      // Stage all changes
      await this.git.add(".");

      // Commit
      const result = await this.git.commit(message);

      if (this.debug) {
        console.log(`[git] Committed: ${result.commit}`);
      }

      return {
        success: true,
        message: `Committed: ${message}`,
        commitHash: result.commit,
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to commit",
      };
    }
  }

  /**
   * Create a commit for a completed task
   */
  async commitTask(taskId: string, taskName: string, passed: boolean): Promise<GitResult> {
    const status = passed ? "complete" : "attempt";
    const message = `ralphy(${taskId}): ${status} - ${taskName}`;
    return this.commitAll(message);
  }

  /**
   * Get the current branch name
   */
  async getCurrentBranch(): Promise<string> {
    const status = await this.git.status();
    return status.current ?? "unknown";
  }

  /**
   * Get recent commit messages (for context)
   */
  async getRecentCommits(count: number = 5): Promise<string[]> {
    try {
      const log = await this.git.log({ maxCount: count });
      return log.all.map((commit) => commit.message);
    } catch {
      return [];
    }
  }

  /**
   * Check if there are uncommitted changes
   */
  async hasUncommittedChanges(): Promise<boolean> {
    const status = await this.getStatus();
    return status.isDirty;
  }
}

/**
 * Create a git utility instance
 */
export function createGitUtil(options?: GitOptions): GitUtil {
  return new GitUtil(options);
}

/**
 * Check if auto-commit is possible (git repo exists and is clean or has changes)
 */
export async function canAutoCommit(cwd?: string): Promise<boolean> {
  const git = createGitUtil({ cwd });
  return git.isGitRepo();
}
