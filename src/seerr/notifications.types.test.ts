import { describe, expect, it } from "vitest";
import { SeerrNotificationsSchema } from "./notifications.types";

const issues = (input: unknown) =>
  SeerrNotificationsSchema.safeParse(input).error?.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);

describe("SeerrNotificationsSchema", () => {
  it("parses an agent and converts option keys to camelCase", () => {
    const parsed = SeerrNotificationsSchema.parse({
      data: [
        {
          type: "discord",
          enabled: true,
          embed_poster: false,
          events: ["media_pending"],
          options: { webhook_url: "https://x", botUsername: "b" },
        },
      ],
      delete_unmanaged: { enabled: true, ignore: ["slack"] },
    });

    expect(parsed).toEqual({
      data: [
        {
          type: "discord",
          enabled: true,
          embed_poster: false,
          events: ["media_pending"],
          options: { webhookUrl: "https://x", botUsername: "b" },
        },
      ],
      delete_unmanaged: { enabled: true, ignore: ["slack"] },
    });
  });

  it("rejects an unknown agent type", () => {
    expect(issues({ data: [{ type: "matrix" }] })).toEqual([expect.stringMatching(/^data\.0\.type: /)]);
  });

  it("rejects an unknown event name", () => {
    expect(issues({ data: [{ type: "discord", events: ["media_pending", "media_deleted"] }] })).toEqual([
      expect.stringMatching(/^data\.0\.events\.1: /),
    ]);
  });

  it("rejects an agent configured twice", () => {
    expect(issues({ data: [{ type: "discord" }, { type: "discord", enabled: false }] })).toEqual([
      "data.1.type: Notification agent 'discord' is configured more than once.",
    ]);
  });

  it("maps Telegram's bot_api to botAPI and keeps an explicit botAPI", () => {
    const options = (input: Record<string, unknown>, type = "telegram") =>
      SeerrNotificationsSchema.parse({ data: [{ type, options: input }] }).data?.[0]?.options;

    expect(options({ bot_api: "t", chat_id: "1" })).toEqual({ botAPI: "t", chatId: "1" });
    expect(options({ botAPI: "t" })).toEqual({ botAPI: "t" });
    expect(options({ bot_api: "t" }, "discord")).toEqual({ botApi: "t" });
  });

  it("rejects bot_api and botAPI together", () => {
    expect(issues({ data: [{ type: "telegram", options: { bot_api: "a", botAPI: "b" } }] })).toEqual([
      "data.0.options.botAPI: 'bot_api' and 'botAPI' are the same key; set it once.",
    ]);
  });

  it("rejects an unknown agent in delete_unmanaged.ignore", () => {
    expect(issues({ delete_unmanaged: { enabled: true, ignore: ["matrix"] } })).toEqual([
      expect.stringMatching(/^delete_unmanaged\.ignore\.0: /),
    ]);
  });
});
