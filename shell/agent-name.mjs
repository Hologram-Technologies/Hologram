// The name of Hologram's own agent, said the same way everywhere a person meets it: the home, the chat panel, the
// voice, and the line that tells a model who it is. It is the agent's name, not a mode's: the mode called "Agent"
// (beside Ask, Plan and Debug) keeps its name, and an outside agent that joins over the bridge is not this one.
// The chat panel and the editor's extension cannot import this file (a webview's one script; a CommonJS module), so
// each says the name once in a constant of its own, and test/agent-name.test.mjs holds all of them to this one.
export const AGENT_NAME = "Q";
