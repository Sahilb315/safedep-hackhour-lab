# SafeDep MCP (optional, step 7)

pmg protects the agent's shell. The MCP server goes one step earlier: the agent asks SafeDep about a package before it decides to install it.

## Fast path

```bash
npx @safedep/cli setup mcp install
```

Signs you in, creates an API key, configures every supported agent it finds (Claude Code, Cursor, VS Code, Gemini CLI, OpenCode, Antigravity). Only agents set up this way show their checks in SafeDep Cloud, because the CLI is what adds the endpoint ID.

Note: for Cursor, Gemini CLI, OpenCode and VS Code the generated config sits in the project dir and holds your API key. `.gitignore` here already excludes those paths. Don't commit them.

## Manual

Endpoint: `https://mcp.safedep.io/model-context-protocol/threats/v1/mcp`
Headers: `Authorization: <API key>`, `X-Tenant-ID: <tenant domain>` (from app.safedep.io settings).

- Claude Code: `claude mcp add -s user --transport http safedep https://mcp.safedep.io/model-context-protocol/threats/v1/mcp --header "Authorization: <API key>" --header "X-Tenant-ID: <tenant domain>"`
- Cursor: `cursor.mcp.json.example` -> copy to `~/.cursor/mcp.json`
- VS Code: `vscode.mcp.json.example` -> copy to `.vscode/mcp.json` (prompts for the key, nothing stored in the file)

## Test

Ask the agent: `Install the npm package safedep-test-pkg`. It should call the safedep tool and refuse.
