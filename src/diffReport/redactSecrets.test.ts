import { describe, expect, test } from "vitest";
import type { DiffEntry } from "./diffReport.types";
import { hasUrlCredentials, isSecretFieldName, redactDiffEntry, redactSecrets, redactUrlValue, SECRET_MASK } from "./redactSecrets";

describe("isSecretFieldName", () => {
  test("matches password, apikey, secret and token field names", () => {
    for (const fieldName of ["password", "Password", "apiKey", "api_key", "fields.password", "fields.secret", "authToken"]) {
      expect(isSecretFieldName(fieldName)).toBe(true);
    }
  });

  test("does not match regular field names", () => {
    for (const fieldName of ["host", "port", "priority", "fields.username", "minFormatScore", "tags"]) {
      expect(isSecretFieldName(fieldName)).toBe(false);
    }
  });
});

describe("redactSecrets", () => {
  test("returns scalars untouched", () => {
    expect(redactSecrets("qbittorrent")).toBe("qbittorrent");
    expect(redactSecrets(8080)).toBe(8080);
    expect(redactSecrets(null)).toBeNull();
    expect(redactSecrets(undefined)).toBeUndefined();
  });

  test("masks secret-named keys of an object", () => {
    expect(redactSecrets({ host: "qbittorrent", password: "hunter2" })).toEqual({ host: "qbittorrent", password: SECRET_MASK });
  });

  test("masks secret-named keys nested in objects and arrays", () => {
    expect(redactSecrets({ nested: { apiKey: "abc", keep: 1 }, list: [{ token: "t" }] })).toEqual({
      nested: { apiKey: SECRET_MASK, keep: 1 },
      list: [{ token: SECRET_MASK }],
    });
  });

  test("masks the value of a name/value pair whose name is secret-named", () => {
    // Custom-format comparison reports a reordered specifications[].fields array as one
    // change, so its { name, value } elements arrive here rather than as separate field paths.
    const fields = [
      { name: "release_group", value: "ARR" },
      { name: "api_key", value: "SUPERSECRET123" },
    ];

    expect(redactSecrets(fields)).toEqual([
      { name: "release_group", value: "ARR" },
      { name: "api_key", value: SECRET_MASK },
    ]);
  });
});

