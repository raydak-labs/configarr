import { describe, expect, it } from "vitest";
import { z } from "zod";
import { InputConfigArrInstanceSchema, type MergedConfigInstance } from "../types/config.types";
import { withoutDeletions } from "./withoutDeletions";

const isCleanupKey = (key: string) => key.startsWith("delete_unmanaged");

const objectShape = (schema: unknown): Record<string, unknown> | undefined => {
  const inner = schema instanceof z.ZodOptional ? schema.unwrap() : schema;
  return inner instanceof z.ZodObject ? inner.shape : undefined;
};

/** Every cleanup setting of the instance schema, as `[key]` or `[section, key]`. */
const cleanupPaths = Object.entries(InputConfigArrInstanceSchema.shape).flatMap(([key, schema]) =>
  isCleanupKey(key)
    ? [[key]]
    : Object.keys(objectShape(schema) ?? {})
        .filter(isCleanupKey)
        .map((nested) => [key, nested]),
);

const read = (value: unknown, path: string[]) => path.reduce<unknown>((current, key) => (current as Record<string, unknown>)[key], value);

describe("withoutDeletions", () => {
  // Built from the schema, so a cleanup added later fails here until it is turned off too.
  it.each(cleanupPaths.map((path) => [path.join("."), path] as const))("turns off %s", (_name, path) => {
    const enabled = path.reduceRight<unknown>((value, key) => ({ [key]: value }), { enabled: true });

    expect(read(withoutDeletions(enabled as MergedConfigInstance), path)).toBeUndefined();
  });

  it("covers the nested cleanups", () => {
    expect(cleanupPaths.map((path) => path.join("."))).toEqual(
      expect.arrayContaining(["delete_unmanaged_tags", "download_clients.delete_unmanaged_remote_paths", "import_lists.delete_unmanaged"]),
    );
  });

  it("keeps everything else and does not add sections", () => {
    const config: MergedConfigInstance = {
      custom_formats: [],
      quality_profiles: [],
      root_folders: ["/data"],
      download_clients: { data: [], remote_paths: [], delete_unmanaged: { enabled: true } },
    };

    const result = withoutDeletions(config);

    expect(result).toEqual({ ...config, download_clients: { data: [], remote_paths: [] } });
    expect(result).not.toHaveProperty("import_lists");
    expect(result).not.toHaveProperty("notifications");
    expect(config.download_clients?.delete_unmanaged).toEqual({ enabled: true });
  });
});
