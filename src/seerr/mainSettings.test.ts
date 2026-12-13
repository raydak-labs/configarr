import { describe, expect, it, vi } from "vitest";
import { syncMainSettings } from "./mainSettings";

const current = {
  apiKey: "secret",
  applicationTitle: "Seerr",
  defaultPermissions: 32,
  hideAvailable: false,
  nested: { keep: 1, change: "old" },
};

const clientWith = () => ({ updateMainSettings: vi.fn(async () => undefined) });

describe("syncMainSettings", () => {
  it("diffs only the listed keys and posts them", async () => {
    const client = clientWith();

    const entries = await syncMainSettings(client, current, { applicationTitle: "Configarr", defaultPermissions: 32 }, false);

    expect(entries).toEqual([
      {
        resourceType: "SeerrMainSettings",
        name: "main",
        action: "update",
        fieldChanges: [{ field: "applicationTitle", from: "Seerr", to: "Configarr" }],
      },
    ]);
    expect(client.updateMainSettings).toHaveBeenCalledWith({ applicationTitle: "Configarr", defaultPermissions: 32 });
  });

  it("compares nested objects by their listed leaves", async () => {
    const client = clientWith();

    const entries = await syncMainSettings(client, current, { nested: { change: "new" } }, false);

    expect(entries[0]?.fieldChanges).toEqual([{ field: "nested.change", from: "old", to: "new" }]);
    expect(await syncMainSettings(client, current, { nested: { keep: 1 } }, false)).toEqual([]);
  });

  it("reports a key the server does not have yet", async () => {
    const entries = await syncMainSettings(clientWith(), current, { newKey: true }, false);

    expect(entries[0]?.fieldChanges).toEqual([{ field: "newKey", from: undefined, to: true }]);
  });

  it("skips the POST when the listed keys already match", async () => {
    const client = clientWith();

    expect(await syncMainSettings(client, current, { applicationTitle: "Seerr", nested: { keep: 1 } }, false)).toEqual([]);
    expect(client.updateMainSettings).not.toHaveBeenCalled();
  });

  it("stops after the diff on a dry run", async () => {
    const client = clientWith();

    const entries = await syncMainSettings(client, current, { applicationTitle: "Configarr" }, true);

    expect(entries).toHaveLength(1);
    expect(client.updateMainSettings).not.toHaveBeenCalled();
  });
});
