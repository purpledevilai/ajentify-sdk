import { describe, expect, it } from "vitest";
import { createClient } from "../src/index.js";
import { mockFetch } from "./helpers.js";

const agentResponse = {
  agent_id: "a1",
  agent_name: "Clinical Assistant",
  agent_description: "helps",
  prompt: "You are helpful",
  org_id: "o1",
  is_public: false,
  is_default_agent: false,
  tools: ["t1", "t2"],
  created_at: 1,
  updated_at: 1,
};

describe("Agent", () => {
  it("creates an agent, passing tools by id (ID-pointer rule)", async () => {
    const { fetch, calls } = mockFetch(() => ({ body: agentResponse }));
    const { Agent } = createClient({ apiKey: "k", baseUrl: "https://api.test", fetch });

    const agent = await Agent.create("Clinical Assistant", "You are helpful", ["t1", "t2"], {
      description: "helps",
    });

    expect(calls[0]!.path).toBe("/agent");
    const body = calls[0]!.body as Record<string, unknown>;
    expect(body.agent_name).toBe("Clinical Assistant");
    expect(body.prompt).toBe("You are helpful");
    expect(body.tools).toEqual(["t1", "t2"]);
    expect(agent.id).toBe("a1");
    expect(agent.toolIds).toEqual(["t1", "t2"]);
    // Not set: the key is not sent, and a response without it reads as null.
    expect(body).not.toHaveProperty("voice_model_id");
    expect(agent.voiceModelId).toBeNull();
  });

  it("creates an agent with a voice model beside the messaging model", async () => {
    const { fetch, calls } = mockFetch(() => ({
      body: { ...agentResponse, model_id: "text-model", voice_model_id: "voice-model" },
    }));
    const { Agent } = createClient({ apiKey: "k", baseUrl: "https://api.test", fetch });

    const agent = await Agent.create("Clinical Assistant", "You are helpful", [], {
      modelId: "text-model",
      voiceModelId: "voice-model",
    });

    const body = calls[0]!.body as Record<string, unknown>;
    expect(body.model_id).toBe("text-model");
    expect(body.voice_model_id).toBe("voice-model");
    expect(agent.modelId).toBe("text-model");
    expect(agent.voiceModelId).toBe("voice-model");
  });

  it("fetches an agent by id", async () => {
    const { fetch, calls } = mockFetch(() => ({ body: agentResponse }));
    const { Agent } = createClient({ apiKey: "k", baseUrl: "https://api.test", fetch });
    const agent = await Agent.get("a1");
    expect(calls[0]!.path).toBe("/agent/a1");
    expect(agent.name).toBe("Clinical Assistant");
  });

  it("reads voice_model_id as voiceModelId (null when the API omits it or sends null)", async () => {
    const { fetch } = mockFetch((call) => {
      if (call.path === "/agent/a1") return { body: { ...agentResponse, voice_model_id: "voice-model" } };
      if (call.path === "/agent/a2") return { body: { ...agentResponse, agent_id: "a2", voice_model_id: null } };
      return {
        body: {
          agents: [
            { ...agentResponse, voice_model_id: "voice-model" },
            { ...agentResponse, agent_id: "a3" },
          ],
        },
      };
    });
    const { Agent } = createClient({ apiKey: "k", baseUrl: "https://api.test", fetch });

    expect((await Agent.get("a1")).voiceModelId).toBe("voice-model");
    expect((await Agent.get("a2")).voiceModelId).toBeNull();
    expect((await Agent.list()).map((a) => a.voiceModelId)).toEqual(["voice-model", null]);
  });

  it("updates voiceModelId: a string sets it, null clears it, undefined is not sent", async () => {
    const { fetch, calls } = mockFetch((call) => {
      const sent = (call.body ?? {}) as Record<string, unknown>;
      const voice_model_id = "voice_model_id" in sent ? sent.voice_model_id : "voice-model";
      return { body: { ...agentResponse, voice_model_id } };
    });
    const { Agent } = createClient({ apiKey: "k", baseUrl: "https://api.test", fetch });
    const agent = await Agent.get("a1");

    const set = await agent.update({ voiceModelId: "other-voice-model" });
    expect(calls[1]!.path).toBe("/agent/a1");
    expect(calls[1]!.body).toEqual({ voice_model_id: "other-voice-model" });
    expect(set.voiceModelId).toBe("other-voice-model");

    const cleared = await agent.update({ voiceModelId: null });
    expect(calls[2]!.body).toEqual({ voice_model_id: null });
    expect(cleared.voiceModelId).toBeNull();

    const renamed = await agent.update({ name: "Renamed" });
    expect(calls[3]!.body).toEqual({ agent_name: "Renamed" });
    expect(calls[3]!.body).not.toHaveProperty("voice_model_id");
    expect(renamed.voiceModelId).toBe("voice-model");
  });
});
