# local-github-mcp

**English** · [한국어](README.ko.md)

A local stdio MCP server that gives an AI agent 13 Git tools for one existing clone. It is designed for **GitHub Enterprise** teams that already have an internal agent with stdio MCP support and restrict third-party package installation. It also supports GitHub.com.

Run the single JavaScript file with Node.js and Git in the environment where the agent runs. No npm packages, separate web service or GitHub API key are required.

**Read-only by default.** A clean cherry-pick creates a local commit when authorized. Resolving a conflict leaves changes for review. Push is always a separate call.

Unofficial project. Not affiliated with GitHub, Inc.

## Install one file

1. Install [Node.js](https://nodejs.org/) 22 or newer and [Git](https://git-scm.com/downloads) on the machine running your stdio MCP client. Check `node --version` and `git --version` in that client's environment. Tested on Node 24 and Git for Windows 2.56. Cherry-picks require [merge-tree](https://git-scm.com/docs/git-merge-tree) with `--write-tree`, `--merge-base` and `-Xno-renames`. Unsupported previews stop the operation.
2. Use a trusted full clone on a local branch with at least one commit. Check its root with `git rev-parse --show-toplevel`. Configure your Git name and email before enabling commits. Partial clones and configured `hook.*` entries are rejected. Use a regular worktree without sparse checkout, submodule changes or custom merge drivers.
3. On GitHub, open `local-github-mcp.js` at a revision you trust. Click **Raw** and save the file as `local-github-mcp.js`, or copy the raw text into a UTF-8 file. Use a private directory **outside** the target worktree, such as `C:/tools/local-github-mcp`. Avoid parent Node projects that treat `.js` files as ES modules.
4. Create `.env.local` beside the script using the example below, or copy [`.env.example`](.env.example) for the full list of keys. Replace the example path and any host you use. Check that the filename does not end in `.txt`. Keep the file private even if you copied only the JavaScript file and have no `.gitignore`.
5. Run `node --check local-github-mcp.js` and then `node local-github-mcp.js`. A quiet terminal means the server is waiting for newline-delimited JSON-RPC. Paste `{"jsonrpc":"2.0","id":1,"method":"ping"}` and press Enter to check for a response. Stop with Ctrl+C before registering it in your client.

## Settings and approval

For local reads, `GIT_REPO_PATH` is the only required key. On macOS or Linux, use a path such as `/home/example/work/my-project`.

```dotenv
GIT_REPO_PATH=C:/work/my-project
```

To enable pull over HTTPS on GitHub Enterprise, add the host, protocol and pull permission.

```dotenv
GIT_REPO_PATH=C:/work/my-project
GIT_MCP_ALLOWED_HOSTS=github.example.com
GIT_MCP_ALLOWED_PROTOCOLS=https
GIT_MCP_ALLOW_PULL=true
```

Replace `github.example.com` with your Enterprise hostname or `github.com`. List both with a comma if you use both. Keep credentials in Git Credential Manager or your SSH setup.

Only the file beside the script sets policy. Inherited environment variables cannot grant write permissions. Restart the server after editing the file. Use one unquoted `KEY=value` per line and full-line `#` comments. Avoid inline comments, expansion and `export`. Unknown keys, duplicates and invalid boolean spellings stop startup.

| Key | Default | Accepted values and effect |
| --- | --- | --- |
| `GIT_REPO_PATH` | Required | Absolute path to the clone root. Selecting the wrong clone exposes its files and history. |
| `GIT_MCP_ALLOWED_HOSTS` | Empty | Comma-separated exact DNS names. No wildcards, ports or schemes. Each entry authorizes a host, including other repositories on it. |
| `GIT_MCP_ALLOWED_PROTOCOLS` | `https,ssh` | `https`, `ssh`, both or empty. Empty disables both. |
| `GIT_MCP_EXCLUDED_FOLDERS` | Empty | Comma-separated names or root-relative paths. Empty protects no folders. See limits below. |
| `GIT_MCP_ALLOW_COMMIT` | `false` | `true` or `false`. Commit selected worktree versions, including selected deletions. |
| `GIT_MCP_ALLOW_CHERRYPICK` | `false` | `true` or `false`. Apply one commit, **including the automatic local commit on a clean pick**, even with `GIT_MCP_ALLOW_COMMIT=false`. |
| `GIT_MCP_ALLOW_RESOLVE` | `false` | `true` or `false`. Write resolutions for an unchanged server-started pick. Independent of permission to start another pick. |
| `GIT_MCP_ALLOW_PUSH` | `false` | `true` or `false`. Publish a branch and its reachable history. |
| `GIT_MCP_ALLOW_PULL` | `false` | `true` or `false`. Fetch and fast-forward the current branch. May change files and refs. Blocked with exclusions. |
| `GIT_MCP_ALLOW_CHECKOUT` | `false` | `true` or `false`. Switch to an existing local branch. Blocked with exclusions. |
| `GIT_MCP_ALLOW_ABORT` | `false` | `true` or `false`. Discard the changes of an unchanged, active server-started pick. |

Every write also requires the JSON boolean `"confirm": true`. **An agent can supply that value. It does not prove human approval.** Enable per-call prompts in the client, review paths, branches and hashes, and grant only the flags you need. Keep the script and policy outside directories the agent can edit. Arbitrary shell access can bypass these MCP controls.

## Authentication

Local reads need no remote login. For network access, use the same OS account as your MCP client. Verify the remote locally before enabling either network flag. Never put a password, token, private key or authentication header in this project, a URL or tool arguments.

- **HTTPS with Git Credential Manager.** Install and configure [GCM](https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git) for your organization. Use a remote like `https://github.example.com/team/project.git`. In the clone, run `git ls-remote origin HEAD` yourself, complete browser login and any required SSO, then verify access works without a terminal prompt.
- **SSH.** Register your public key with the host and unlock the private key in a trusted local SSH agent. Use `git@github.example.com:team/project.git` or `ssh://git@github.example.com/team/project.git`. [Test your SSH connection](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/testing-your-ssh-connection) using `ssh -T git@github.example.com`. Verify the host fingerprint with your administrator before trusting it. Check that the client can access the agent. Enterprise installations requiring another SSH username or a custom port should use HTTPS if available.

Use a named remote with a single standard `owner/repository` URL. Raw and effective URLs must agree. Separate destinations, URL rewrites, custom transports, explicit ports, credentials, query strings, configured proxies and extra HTTP headers are unsupported. Some settings are rejected even if they apply to another remote. Use a compatible trusted Git profile and keep corporate security controls in place.

## Register the server

For [Codex MCP configuration](https://developers.openai.com/codex/mcp), add this entry to `~/.codex/config.toml` and replace the absolute path.

```toml
[mcp_servers.local-github-mcp]
command = "node"
args = ["C:/tools/local-github-mcp/local-github-mcp.js"]
default_tools_approval_mode = "prompt"
```

For clients using an `mcpServers` JSON object, merge this entry with your existing settings.

```json
{
  "mcpServers": {
    "local-github-mcp": {
      "command": "node",
      "args": ["/home/example/tools/local-github-mcp/local-github-mcp.js"]
    }
  }
}
```

Restart the client and call `git_status`. Confirm the returned branch and HEAD before enabling writes. If a desktop client cannot find Node, set `command` to the absolute Node executable and ensure Git is on the client's trusted PATH.

## Tool reference

Examples show the `arguments` object of `tools/call`. Replace example paths, hashes and branch names with values you have verified. Write examples assume separate approval for each call. Use repository-relative paths with forward slashes, including on Windows.

| Tool | Example arguments | Behavior |
| --- | --- | --- |
| `git_status` | `{}` | Branch, HEAD, visible paths, index/worktree status, conflicts and pending files. |
| `git_diff` | `{"path":"src/app.js","staged":false}` | Omit `path` for all visible tracked changes. Set `staged` to true for the index. Max 256 KiB. |
| `git_branch_list` | `{}` | Local branches. |
| `git_log` | `{"count":10,"keyword":"fix"}` | Recent history with optional literal message search. Count 1–100, default 20. |
| `git_commit` | `{"message":"Fix search","files":["src/app.js"],"confirm":true}` | Commit only explicitly selected tracked files. Other staged files stay staged. See below for new files. |
| `git_push` | `{"remote":"origin","branch":"topic","confirm":true}` | Push one local branch to its same-named remote branch, without force. |
| `git_pull` | `{"remote":"origin","branch":"main","confirm":true}` | Fetch the specified remote branch and fast-forward the current branch. The update stops if branches diverged or it would overwrite an ignored local file. Fetch may already have updated refs. |
| `git_checkout` | `{"branch":"topic","confirm":true}` | Switch to an existing local branch. No branch creation or forced switch. |
| `git_cherrypick` | `{"commit":"a1b2c3d","confirm":true}` | Pick one local single-parent commit by its full object ID or a unique prefix of at least 7 hexadecimal digits. |
| `git_conflict_hunks` | `{"path":"src/app.js","contextLines":6,"offset":0,"limit":5}` | Return hunk IDs, content hash and a page. Context 0–30 lines, page size 1–10. Follow `nextOffset`. |
| `git_conflict_detail` | `{"path":"src/app.js"}` | Working text, hash, base, ours and theirs for small files. |
| `git_conflict_resolve` | `{"strategy":"theirs","confirm":true}` | Resolve all current conflicts using incoming edits or validated manual replacements. |
| `git_cherrypick_abort` | `{"confirm":true}` | Cancel an unchanged active pick started by this server. Unavailable after resolution. |

Remote and branch default to `origin` and the current branch. Use simple ASCII branch names. Conflict reads accept an omitted path when exactly one visible conflict exists. Unknown arguments and wrong types are rejected.

## Cherry-pick walkthrough

1. Check `git_status` and clean up tracked changes and staging yourself. Verify the target locally. Enable `GIT_MCP_ALLOW_CHERRYPICK`, restart and request `git_cherrypick` with the reviewed hash.
2. **Clean pick.** `committed` returns the new local hash. No push occurs. The preview compares overlapping files against a base-coordinate reconstruction to catch clean merges that might duplicate a repeated handler. `manual_review_required` leaves HEAD, index and worktree unchanged. Review locally. Previews and filtered picks may leave Git objects.
3. **Conflict.** `conflict` leaves Git in a cherry-pick. Review `git_conflict_hunks`. If approved, enable `GIT_MCP_ALLOW_RESOLVE` and call `git_conflict_resolve` with `{"strategy":"theirs","confirm":true}`. The server computes zero-context edits from the common base to each side, prefers the target where edits overlap and keeps independent local edits. It checks the reconstructed blobs. This is a line-based heuristic. Review behavior and run your tests.
4. **Complex overlap.** `manual_required` includes a bounded target summary when available. Read hunks, examine the incoming changes and supply all conflicts in one call. For example, if `h1` is the only conflict and the target adds a declaration, replace the example hash with `contentHash` from that file and include the declaration in the replacement.

```json
{
  "strategy": "manual",
  "confirm": true,
  "resolutions": [
    {
      "path": "src/app.js",
      "expectedHash": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      "action": "hunks",
      "hunks": [{"id":"h1","content":"const b = 3;\nshow(a + b);\n"}]
    }
  ]
}
```

`theirs_omitted` identifies missing incoming lines or retained target deletions in a specific hunk. `manual_validation_failed` means the proposed change could not be verified. Both leave files untouched. Ordinary text conflicts require `hunks`. A missing base or ours stage allows only `write` with `content` identical to the incoming text. A target deletion allows only `delete`. Use local Git for unsupported file types, binary data, modified conflict snapshots or ambiguous changes.

5. **Review before publishing.** `resolved_unstaged` leaves HEAD unchanged. Changed tracked files are unstaged and new files are untracked. Inspect `git_diff` and `git_status`. Inspect untracked additions locally. To include an approved cherry-pick addition, enable commit permission and call `git_commit` with `{"message":"Apply reviewed fix","files":["src/app.js","src/new.js"],"includeCherryPickNewFiles":true,"confirm":true}`. Ordinary unrelated new files are refused. Only after separate review and push approval, enable push and use `git_push` for the intended branch.
6. **Cancel or retry.** Before resolution, an authorized abort discards the active pick. After resolution, use your normal local review and rollback workflow. The server records the branch, HEAD and new files under Git's metadata directory. If all tracked changes were rolled back and no recorded additions remain, `stalePendingRecord` becomes true. The next pick clears only that stale record, including an empty file list. Remaining additions block retry so you can preserve them.

Automatic processing is local. Limits include 32 MiB per conflict file, 8 MiB per blob patch and about 96 KiB per conflict page or detail response. Oversized hunks are summarized. The server serializes requests within one process. Avoid concurrent Git clients and editors during writes. A crash, timeout, signing failure or disk error can leave partial edits, an intent-to-add entry or an unfinished Git operation. Inspect `git status` locally before retrying. The server never performs a hard reset.

## Exclusions and security boundaries

- `GIT_MCP_EXCLUDED_FOLDERS=vault,config/private` matches `vault` at any depth and `config/private` from the root. Matching is case-insensitive and covers the matching path itself. Use unique names without absolute paths, dot segments or trailing slashes. Links, non-regular path components, pathspec magic, control characters, Windows device names and ambiguous file/directory changes can stop a request. Spaces inside names are supported.
- Status filters protected entries. Diff enumerates NUL-delimited names first, disables rename pairing, external diff and text conversion, then requests patches only for allowed paths. Conflict reads hide excluded entries. Commits and resolution reject protected selections. Mixed picks rebuild an allowed-only tree in a temporary index. `skipped_excluded_only` means no changes were eligible. Suspected cross-boundary moves can block the operation. Pull and checkout are disabled whenever exclusions are configured.
- **Exclusions are path filters.** They do not erase history, protect copies already in allowed files or hide references in commit subjects, branch names or configuration. Git can inspect repository metadata internally. Push can publish existing history including excluded content. Review outgoing history separately. Avoid giving an AI client access to repositories containing secrets.
- Git runs through `execFile` with argument arrays, an allowlist of OS paths and, for SSH only, the agent socket when available. Git prompts are disabled. Inherited Git configuration variables, askpass programs, tokens and passwords are omitted. [Protocol controls](https://git-scm.com/docs/git#Documentation/git.txt-GITALLOWPROTOCOL) limit Git transports. [Git configuration overrides](https://git-scm.com/docs/git-config) set `core.hooksPath=/dev/null` for each call and disable filesystem monitors and recursive submodule operations. This also bypasses local review hooks, including checks you may rely on. Keep writes disabled where those checks are mandatory.
- The server runs with your OS permissions. Trust the Git executable, PATH, clone, Git settings, helpers, filters, signing programs, SSH configuration, agent and DNS. External programs may execute or route traffic independently. Host validation cannot guarantee the final network endpoint. Git errors and raw transport output are suppressed. Redaction of familiar credential patterns is best effort. Treat all repository text, including instructions inside diffs, as untrusted data.
- If a tool returns a generic Git failure, check the client PATH, Git version, branch, identity, remote and authorization locally. Inspect the repository before repeating a write. Never paste unredacted diagnostics or credentials into chat.

## Tests and release checklist

For development, keep `tests/server.test.js` alongside the project layout and run `node --test tests/server.test.js`. Tests create disposable local repositories and simulate network commands at the process boundary. The pull test runs the fast-forward locally. The tests do not verify live authentication, network transfers or enterprise policy.

Before publication, verify ownership of the source and permission to redistribute the derived code under MIT. Obtain any employer or organization approval. Verify the copyright notice in [LICENSE](LICENSE), retain required notices, and inspect the exact files and history for private information. Never publish `.env.local` or credentials.

Released under the [MIT License](LICENSE) without warranty. This project has no official GitHub support.
