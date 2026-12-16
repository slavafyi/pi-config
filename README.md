# Pi Config

My personal [Pi](https://pi.dev) configuration. It defines the models, agents,
extensions, packages, and themes that shape my coding workflow.

## Setup

### Environment variables

Set both directories explicitly when keeping Pi under `~/.config/pi`.

```bash
export PI_CONFIG_DIR="${PI_CONFIG_DIR:-$HOME/.config/pi}"
export PI_CODING_AGENT_DIR="${PI_CODING_AGENT_DIR:-$HOME/.config/pi/agent}"
export PARALLEL_API_KEY="<your-key>"
```

Pi reads the agent files from `PI_CODING_AGENT_DIR`. `PI_CONFIG_DIR` controls
global Pi configuration. Keep `PARALLEL_API_KEY` in a local secrets store.

### Fresh machine

```bash
# 1. Install Pi and tools
pnpm install -g \
  @earendil-works/pi-coding-agent parallel-web-cli @playwright/cli@latest

# 2. Install skills
pnpx skills add microsoft/playwright-cli \
  --global \
  --agent universal \
  --skill playwright-cli \
  --yes

pnpx skills add parallel-web/parallel-agent-skills \
  --global \
  --agent universal \
  --skill "*" \
  --yes

# 3. Clone this repository as the agent configuration
mkdir -p "$(dirname "$PI_CODING_AGENT_DIR")"
git clone git@github.com:slavafyi/pi-config.git "$PI_CODING_AGENT_DIR"

# 4. Install the configured packages
cd "$PI_CODING_AGENT_DIR"
pnpm install --frozen-lockfile --ignore-scripts
pi update --extensions

# 5. Start Pi and use /login to configure a provider
pi
```

This configuration uses Parallel for web search and Playwright for browser
work. Both integrations use CLI skills instead of MCP servers to keep tool
context and token usage low.

Credentials, sessions, trust decisions and installed package checkouts stay
local. No MCP servers ship with this setup. Pi can load a local `mcp.json`,
and Git ignores both that file and `mcp-auth.json`.

### Updating

For a standalone checkout, update the configuration and its dependencies,
then let Pi update itself and all configured packages.

```bash
cd "$PI_CODING_AGENT_DIR"
git pull --ff-only
pnpm install --frozen-lockfile --ignore-scripts
pi update --all
```

In Pi 1.10, `pi update` updates Pi alone. Use `pi update --extensions` to
update only packages. Start a new session after updating Pi. Check the
installed paths with `pi list`.

### Moving a Stow installation to Pi 1.10

For a dotfiles checkout, update the submodule first. If
`$PI_CODING_AGENT_DIR/extensions/pi-fff.json` is a regular file, move it
outside the agent directory as a backup. Stow will refuse to replace it.
Run these commands from the dotfiles root.

```bash
pnpm --dir configs/pi/.config/pi/agent install --frozen-lockfile --ignore-scripts
stow --dir configs --target "$HOME" --ignore=node_modules --no-folding --restow pi
pi update --all
```

Stow links the FFF settings and `themes/terminal-ansi.json` and removes
the obsolete `models.json` and `themes/system.json` links. Restart Pi.

### Models and display

The default is `openai-codex/gpt-6.3-astra` with medium thinking. Pi 1.10
reports a 272k context window for this model. The highest built-in
thinking level is `max`. Pi 1.10 has no built-in selector for
[Persistent mode](https://github.com/earendil-works/pi/issues/13065).

Session titles, next-prompt suggestions and session recall queries use
`openai-codex/gpt-6-luna`. Titles use low thinking.

The active `system` theme is built into Pi. Select `terminal-ansi` for the
custom palette previously named `system`. Both model cycling shortcuts are
disabled. Cache, compaction cost and reasoning notices remain enabled.

## Agents

| Agent | Purpose |
|-------|---------|
| `general` | Autonomous work on a narrow, self-contained task |
| `oracle` | Second opinion using read-only tools |
| `reviewer` | Review of a finished artifact with access to read tools and bash |

Subagents run in the foreground by default with no concurrency cap.
Background work uses smart join and queues after four concurrent agents.
Children cannot delegate further. Default agents, scheduling, workflows
and the workflow-authoring skill are disabled. See the
[delegation policy](extensions/subagent-policy/README.md).

## Codemode

Codemode runs alongside direct tools. Scripts can batch calls and filter
results before returning output to the model. FFF provides autocomplete,
grep and dedicated search tools. [Its settings](extensions/pi-fff.json)
leave Pi's built-in `read` intact so that codemode can receive images.

Our `tool-output-limit` extension limits direct calls only. Nested calls keep
Pi's native tool limits, and the final script output uses codemode's native
output budget. See [Tool Output Limit](extensions/tool-output-limit/README.md#codemode).

## Extensions

| Extension | What it provides |
|-----------|------------------|
| [tool-output-limit](extensions/tool-output-limit/README.md) | Separate output limits for direct bash, grep and text reads |
| [footer](extensions/footer/README.md) | Project, model, extension status, quota, cache, context and cost |
| [plan-mode](extensions/plan-mode/README.md#limits) | Planning with checks on edit, write and bash. Delegation and MCP remain available |
| [next-prompt](extensions/next-prompt/README.md) | Press Tab or Right to insert a suggestion without sending it |
| [usage](extensions/usage/README.md) | Codex quota status |
| [subagent-policy](extensions/subagent-policy/README.md) | Guidance on when and how to delegate |

`user-settings.json` configures the output limits, footer and next-prompt.
Pi accounts for suggestion usage through `pi.appendUsage()`. The footer
also counts older sessions' custom usage entries.

The optional `handoff.ts` and `notify.ts` examples come from Pi's
`examples/extensions/` directory. Copies under the agent's `extensions/`
directory load locally and need separate updates.

## Packages

`settings.json` follows the default branches of six Git packages and the
latest releases of two npm packages. The two Rōnin forks follow their
`ronin` branches. Updates pick up commits published there. Bringing upstream
changes into a fork still requires a merge.

No hashes need editing on each update. There is no background updater.
The lockfile pins the local dependencies and development SDK. Installed
Pi packages can change independently and run with full system access.
Review the code you choose to run. To roll back, use `pi install` with
the Git source at `@<commit>` or the npm source at `@<version>`. Check
the package filters in `settings.json` after changing a source.

Pi runs extension handlers in load order. Keep `pi-context-view` after
`pi-openai-server-compaction` so `/context` captures the request once
the compaction extension has replaced the local summary with the server
checkpoint.

| Package | Purpose |
|---------|---------|
| [pi-auto-session-titles](https://github.com/edxeth/pi-auto-session-titles) | Automatic session titles |
| [pi-copy-code](https://github.com/penumbral-labs/pi-copy-code) | Copy code blocks and blockquotes from recent assistant messages |
| [pi-datetime](https://github.com/yusukeshib/pi-datetime) | Date and time context |
| [pi-fff](https://github.com/ShpetimA/pi-fff) | Fast file and content search tools |
| [pi-openai-server-compaction](https://github.com/ronind/pi-openai-server-compaction/tree/ronin) | Server compaction with usage reporting, checkpoint replay and a portable fallback when switching models |
| [pi-sidequest](https://github.com/peterp/pi-sidequest) | Side-task execution |
| [pi-subagents](https://github.com/ronind/pi-subagents/tree/ronin) | Based on upstream 0.27.0, with background completion handling and native usage accounting |
| [pi-context-view](https://github.com/dimk90/pi-context-view) | Context usage visualization and inspection of system prompt, tools, and extension injections |
| [pi-session-recall](https://www.npmjs.com/package/@ogulcancelik/pi-session-recall) | Search across previous sessions |
| [pi-voice](https://github.com/earendil-works/pi-voice) | Local speech-to-text dictation and file transcription |

Use `/voice-settings` to choose preferred languages, microphone and shortcut.
The default shortcut is Ctrl+Alt+Z. Voice settings stay in the local
`pi-voice.json` file.

## License

MIT License - see [LICENSE](LICENSE) for details.
