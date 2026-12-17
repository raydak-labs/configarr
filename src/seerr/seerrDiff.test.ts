import { describe, expect, it } from "vitest";
import { diffListed } from "./seerrDiff";

describe("diffListed", () => {
  it("reports only keys listed in desired that differ from current", () => {
    const current = { applicationTitle: "Seerr", defaultPermissions: 32, unmanaged: "ignored" };

    expect(diffListed(current, { applicationTitle: "My Seerr", defaultPermissions: 32 })).toEqual([
      { field: "applicationTitle", from: "Seerr", to: "My Seerr" },
    ]);
  });

  it("compares nested objects by their listed leaves and arrays as a whole", () => {
    const current = { options: { webhookUrl: "https://old", extra: true }, tags: [1, 2] };

    expect(diffListed(current, { options: { webhookUrl: "https://new" }, tags: [1, 3] })).toEqual([
      { field: "options.webhookUrl", from: "https://old", to: "https://new" },
      { field: "tags", from: [1, 2], to: [1, 3] },
    ]);
  });

  it("handles non-record current values by reporting undefined as from", () => {
    expect(diffListed(undefined, { enabled: true, nested: { key: "val" } })).toEqual([
      { field: "enabled", from: undefined, to: true },
      { field: "nested.key", from: undefined, to: "val" },
    ]);
  });
});
