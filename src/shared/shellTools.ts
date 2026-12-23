/**
 * Claude Code's tools that run a command line, all as `tool_input.command`.
 *
 * On Windows a session has PowerShell beside Bash, and Monitor runs a command
 * in the background on every platform. The checks on a shell command (another
 * member's folder, leaving the sandbox, sweeping the inbox) looked for Bash by
 * name, so the same command refused there ran through the other two (seen live
 * on Windows 11, 2026-12-23: a member read another's file with Get-Content).
 */
export const SHELL_TOOLS: ReadonlySet<string> = new Set(['Bash', 'PowerShell', 'Monitor']);
