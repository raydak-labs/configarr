import { describe, expect, it, vi } from "vitest";
import type { SeerrNotificationAgent, SeerrNotificationAgentSettings } from "../clients/seerr-client";
import { SECRET_MASK } from "../diffReport/redactSecrets";
import { eventsToTypes, syncNotifications, typesToEvents } from "./notifications";

const disabled = { enabled: false, embedPoster: true, types: 0, options: {} };

const fakeClient = (agents: Partial<Record<SeerrNotificationAgent, SeerrNotificationAgentSettings>>) => ({
  getNotificationAgent: vi.fn(async (agent: SeerrNotificationAgent) => structuredClone(agents[agent] ?? disabled)),
  updateNotificationAgent: vi.fn(async (_agent: SeerrNotificationAgent, _settings: SeerrNotificationAgentSettings) => undefined),
});

const discord = {
  enabled: false,
  embedPoster: true,
  types: 2,
  options: { webhookUrl: "https://discord.example/old", botUsername: "Seerr", enableMentions: true },
};

describe("event names and the types bitmask", () => {
  it("maps names to Seerr's Notification bits", () => {
    expect(eventsToTypes(["media_pending", "media_available", "issue_created"])).toBe(2 + 8 + 256);
    expect(eventsToTypes([])).toBe(0);
  });

  it("maps a bitmask back to names in Seerr's order, keeping bits it has no name for", () => {
    expect(typesToEvents(8 + 2 + 4096)).toEqual(["media_pending", "media_available", "media_auto_requested"]);
    expect(typesToEvents(2 + 32)).toEqual(["media_pending", 32]);
  });
});

