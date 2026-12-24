import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as env from "../env";
import { logger } from "../logger";
import type { ConfigQualityProfile } from "../types/config.types";
import { applyQualityProfileClones } from "./qualityProfileClone";

const profile = (name: string, min_format_score: number): ConfigQualityProfile => ({
  name,
  min_format_score,
  qualities: [{ name: "WEB 1080p", qualities: ["WEBDL-1080p"] }],
  quality_sort: "top",
  upgrade: { allowed: false },
});

const scores = (trashId: string, ...assignments: [name: string, score: number][]) => ({
  trash_ids: [trashId],
  assign_scores_to: assignments.map(([name, score]) => ({ name, score })),
});

/** Layers of one profile in merge order. */
const layersOf = (name: string, result: ReturnType<typeof applyQualityProfileClones>) => ({
  profiles: result.quality_profiles.filter((p) => p.name === name).map((p) => p.min_format_score),
  scores: result.custom_formats.flatMap((cf) =>
    (cf.assign_scores_to ?? []).filter((a) => a.name === name).map((a) => `${cf.trash_ids?.join()}=${a.score}`),
  ),
});

describe("applyQualityProfileClones", () => {
  beforeEach(() => {
    vi.spyOn(logger, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("places inherited layers before the clone's own", () => {
    const config = {
      quality_profiles: [profile("clone", 9), profile("source", 1), profile("source", 2)],
      custom_formats: [scores("a", ["clone", 50]), scores("a", ["source", 10], ["other", 5])],
    };

    const result = applyQualityProfileClones(config, [{ from: "source", to: "clone" }]);

    expect(layersOf("clone", result)).toEqual({ profiles: [1, 2, 9], scores: ["a=10", "a=50"] });
    expect(layersOf("source", result)).toEqual({ profiles: [1, 2], scores: ["a=10"] });
    expect(layersOf("other", result)).toEqual({ profiles: [], scores: ["a=5"] });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  test("does not change the given config or share objects with it", () => {
    const config = { quality_profiles: [profile("source", 1)], custom_formats: [scores("a", ["source", 10])] };
    const before = structuredClone(config);

    const result = applyQualityProfileClones(config, [{ from: "source", to: "clone" }]);
    result.quality_profiles.find((p) => p.name === "clone")!.qualities[0]!.name = "changed";

    expect(config).toEqual(before);
  });

  test("combines several sources in the order of the clone entries", () => {
    const config = {
      quality_profiles: [profile("b", 2), profile("a", 1)],
      custom_formats: [scores("x", ["b", 20], ["a", 10]), scores("only-a", ["a", 7])],
    };

    const result = applyQualityProfileClones(config, [
      { from: "a", to: "clone" },
      { from: "b", to: "clone" },
    ]);

    expect(layersOf("clone", result)).toEqual({ profiles: [1, 2], scores: ["x=10", "only-a=7", "x=20"] });
  });

  test("copies assignments that use the deprecated quality_profiles key", () => {
    const config = {
      quality_profiles: [profile("source", 1)],
      custom_formats: [{ trash_ids: ["a"], quality_profiles: [{ name: "source", score: 10 }] }],
    };

    expect(layersOf("clone", applyQualityProfileClones(config, [{ from: "source", to: "clone" }])).scores).toEqual(["a=10"]);
  });

  test("warns about an unknown source and leaves the config as it is", () => {
    const config = { quality_profiles: [profile("source", 1)], custom_formats: [] };

    expect(applyQualityProfileClones(config, [{ from: "sorce", to: "clone" }])).toEqual(config);
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("source profile 'sorce' not found"));
  });

  test("warns about loops and still finishes", () => {
    const config = { quality_profiles: [profile("a", 1), profile("b", 2)], custom_formats: [] };

    const result = applyQualityProfileClones(config, [
      { from: "a", to: "b" },
      { from: "b", to: "a" },
      { from: "a", to: "outside" },
    ]);

    expect(layersOf("a", result).profiles).toEqual([2, 1]);
    expect(layersOf("b", result).profiles).toEqual([1, 2]);
    expect(logger.warn).toHaveBeenCalledTimes(2);

    applyQualityProfileClones(config, [{ from: "a", to: "a" }]);
    expect(logger.warn).toHaveBeenLastCalledWith(expect.stringContaining("'a' -> 'a' is part of a loop"));
  });

  test("throws for an unknown source when config validation is enforced", () => {
    vi.spyOn(env, "getEnvs").mockReturnValue({ CONFIGARR_ENFORCE_CONFIG_VALIDATION: true } as ReturnType<typeof env.getEnvs>);

    expect(() => applyQualityProfileClones({ quality_profiles: [], custom_formats: [] }, [{ from: "a", to: "b" }])).toThrow(
      "source profile 'a' not found",
    );
  });
});