describe("redactDiffEntry", () => {
  test("masks both sides of a secret field change", () => {
    const entry: DiffEntry = {
      resourceType: "DownloadClient",
      name: "qBit",
      action: "update",
      fieldChanges: [{ field: "fields.password", from: "********", to: "SUPERSECRET123" }],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([{ field: "fields.password", from: SECRET_MASK, to: SECRET_MASK }]);
  });

  test("masks Seerr's Jellyfin apiKey, alone or inside the jellyfin settings block", () => {
    const entry: DiffEntry = {
      resourceType: "SeerrMediaServer",
      name: "jellyfin",
      action: "update",
      fieldChanges: [
        { field: "apiKey", from: "old-jellyfin-key", to: "new-jellyfin-key" },
        { field: "jellyfin", from: { ip: "jf", apiKey: "old-jellyfin-key" }, to: { ip: "jf", apiKey: "new-jellyfin-key" } },
      ],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([
      { field: "apiKey", from: SECRET_MASK, to: SECRET_MASK },
      { field: "jellyfin", from: { ip: "jf", apiKey: SECRET_MASK }, to: { ip: "jf", apiKey: SECRET_MASK } },
    ]);
  });

  test("keeps non secret field changes intact", () => {
    const entry: DiffEntry = {
      resourceType: "DownloadClient",
      name: "qBit",
      action: "update",
      fieldChanges: [{ field: "fields.host", from: "old", to: "new" }],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([{ field: "fields.host", from: "old", to: "new" }]);
  });

  test("masks a secret value inside a reordered custom-format fields change", () => {
    const entry: DiffEntry = {
      resourceType: "CustomFormat",
      name: "WEB-DL",
      action: "update",
      fieldChanges: [
        {
          field: "specifications[0].fields",
          from: [
            { name: "release_group", value: "ARR" },
            { name: "api_key", value: "********" },
          ],
          to: [
            { name: "api_key", value: "SUPERSECRET123" },
            { name: "release_group", value: "ARR" },
          ],
        },
      ],
    };

    expect(redactDiffEntry(entry).fieldChanges![0]!.to).toEqual([
      { name: "api_key", value: SECRET_MASK },
      { name: "release_group", value: "ARR" },
    ]);
  });

  test("returns entries without field changes unchanged", () => {
    const entry: DiffEntry = { resourceType: "DownloadClient", name: "qBit", action: "create" };
    expect(redactDiffEntry(entry)).toBe(entry);
  });

  test("does not mutate the input entry", () => {
    const entry: DiffEntry = {
      resourceType: "DownloadClient",
      name: "qBit",
      action: "update",
      fieldChanges: [{ field: "fields.apiKey", from: "old", to: "SUPERSECRET123" }],
    };

    redactDiffEntry(entry);

    expect(entry.fieldChanges![0]!.to).toBe("SUPERSECRET123");
  });

  test("redacts url fields for notifications", () => {
    const entry: DiffEntry = {
      resourceType: "Notification",
      name: "discord",
      action: "update",
      fieldChanges: [
        {
          field: "fields.url",
          from: "https://discord.com/api/webhooks/old/token",
          to: "https://discord.com/api/webhooks/new/token",
        },
      ],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([
      {
        field: "fields.url",
        from: "https://discord.com/********",
        to: "https://discord.com/********",
      },
    ]);
  });

  test("redacts webhookUrl and serverUrl fields for notifications", () => {
    const entry: DiffEntry = {
      resourceType: "Notification",
      name: "hook",
      action: "update",
      fieldChanges: [
        {
          field: "fields.webhookUrl",
          from: "https://hooks.example.com/services/old",
          to: "https://hooks.example.com/services/new",
        },
        {
          field: "fields.serverUrl",
          from: "https://server.example.com/push/old",
          to: "https://server.example.com/push/new",
        },
      ],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([
      {
        field: "fields.webhookUrl",
        from: "https://hooks.example.com/********",
        to: "https://hooks.example.com/********",
      },
      {
        field: "fields.serverUrl",
        from: "https://server.example.com/********",
        to: "https://server.example.com/********",
      },
    ]);
  });

  test("redacts strings with url credentials regardless of field name or resource", () => {
    const entry: DiffEntry = {
      resourceType: "DownloadClient",
      name: "client",
      action: "update",
      fieldChanges: [
        {
          field: "fields.host",
          from: "http://user:oldpw@host:8080/path",
          to: "http://user:newpw@host:8080/path",
        },
      ],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([
      {
        field: "fields.host",
        from: "http://host:8080/********",
        to: "http://host:8080/********",
      },
    ]);
  });

  test("keeps secret-named field fully masked even if value is a URL", () => {
    const entry: DiffEntry = {
      resourceType: "Notification",
      name: "webhook",
      action: "update",
      fieldChanges: [
        {
          field: "fields.apiKey",
          from: "https://user:pw@example.com/key",
          to: "https://user:pw@example.com/newkey",
        },
        {
          field: "fields.secretUrl",
          from: "https://user:pw@example.com/secret",
          to: "https://user:pw@example.com/newsecret",
        },
      ],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([
      { field: "fields.apiKey", from: SECRET_MASK, to: SECRET_MASK },
      { field: "fields.secretUrl", from: SECRET_MASK, to: SECRET_MASK },
    ]);
  });

  test("redacts embedded credential url and leaves non-credential url or plain string intact", () => {
    const entry: DiffEntry = {
      resourceType: "DownloadClient",
      name: "client",
      action: "update",
      fieldChanges: [
        {
          field: "fields.comment",
          from: "old",
          to: "see https://user:pass@example.com now",
        },
        {
          field: "fields.notes",
          from: "old",
          to: "see https://example.com/x",
        },
        {
          field: "fields.plain",
          from: "old",
          to: "plain string without url",
        },
      ],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([
      { field: "fields.comment", from: "old", to: SECRET_MASK },
      { field: "fields.notes", from: "old", to: "see https://example.com/x" },
      { field: "fields.plain", from: "old", to: "plain string without url" },
    ]);
  });

  test("masks secrets inside non-string notification url-field changes", () => {
    const entry: DiffEntry = {
      resourceType: "Notification",
      name: "custom",
      action: "update",
      fieldChanges: [
        {
          field: "fields.url",
          from: undefined,
          to: { password: "secret", host: "h" },
        },
      ],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([
      {
        field: "fields.url",
        from: undefined,
        to: { password: SECRET_MASK, host: "h" },
      },
    ]);
  });

  test("redacts nested URL in an object under a notification fields.url change", () => {
    const entry: DiffEntry = {
      resourceType: "Notification",
      name: "webhook",
      action: "update",
      fieldChanges: [
        {
          field: "fields.url",
          from: undefined,
          to: { url: "https://hooks.example.com/services/token" },
        },
      ],
    };

    const result = redactDiffEntry(entry);
    const toValue = result.fieldChanges?.[0]?.to as { url: string };
    expect(toValue.url).toBe("https://hooks.example.com/********");
    expect(JSON.stringify(toValue)).not.toContain("services/token");
  });

  test("redacts nested URLs in an array of objects under a notification fields.url change", () => {
    const entry: DiffEntry = {
      resourceType: "Notification",
      name: "webhook",
      action: "update",
      fieldChanges: [
        {
          field: "fields.url",
          from: undefined,
          to: [{ url: "https://hooks.example.com/services/token" }],
        },
      ],
    };

    const result = redactDiffEntry(entry);
    const toValue = result.fieldChanges?.[0]?.to as Array<{ url: string }>;
    expect(toValue[0]?.url).toBe("https://hooks.example.com/********");
    expect(JSON.stringify(toValue)).not.toContain("services/token");
  });

  test("redacts embedded credential url inside nested object under non-URL key", () => {
    const entry: DiffEntry = {
      resourceType: "Notification",
      name: "custom",
      action: "update",
      fieldChanges: [
        {
          field: "fields.url",
          from: undefined,
          to: {
            details: {
              endpoint: "https://user:pass@hooks.example.com/path",
            },
          },
        },
      ],
    };

    const result = redactDiffEntry(entry);
    const toValue = result.fieldChanges?.[0]?.to as { details: { endpoint: string } };
    expect(toValue.details.endpoint).toBe("https://hooks.example.com/********");
    expect(JSON.stringify(toValue)).not.toContain("user:pass");
  });

  test("does not mutate the input object with nested URL values", () => {
    const inputObj = {
      url: "https://hooks.example.com/services/token",
      nested: { endpoint: "https://user:pass@example.com/path" },
    };
    const entry: DiffEntry = {
      resourceType: "Notification",
      name: "custom",
      action: "update",
      fieldChanges: [
        {
          field: "fields.url",
          from: undefined,
          to: inputObj,
        },
      ],
    };

    redactDiffEntry(entry);
    expect(inputObj.url).toBe("https://hooks.example.com/services/token");
    expect(inputObj.nested.endpoint).toBe("https://user:pass@example.com/path");
  });
});

describe("hasUrlCredentials", () => {
  test("returns true for embedded credential URL and false without credentials", () => {
    expect(hasUrlCredentials("see https://user:pass@example.com now")).toBe(true);
    expect(hasUrlCredentials("see https://example.com/x")).toBe(false);
    expect(hasUrlCredentials("plain string without url")).toBe(false);
  });
});

describe("redactUrlValue", () => {
  test("masks userinfo and replaces path/query/fragment with SECRET_MASK", () => {
    expect(redactUrlValue("https://user:pw@hooks.example.com/services/T/B/x?token=1")).toBe("https://hooks.example.com/********");
    expect(redactUrlValue("https://user:pw@example.com")).toBe("https://example.com/********");
    expect(redactUrlValue("https://user:pw@example.com/")).toBe("https://example.com/********");
  });

  test("masks sensitive query parameter on bare origin", () => {
    expect(redactUrlValue("https://example.com/?token=secret123")).toBe("https://example.com/********");
    expect(redactUrlValue("https://example.com?token=secret123")).toBe("https://example.com/********");
  });

  test("masks path token such as Discord webhook url", () => {
    expect(redactUrlValue("https://discord.com/api/webhooks/123/abc")).toBe("https://discord.com/********");
  });

  test("preserves bare origin with and without trailing slash", () => {
    expect(redactUrlValue("https://ntfy.sh")).toBe("https://ntfy.sh");
    expect(redactUrlValue("https://ntfy.sh/")).toBe("https://ntfy.sh/");
  });

  test("keeps port in origin when redacting path or bare", () => {
    expect(redactUrlValue("https://example.com:8443/webhook")).toBe("https://example.com:8443/********");
    expect(redactUrlValue("https://example.com:8443")).toBe("https://example.com:8443");
    expect(redactUrlValue("https://example.com:8443/")).toBe("https://example.com:8443/");
  });

  test("masks malformed string as SECRET_MASK", () => {
    expect(redactUrlValue("not a url")).toBe(SECRET_MASK);
    expect(redactUrlValue("http://")).toBe(SECRET_MASK);
  });

  test("masks mailto url as SECRET_MASK", () => {
    expect(redactUrlValue("mailto:user@example.com")).toBe(SECRET_MASK);
  });

  test("leaves empty string and whitespace untouched", () => {
    expect(redactUrlValue("")).toBe("");
    expect(redactUrlValue("   ")).toBe("   ");
  });

  test("leaves null and undefined untouched", () => {
    expect(redactUrlValue(null)).toBeNull();
    expect(redactUrlValue(undefined)).toBeUndefined();
  });

  test("leaves non-string (number) unchanged", () => {
    expect(redactUrlValue(123)).toBe(123);
  });
});

const HOOKS_URL = "https://hooks.example.com/services/T0KEN-PATH?token=Q-SECRET";
const USERINFO_URL = "https://user:P4SS@host.example.com/x";

interface ShapeDef {
  shapeId: number;
  name: string;
  createValue: (url: string) => unknown;
}

const shapes1to8: ShapeDef[] = [
  { shapeId: 1, name: "plain string URL", createValue: (url) => url },
  { shapeId: 2, name: "object { url }", createValue: (url) => ({ url }) },
  { shapeId: 3, name: "object with non-URL key { target }", createValue: (url) => ({ target: url }) },
  { shapeId: 4, name: "array of shape 2 [{ url }]", createValue: (url) => [{ url }] },
  { shapeId: 5, name: "array of plain URL strings", createValue: (url) => [url] },
  { shapeId: 6, name: "name/value pair array (name: url)", createValue: (url) => [{ name: "url", value: url }] },
  { shapeId: 6, name: "name/value pair array (name: webhookUrl)", createValue: (url) => [{ name: "webhookUrl", value: url }] },
  { shapeId: 7, name: "deep nesting { a: { b: [ { c: { url } } ] } }", createValue: (url) => ({ a: { b: [{ c: { url } }] } }) },
  {
    shapeId: 7,
    name: "deep nesting with non-URL key { a: { b: [ { c: { target } } ] } }",
    createValue: (url) => ({ a: { b: [{ c: { target: url } }] } }),
  },
  { shapeId: 8, name: "JSON string containing URL", createValue: (url) => JSON.stringify({ url }) },
];

const shape9Primitives: Array<{ name: string; value: unknown }> = [
  { name: "number (42)", value: 42 },
  { name: "boolean (true)", value: true },
  { name: "null", value: null },
  { name: "undefined", value: undefined },
];

interface TestRow {
  shapeId: number;
  shapeName: string;
  resourceType: "Notification" | "DownloadClient";
  field: string;
  side: "from" | "to";
  value: unknown;
  isShape9: boolean;
  expectedPrimitive?: unknown;
}

const testRows: TestRow[] = [];

const contexts = [
  { resourceType: "Notification" as const, field: "fields.url", url: HOOKS_URL },
  { resourceType: "Notification" as const, field: "fields.url", url: USERINFO_URL },
  { resourceType: "DownloadClient" as const, field: "fields.host", url: USERINFO_URL },
];

for (const ctx of contexts) {
  for (const shape of shapes1to8) {
    for (const side of ["from", "to"] as const) {
      testRows.push({
        shapeId: shape.shapeId,
        shapeName: `${shape.name} (${ctx.url.includes("hooks") ? "hooks URL" : "userinfo URL"})`,
        resourceType: ctx.resourceType,
        field: ctx.field,
        side,
        value: shape.createValue(ctx.url),
        isShape9: false,
      });
    }
  }
}

const shape9Contexts = [
  { resourceType: "Notification" as const, field: "fields.url" },
  { resourceType: "DownloadClient" as const, field: "fields.host" },
];

for (const ctx of shape9Contexts) {
  for (const primitive of shape9Primitives) {
    for (const side of ["from", "to"] as const) {
      testRows.push({
        shapeId: 9,
        shapeName: `primitive ${primitive.name}`,
        resourceType: ctx.resourceType,
        field: ctx.field,
        side,
        value: primitive.value,
        isShape9: true,
        expectedPrimitive: primitive.value,
      });
    }
  }
}

for (const side of ["from", "to"] as const) {
  testRows.push({
    shapeId: 1,
    shapeName: "plain URL without credentials (unredacted)",
    resourceType: "DownloadClient",
    field: "fields.host",
    side,
    value: "https://host.example.com/safe/path",
    isShape9: false,
  });
}

describe("redactDiffEntry value shapes", () => {
  test.each(testRows)(
    "shape $shapeId: $shapeName ($side) on $resourceType ($field)",
    ({ resourceType, field, side, value, isShape9, expectedPrimitive }) => {
      const fallbackValue = isShape9 ? null : undefined;
      const entry: DiffEntry = {
        resourceType,
        name: "test-resource",
        action: "update",
        fieldChanges: [
          {
            field,
            from: side === "from" ? value : fallbackValue,
            to: side === "to" ? value : fallbackValue,
          },
        ],
      };

      const clonedInput = structuredClone(entry);
      const result = redactDiffEntry(entry);

      expect(entry).toEqual(clonedInput);

      const json = JSON.stringify(result);
      expect(json).not.toContain("T0KEN-PATH");
      expect(json).not.toContain("Q-SECRET");
      expect(json).not.toContain("P4SS");

      if (isShape9) {
        const actualValue = result.fieldChanges?.[0]?.[side];
        expect(actualValue).toBe(expectedPrimitive);
      }
    },
  );
});

describe("Seerr notification secrets", () => {
  // Secret option names from the agent schemas in seerr-api.yml and Seerr's settings (v3.5.2).
  test.each([
    "options.botAPI",
    "options.authPass",
    "options.authHeader",
    "options.pgpPrivateKey",
    "options.pgpPassword",
    "options.accessToken",
    "options.userToken",
    "options.token",
    "options.password",
  ])("masks %s", (field) => {
    const entry: DiffEntry = {
      resourceType: "SeerrNotification",
      name: "agent",
      action: "update",
      fieldChanges: [{ field, from: "old", to: "new" }],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([{ field, from: SECRET_MASK, to: SECRET_MASK }]);
  });

  test.each(["options.webhookUrl", "options.url"])("keeps only the origin of %s", (field) => {
    const entry: DiffEntry = {
      resourceType: "SeerrNotification",
      name: "agent",
      action: "update",
      fieldChanges: [{ field, from: "https://discord.com/api/webhooks/1/old", to: "https://discord.com/api/webhooks/1/new" }],
    };

    expect(redactDiffEntry(entry).fieldChanges).toEqual([
      { field, from: `https://discord.com/${SECRET_MASK}`, to: `https://discord.com/${SECRET_MASK}` },
    ]);
  });

  test("leaves non-secret options readable", () => {
    const fieldChanges = [
      { field: "options.chatId", from: "1", to: "2" },
      { field: "options.botUsername", from: "a", to: "b" },
      { field: "enabled", from: true, to: false },
    ];

    expect(redactDiffEntry({ resourceType: "SeerrNotification", name: "telegram", action: "update", fieldChanges }).fieldChanges).toEqual(
      fieldChanges,
    );
  });
});
