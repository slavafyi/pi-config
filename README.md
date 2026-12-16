# Pi Config

My personal [Pi](https://pi.dev) configuration. It defines the models, agents,
extensions, packages, and themes that shape my coding workflow.

## Setup

This setup keeps Pi's configuration outside its default location. Set these
variables in your shell environment.

```bash
export PI_CONFIG_DIR="${PI_CONFIG_DIR:-$HOME/.config/pi}"
export PI_CODING_AGENT_DIR="${PI_CODING_AGENT_DIR:-$HOME/.config/pi/agent}"
```

Pi reads the agent files from `PI_CODING_AGENT_DIR`. `PI_CONFIG_DIR` controls
global Pi configuration.

```bash
pnpm install -g @earendil-works/pi-coding-agent

mkdir -p "$(dirname "$PI_CODING_AGENT_DIR")"
git clone git@github.com:slavafyi/pi-config.git "$PI_CODING_AGENT_DIR"

cd "$PI_CODING_AGENT_DIR"
pnpm install --frozen-lockfile --ignore-scripts

pi update --extensions

pi
```

Use `/login` to configure a provider.

<details>
<summary>Parallel and Playwright</summary>

This configuration uses Parallel for web search and Playwright for browser
work.

Keep `PARALLEL_API_KEY` in a local secrets store and outside Git.

```bash
export PARALLEL_API_KEY="<your-key>"

pnpm install -g \
  parallel-web-cli \
  @playwright/cli@latest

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
```

</details>

## Agents

| Agent | Purpose |
| --- | --- |
| [general](agents/general.md) | Autonomous work on a narrow, self-contained task |
| [oracle](agents/oracle.md) | Read-only second opinion on direction and assumptions |
| [reviewer](agents/reviewer.md) | Review of a finished artifact with access to read tools and bash |

## Local extensions

| Extension | What it provides |
| --- | --- |
| [footer](extensions/footer/README.md) | Responsive project, model, extension-status, quota, cache, context, and cost footer |
| [next-prompt](extensions/next-prompt/README.md) | Press Tab or Right to insert a suggestion without sending it |
| [plan-mode](extensions/plan-mode/README.md#limits) | Planning with checks on edit, write and bash. Delegation and MCP remain available |
| [subagent-policy](extensions/subagent-policy/README.md) | Automatic delegation policy with foreground execution by default |
| [tool-output-limit](extensions/tool-output-limit/README.md) | Independent configurable limits for direct bash, grep, and text read output |
| [usage](extensions/usage/README.md) | Codex quota status |

Extension-specific settings are namespaced under `extensions` in
[`user-settings.json`](user-settings.json).

## Packages

Packages are declared in [`settings.json`](settings.json). Run `pi list` to see
which packages are installed.

| Command | Updates |
| --- | --- |
| `pi update` | Pi only |
| `pi update --extensions` | Installed packages only |
| `pi update --all` | Pi and all installed packages |

## License

MIT License - see [LICENSE](LICENSE) for details.