describe("syncNotifications", () => {
  it("diffs only the keys the config lists and posts the whole agent", async () => {
    const client = fakeClient({ discord });

    const result = await syncNotifications(
      client,
      {
        data: [
          {
            type: "discord",
            enabled: true,
            events: ["media_pending", "media_approved"],
            options: { webhookUrl: "https://discord.example/new" },
          },
        ],
      },
      false,
    );

    expect(result).toEqual({
      entries: [
        {
          resourceType: "SeerrNotification",
          name: "discord",
          action: "update",
          fieldChanges: [
            { field: "enabled", from: false, to: true },
            { field: "events", from: ["media_pending"], to: ["media_pending", "media_approved"] },
            { field: "options.webhookUrl", from: "https://discord.example/old", to: "https://discord.example/new" },
          ],
        },
      ],
      errors: [],
    });
    expect(client.updateNotificationAgent).toHaveBeenCalledWith("discord", {
      enabled: true,
      embedPoster: true,
      types: 6,
      options: { webhookUrl: "https://discord.example/new", botUsername: "Seerr", enableMentions: true },
    });
  });

  it("leaves types alone when events is omitted, and posts nothing when listed keys match", async () => {
    const client = fakeClient({ discord });

    const result = await syncNotifications(
      client,
      { data: [{ type: "discord", embed_poster: true, options: { botUsername: "Seerr" } }] },
      false,
    );

    expect(result).toEqual({ entries: [], errors: [] });
    expect(client.updateNotificationAgent).not.toHaveBeenCalled();
  });

  it("turns unlisted events off when events is set", async () => {
    const client = fakeClient({ discord: { ...discord, types: 2 + 4 + 8 } });

    const result = await syncNotifications(client, { data: [{ type: "discord", events: ["media_available"] }] }, false);

    expect(result.entries[0]?.fieldChanges).toEqual([
      { field: "events", from: ["media_pending", "media_approved", "media_available"], to: ["media_available"] },
    ]);
    expect(client.updateNotificationAgent).toHaveBeenCalledWith("discord", expect.objectContaining({ types: 8 }));
  });

  it("compares webhook jsonPayload as parsed JSON", async () => {
    const webhook = { ...disabled, options: { webhookUrl: "http://hook", jsonPayload: '{"a":1,"b":{"c":[1,2]}}' } };
    const client = fakeClient({ webhook });

    const same = await syncNotifications(
      client,
      { data: [{ type: "webhook", options: { jsonPayload: '{\n  "b": { "c": [1, 2] },\n  "a": 1\n}' } }] },
      false,
    );
    expect(same.entries).toEqual([]);

    const changed = await syncNotifications(
      client,
      { data: [{ type: "webhook", options: { jsonPayload: '{"a":2,"b":{"c":[1,2]}}' } }] },
      false,
    );
    // The payload can carry secrets under any key, so the report masks it; the POST sends it as written.
    expect(changed.entries[0]?.fieldChanges).toEqual([{ field: "options.jsonPayload", from: SECRET_MASK, to: SECRET_MASK }]);
    expect(client.updateNotificationAgent).toHaveBeenCalledWith(
      "webhook",
      expect.objectContaining({ options: expect.objectContaining({ jsonPayload: '{"a":2,"b":{"c":[1,2]}}' }) }),
    );
  });

  it("masks custom header values by header name in the report only", async () => {
    const client = fakeClient({ webhook: disabled });
    const customHeaders = [
      { key: "Authorization", value: "Bearer s3cret" },
      { key: "X-Api-Key", value: "k3y" },
      { key: "X-Source", value: "configarr" },
    ];

    const result = await syncNotifications(client, { data: [{ type: "webhook", options: { customHeaders } }] }, false);

    expect(result.entries[0]?.fieldChanges).toEqual([
      {
        field: "options.customHeaders",
        from: undefined,
        to: [
          { key: "Authorization", value: SECRET_MASK },
          { key: "X-Api-Key", value: SECRET_MASK },
          { key: "X-Source", value: "configarr" },
        ],
      },
    ]);
    expect(client.updateNotificationAgent).toHaveBeenCalledWith("webhook", expect.objectContaining({ options: { customHeaders } }));
  });

  it("reports the diff and writes nothing on a dry run", async () => {
    const client = fakeClient({ discord });

    const result = await syncNotifications(client, { data: [{ type: "discord", enabled: true }] }, true);

    expect(result.entries).toHaveLength(1);
    expect(client.updateNotificationAgent).not.toHaveBeenCalled();
  });

  it("disables enabled agents in neither data nor ignore, leaving options and types", async () => {
    const slack = { enabled: true, embedPoster: true, types: 8, options: { webhookUrl: "https://hooks.slack.example/x" } };
    const gotify = { enabled: true, embedPoster: false, types: 2, options: { url: "http://gotify", token: "t" } };
    const client = fakeClient({ discord: { ...discord, enabled: true }, slack, gotify });

    const result = await syncNotifications(
      client,
      { data: [{ type: "discord", enabled: true }], delete_unmanaged: { enabled: true, ignore: ["gotify"] } },
      false,
    );

    expect(result).toEqual({
      entries: [
        { resourceType: "SeerrNotification", name: "slack", action: "update", fieldChanges: [{ field: "enabled", from: true, to: false }] },
      ],
      errors: [],
    });
    expect(client.updateNotificationAgent).toHaveBeenCalledTimes(1);
    expect(client.updateNotificationAgent).toHaveBeenCalledWith("slack", { ...slack, enabled: false });
  });

  it("leaves unmanaged agents alone when cleanup is off", async () => {
    const client = fakeClient({ slack: { ...disabled, enabled: true } });

    const result = await syncNotifications(client, { data: [], delete_unmanaged: { enabled: false } }, false);

    expect(result.entries).toEqual([]);
    expect(client.getNotificationAgent).not.toHaveBeenCalled();
  });

  it("records a failed agent as a value and still syncs the others", async () => {
    const client = fakeClient({ discord });
    client.updateNotificationAgent.mockImplementation(async (agent) => {
      if (agent === "discord") throw new Error("HTTP 400");
    });

    const result = await syncNotifications(
      client,
      {
        data: [
          { type: "discord", enabled: true },
          { type: "slack", enabled: true },
        ],
      },
      false,
    );

    expect(result.errors).toEqual(["notifications.discord: HTTP 400"]);
    expect(result.entries.map((entry) => entry.name)).toEqual(["slack"]);
    expect(client.updateNotificationAgent).toHaveBeenCalledWith("slack", expect.objectContaining({ enabled: true }));
  });
});
