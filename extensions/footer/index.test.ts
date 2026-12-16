import assert from "node:assert/strict";
import test from "node:test";
import { SessionManager } from "@earendil-works/pi-coding-agent";

import { stripAnsi } from "./core.ts";
import footer from "./index.ts";

test("reuses footer accounting only while the session, leaf, entry count and model stay unchanged", async (t) => {
  const handlers = new Map<string, (event: any, ctx: any) => any>();
  let render!: (width: number) => string[];
  const sessionManager = SessionManager.inMemory();
  const start = sessionManager.appendMessage({ role: "user", content: "hello", timestamp: 1 });
  const entries = t.mock.method(sessionManager, "getEntries");
  const statuses = new Map<string, string>();
  const ctx = {
    mode: "tui",
    cwd: process.cwd(),
    model: { id: "first", contextWindow: 272_000 },
    sessionManager,
    getContextUsage: t.mock.fn(() => undefined),
    ui: {
      setFooter(factory: any) {
        const theme = { fg: (_role: string, text: string) => text };
        render = factory({ requestRender() {} }, theme, {
          getGitBranch: () => null,
          getExtensionStatuses: () => statuses,
          onBranchChange: () => () => {},
        }).render;
      },
    },
  };
  footer({
    on: (event: string, handler: (event: any, ctx: any) => any) => handlers.set(event, handler),
    exec: async () => ({ code: 1, stdout: "", stderr: "" }),
    events: { emit() {} },
  } as any);
  await handlers.get("session_start")?.({}, ctx);
  const line = () => stripAnsi(render(140)[0]);
  assert.match(line(), /272k/);
  statuses.set("plan-mode", "PLAN");
  assert.match(line(), /PLAN/);
  render(48);
  assert.equal(entries.mock.callCount(), 1);
  assert.equal(ctx.getContextUsage.mock.callCount(), 1);

  const usage = sessionManager.appendUsage("next-prompt", "test", "first", {
    input: 1, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 1,
    cost: { input: 0.125, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.125 },
  });
  sessionManager.branch(start);
  assert.match(line(), /\$0\.125/);
  assert.equal(entries.mock.callCount(), 2);
  sessionManager.branch(usage.id);
  line();
  assert.equal(ctx.getContextUsage.mock.callCount(), 3);
  ctx.model = { id: "second", contextWindow: 500_000 };
  assert.match(line(), /500k/);
  assert.equal(ctx.getContextUsage.mock.callCount(), 4);
  t.mock.method(sessionManager, "getSessionId", () => "another-session");
  line();
  assert.equal(entries.mock.callCount(), 5);
});

for (const scenario of [
  { name: "origin name", origin: "git@example.com:team/repository.git", expected: "repository:main" },
  { name: "missing origin", expected: "pi-config:main" },
  { name: "Rex", rex: "session:test", expected: "main" },
  { name: "tmux", tmux: "/tmp/tmux/test", expected: "main" },
  { name: "non-Git cwd", nonGit: true, expected: "pi-config" },
  { name: "non-Git Rex", nonGit: true, rex: "session:test", expected: undefined },
]) {
  test(`decorates an editor installed by a later handler: ${scenario.name}`, async (t) => {
    const handlers = new Map<string, (event: any, ctx: any) => any>();
    let editorFactory: ((tui: any, theme: any, keybindings: any) => any) | undefined;
    const pi = {
      on: (event: string, handler: (event: any, ctx: any) => any) => {
        handlers.set(event, handler);
      },
      exec: async (command: string, args: string[], options: any) => {
        assert.equal(command, "git");
        assert.equal(options.cwd, "/work/pi-config");
        if (args[0] === "rev-parse") {
          return { code: scenario.nonGit ? 128 : 0, stdout: scenario.nonGit ? "" : "/work/pi-config\n", stderr: "" };
        }
        assert.deepEqual(args, ["remote", "get-url", "origin"]);
        assert.ok(!scenario.nonGit);
        return { code: scenario.origin ? 0 : 2, stdout: scenario.origin ?? "", stderr: "" };
      },
      events: { emit: () => {} },
    };
    const theme = {
      fg: (_role: string, text: string) => text,
    };
    const footerData = {
      getGitBranch: () => "main",
      getExtensionStatuses: () => new Map(),
      onBranchChange: () => () => {},
    };
    const ctx = {
      mode: "tui",
      cwd: "/work/pi-config",
      model: { id: "gpt-5.6-sol", contextWindow: 272_000 },
      thinkingLevel: "medium",
      getContextUsage: () => undefined,
      sessionManager: { getEntries: () => [] },
      ui: {
        theme,
        setFooter: (factory: any) => {
          if (factory) factory({ requestRender: () => {} }, theme, footerData);
        },
        getEditorComponent: () => editorFactory,
        setEditorComponent: (factory: typeof editorFactory) => {
          editorFactory = factory;
        },
      },
    };

    footer(pi as any);
    const saved = { TMUX: process.env.TMUX, REX_SESSION: process.env.REX_SESSION };
    t.after(() => {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
    delete process.env.TMUX;
    delete process.env.REX_SESSION;
    if (scenario.tmux) process.env.TMUX = scenario.tmux;
    if (scenario.rex) process.env.REX_SESSION = scenario.rex;
    await handlers.get("session_start")?.({}, ctx);

    const autocompleteProvider = { name: "fff autocomplete" };
    const baseEditor = {
      marker: "fff",
      borderColor: (text: string) => `\x1b[2m${text}\x1b[0m`,
      render: (width: number) => Object.freeze(["─".repeat(width), "", "─".repeat(width)]),
      setAutocompleteProvider: () => autocompleteProvider,
    };
    const fffFactory = () => baseEditor;
    editorFactory = fffFactory;

    handlers.get("resources_discover")?.({}, ctx);
    assert.notEqual(editorFactory, fffFactory);

    const editor = editorFactory?.({}, { borderColor: (text: string) => text }, {});
    assert.equal(editor, baseEditor);
    assert.equal(editor.marker, "fff");
    assert.equal(editor.setAutocompleteProvider(), autocompleteProvider);

    editor.borderColor = (text: string) => `\x1b[36m${text}\x1b[0m`;
    const lines = editor.render(80);
    const topBorder = stripAnsi(lines[0]);
    assert.match(lines[0], /^\x1b\[36m─\x1b\[0m/);
    if (scenario.expected) assert.ok(topBorder.startsWith(`─ ${scenario.expected} ─`), topBorder);
    else assert.match(topBorder, /^─+ /);
    assert.ok(topBorder.endsWith(" gpt-5.6-sol/medium ─"));
    assert.equal(topBorder.length, 80);
  });
}
