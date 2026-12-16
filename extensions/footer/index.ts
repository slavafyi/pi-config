import { CustomEditor, type ExtensionAPI, type SessionManager } from "@earendil-works/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import {
  calculateSessionStats,
  classifyStatuses,
  normalizeKnownStatuses,
  parseFooterConfig,
  projectName,
  renderEditorTopBorder,
  renderFooter,
  subscribeToBranchChanges,
  type ContextLike,
  type FooterRole,
  type SessionEntryLike,
} from "./core.ts";
import { loadExtensionSettings } from "../shared/user-settings.ts";
import { emitFooterInvalidate } from "./events.ts";

function loadConfig() {
  return parseFooterConfig(loadExtensionSettings("footer"));
}

export default function footer(pi: ExtensionAPI) {
  let generation = 0;
  let cleanup: (() => void) | undefined;
  let editorState: {
    project: string;
    inGit: boolean;
    inTmux: boolean;
    inRex: boolean;
    getBranch: () => string | null;
  } | undefined;

  function dispose() {
    cleanup?.();
    cleanup = undefined;
  }

  pi.on("session_start", async (_event, ctx) => {
    generation += 1;
    const currentGeneration = generation;
    dispose();
    if (ctx.mode !== "tui") return;

    const gitRoot = await pi.exec("git", ["rev-parse", "--show-toplevel"], {
      cwd: ctx.cwd,
      timeout: 2_000,
    });
    if (currentGeneration !== generation) return;

    const inGit = gitRoot.code === 0 && Boolean(gitRoot.stdout.trim());
    const origin = inGit
      ? await pi.exec("git", ["remote", "get-url", "origin"], { cwd: ctx.cwd, timeout: 2_000 })
      : undefined;
    if (currentGeneration !== generation) return;

    const project = projectName(inGit ? gitRoot.stdout : undefined, ctx.cwd, origin?.code === 0 ? origin.stdout : undefined);
    const inTmux = Boolean(process.env.TMUX);
    const inRex = Boolean(process.env.REX_SESSION);
    const config = loadConfig();
    let getBranch: () => string | null = () => null;

    ctx.ui.setFooter((tui, theme, footerData) => {
      getBranch = () => footerData.getGitBranch();
      let disposed = false;
      const unsubscribe = subscribeToBranchChanges(footerData, () => tui.requestRender());
      const componentCleanup = () => {
        if (disposed) return;
        disposed = true;
        unsubscribe();
      };
      cleanup = componentCleanup;

      const readMetrics = () => ({
        ...calculateSessionStats(ctx.sessionManager.getEntries() as readonly SessionEntryLike[]),
        contextUsage: ctx.getContextUsage(),
      });
      let cached: {
        sessionId: string;
        leafId: string | null;
        entryCount: number;
        model: typeof ctx.model;
        metrics: ReturnType<typeof readMetrics>;
      } | undefined;

      function getMetrics() {
        const manager: typeof ctx.sessionManager & Partial<Pick<SessionManager, "getEntryCount">> = ctx.sessionManager;
        const entryCount = manager.getEntryCount?.();
        if (entryCount === undefined) return readMetrics();
        const sessionId = manager.getSessionId();
        const leafId = manager.getLeafId();
        const model = ctx.model;
        if (!cached || cached.sessionId !== sessionId || cached.leafId !== leafId ||
          cached.entryCount !== entryCount || cached.model !== model) {
          cached = { sessionId, leafId, entryCount, model, metrics: readMetrics() };
        }
        return cached.metrics;
      }

      const style = (text: string, role: FooterRole): string => {
        switch (role) {
          case "agent-running":
            return theme.fg("accent", text);
          case "agent-queued":
          case "plan":
          case "warning":
            return theme.fg("warning", text);
          case "mcp-error":
          case "error":
            return theme.fg("error", text);
          default:
            return theme.fg("dim", text);
        }
      };

      return {
        dispose: componentCleanup,
        invalidate() {
          emitFooterInvalidate(pi.events);
        },
        render(width: number): string[] {
          const classified = classifyStatuses(footerData.getExtensionStatuses());
          const statuses = normalizeKnownStatuses(classified.known);
          const stats = getMetrics();
          const { contextUsage } = stats;
          const context: ContextLike | undefined = contextUsage
            ? {
                tokens: contextUsage.tokens,
                contextWindow: contextUsage.contextWindow,
                percent: contextUsage.percent,
              }
            : ctx.model?.contextWindow
              ? { tokens: null, contextWindow: ctx.model.contextWindow, percent: null }
              : undefined;

          const lines = renderFooter(
            {
              statuses,
              metrics: {
                quota: statuses.usage,
                quotaStyled: statuses.usageStyled,
                cacheHitPercent: stats.cacheHitPercent,
                context,
                cost: stats.cost,
              },
              unknown: classified.unknown,
              showUnknownStatuses: config.showUnknownStatuses,
              style,
            },
            width,
            { visibleWidth, truncateToWidth },
          );
          return lines;
        },
      };
    });

    editorState = { project, inGit, inTmux, inRex, getBranch };
  });

  pi.on("resources_discover", (_event, ctx) => {
    const state = editorState;
    if (ctx.mode !== "tui" || !state) return;

    const previous = ctx.ui.getEditorComponent();
    ctx.ui.setEditorComponent((tui, theme, keybindings) => {
      const editor = previous
        ? previous(tui, theme, keybindings)
        : new CustomEditor(tui, theme, keybindings);
      const render = editor.render.bind(editor);
      const borderColor = (text: string): string =>
        editor.borderColor?.(text) ?? theme.borderColor(text);
      editor.render = (width: number): string[] => {
        const lines = [...render(width)];
        if (lines.length === 0) return lines;
        lines[0] = renderEditorTopBorder(
          {
            project: state.project,
            branch: state.getBranch(),
            inGit: state.inGit,
            inTmux: state.inTmux,
            inRex: state.inRex,
            model: ctx.model?.id,
            thinking: ctx.thinkingLevel,
            style: (text) => ctx.ui.theme.fg("dim", text),
          },
          width,
          { visibleWidth, truncateToWidth },
          borderColor,
        );
        return lines;
      };
      return editor;
    });
  });

  pi.on("session_shutdown", (_event, ctx) => {
    generation += 1;
    dispose();
    editorState = undefined;
    if (ctx.mode === "tui") {
      ctx.ui.setEditorComponent(undefined);
      ctx.ui.setFooter(undefined);
    }
  });
}
