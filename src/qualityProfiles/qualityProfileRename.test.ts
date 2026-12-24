import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { logger } from "../logger";
import type { ConfigQualityProfile } from "../types/config.types";
import { applyQualityProfileRenames } from "./qualityProfileRename";

const profile = (name: string): ConfigQualityProfile => ({
  name,
  min_format_score: 0,
  qualities: [{ name: "WEB 1080p", qualities: ["WEBDL-1080p"] }],
  quality_sort: "top",
  upgrade: { allowed: false },
});

describe("applyQualityProfileRenames", () => {
  beforeEach(() => {
    vi.spyOn(logger, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("renames profiles and every score assignment without changing the given config", () => {
    const config = {
      quality_profiles: [profile("a"), profile("other")],
      custom_formats: [
        {
          trash_ids: ["x"],
          assign_scores_to: [
            { name: "a", score: 1 },
            { name: "other", score: 2 },
            { name: "a", score: 3 },
          ],
        },
        { trash_ids: ["y"], quality_profiles: [{ name: "a", score: 4 }] },
      ],
    };
    const before = structuredClone(config);

    const result = applyQualityProfileRenames(config, [{ from: "a", to: "b" }]);

    expect(result.quality_profiles.map((p) => p.name)).toEqual(["b", "other"]);
    expect(result.custom_formats).toEqual([
      {
        trash_ids: ["x"],
        assign_scores_to: [
          { name: "b", score: 1 },
          { name: "other", score: 2 },
          { name: "b", score: 3 },
        ],
      },
      { trash_ids: ["y"], quality_profiles: [{ name: "b", score: 4 }] },
    ]);
    expect(config).toEqual(before);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  test("applies renames one after another", () => {
    const result = applyQualityProfileRenames({ quality_profiles: [profile("a")], custom_formats: [] }, [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ]);

    expect(result.quality_profiles.map((p) => p.name)).toEqual(["c"]);
  });

  test("warns about an unknown profile", () => {
    const config = { quality_profiles: [profile("a")], custom_formats: [] };

    expect(applyQualityProfileRenames(config, [{ from: "missing", to: "b" }])).toEqual(config);
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("profile 'missing' not found"));
  });
});
