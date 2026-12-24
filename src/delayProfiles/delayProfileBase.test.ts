import { describe, expect, test, vi } from "vitest";
import { DownloadProtocol } from "../__generated__/sonarr/data-contracts";
import {
  areTagsEqual,
  delayProfilesToDiffEntries,
  mapDelayProfileTags,
  type StandardDelayProfile,
  StandardDelayProfileSync,
} from "./delayProfileBase";

const delayApi = {
  getDelayProfiles: vi.fn(),
  createDelayProfile: vi.fn(),
  updateDelayProfile: vi.fn(),
  deleteDelayProfile: vi.fn(),
};

const sonarrDelay = () => new StandardDelayProfileSync(delayApi, DownloadProtocol);

describe("DelayProfiles", () => {
  test("should not diff (with default profile and additional profile)", async () => {
    const configProfiles = {
      default: {
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet",
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
      },
      additional: [
        {
          enableUsenet: true,
          enableTorrent: false,
          preferredProtocol: "usenet",
          usenetDelay: 10,
          torrentDelay: 0,
          bypassIfHighestQuality: false,
          bypassIfAboveCustomFormatScore: false,
          minimumCustomFormatScore: 0,
          order: 2,
          tags: ["test"],
        },
      ],
    };

    // Simulate server data that matches the config
    const serverProfiles: StandardDelayProfile[] = [
      {
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [], // default profile
      },
      {
        id: 1,
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 2,
        tags: [1], // matches "test" tag
      },
    ];

    delayApi.getDelayProfiles.mockResolvedValue(serverProfiles);

    const diff = await sonarrDelay().calculateDiff(configProfiles, [{ label: "test", id: 1 }]);

    expect(diff).toBeNull();
  });

  test("should diff - changes in default profile", async () => {
    const configProfiles = {
      default: {
        enableUsenet: false,
        enableTorrent: true,
        preferredProtocol: "torrent",
        usenetDelay: 0,
        torrentDelay: 15,
        bypassIfHighestQuality: true,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
      },
    };

    // Simulate server data with different default profile
    const serverProfiles: StandardDelayProfile[] = [
      {
        id: 7,
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [], // default profile
      },
    ];

    delayApi.getDelayProfiles.mockResolvedValue(serverProfiles);

    const diff = await sonarrDelay().calculateDiff(configProfiles, []);

    expect(diff).not.toBeNull();
    expect(diff?.defaultProfileChanged).toBe(true);
    expect(diff?.defaultProfileId).toBe("7");
    expect(diff?.additionalProfilesChanged).toBe(false);
    expect(diff?.defaultProfile).toBeDefined();
    expect(diff?.additionalProfiles).toHaveLength(0);
    expect(diff?.missingTags).toHaveLength(0);
  });

  test("should diff - changes in additional profile", async () => {
    const configProfiles = {
      additional: [
        {
          enableUsenet: false,
          enableTorrent: true,
          preferredProtocol: "torrent",
          usenetDelay: 0,
          torrentDelay: 20,
          bypassIfHighestQuality: true,
          bypassIfAboveCustomFormatScore: false,
          minimumCustomFormatScore: 0,
          order: 2,
          tags: ["test"],
        },
      ],
    };
    // Simulate server data
    const serverProfiles: StandardDelayProfile[] = [
      {
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [], // default profile
      },
      {
        id: 1,
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [1, 2],
      },
    ];

    delayApi.getDelayProfiles.mockResolvedValue(serverProfiles);

    const diff = await sonarrDelay().calculateDiff(configProfiles, []);

    expect(diff).not.toBeNull();
    expect(diff?.defaultProfileChanged).toBe(false);
    expect(diff?.additionalProfilesChanged).toBe(true);
    expect(diff?.defaultProfile).not.toBeDefined();
    expect(diff?.additionalProfiles).toBeDefined();
    expect(diff?.missingTags).toHaveLength(1);
  });

  describe("with skipDeletions", () => {
    const config = { default: { order: 5 }, additional: [{ order: 2, tags: ["new"] }] };

    test("keeps existing additional profiles and still updates the default profile", async () => {
      delayApi.getDelayProfiles.mockResolvedValue([
        { id: 1, order: 1, tags: [] },
        { id: 2, order: 1, tags: [1] },
      ]);

      const diff = await sonarrDelay().calculateDiff(config, [], { skipDeletions: true });

      expect(diff).toMatchObject({ defaultProfileChanged: true, additionalProfilesChanged: false, missingTags: [] });
      expect(delayProfilesToDiffEntries(diff!).map((entry) => entry.name)).toEqual(["default"]);
    });

    test("reports no change when only additional profiles differ", async () => {
      delayApi.getDelayProfiles.mockResolvedValue([
        { id: 1, order: 5, tags: [] },
        { id: 2, order: 1, tags: [1] },
      ]);

      expect(await sonarrDelay().calculateDiff(config, [], { skipDeletions: true })).toBeNull();
    });

    test("creates additional profiles when the server has none", async () => {
      delayApi.getDelayProfiles.mockResolvedValue([{ id: 1, order: 5, tags: [] }]);

      const diff = await sonarrDelay().calculateDiff(config, [], { skipDeletions: true });

      expect(diff).toMatchObject({ additionalProfilesChanged: true, missingTags: ["new"] });
    });

    test("does not delete a profile that was added after the diff", async () => {
      delayApi.getDelayProfiles.mockResolvedValue([
        { id: 1, order: 5, tags: [] },
        { id: 2, order: 1, tags: [1] },
      ]);

      await sonarrDelay().recreateAdditionalFromConfig(config.additional, [{ id: 3, label: "new" }], { skipDeletions: true });

      expect(delayApi.deleteDelayProfile).not.toHaveBeenCalled();
      expect(delayApi.createDelayProfile).toHaveBeenCalledWith(expect.objectContaining({ order: 2, tags: [3] }));
    });
  });

  test("should require new tags to be created", async () => {
    const configProfiles = {
      additional: [
        {
          enableUsenet: false,
          enableTorrent: true,
          preferredProtocol: "torrent",
          usenetDelay: 0,
          torrentDelay: 20,
          bypassIfHighestQuality: true,
          bypassIfAboveCustomFormatScore: false,
          minimumCustomFormatScore: 0,
          order: 2,
          tags: ["test"],
        },
      ],
    };
    // Simulate server data
    const serverProfiles: StandardDelayProfile[] = [
      {
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [], // default profile
      },
      {
        id: 1,
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [1, 2],
      },
    ];

    delayApi.getDelayProfiles.mockResolvedValue(serverProfiles);

    const diff = await sonarrDelay().calculateDiff(configProfiles, []);

    expect(diff).not.toBeNull();
    expect(diff?.missingTags).toHaveLength(1);
  });

  test("includes default-profile tags in missingTags", async () => {
    const configProfiles = {
      default: {
        enableUsenet: false,
        enableTorrent: true,
        preferredProtocol: "torrent",
        usenetDelay: 0,
        torrentDelay: 15,
        bypassIfHighestQuality: true,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        tags: ["new-default-tag"],
      },
    };

    delayApi.getDelayProfiles.mockResolvedValue([
      {
        id: 7,
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [],
      },
    ]);

    const diff = await sonarrDelay().calculateDiff(configProfiles, []);

    expect(diff?.defaultProfileChanged).toBe(true);
    expect(diff?.missingTags).toEqual(["new-default-tag"]);
  });

  test("calculateDelayProfilesDiff - default profile change exposes structured fieldChanges", async () => {
    const configProfiles = {
      default: {
        enableUsenet: true,
        enableTorrent: true,
        preferredProtocol: "usenet",
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
      },
    };

    const serverProfiles: StandardDelayProfile[] = [
      {
        id: 1,
        tags: [],
        enableUsenet: true,
        enableTorrent: true,
        preferredProtocol: "usenet" as any,
        usenetDelay: 0,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
      },
    ];

    delayApi.getDelayProfiles.mockResolvedValue(serverProfiles);

    const diff = await sonarrDelay().calculateDiff(configProfiles, []);

    expect(diff?.defaultProfileChanged).toBe(true);
    expect(diff?.defaultProfileFieldChanges).toEqual([{ field: "usenetDelay", from: 0, to: 10 }]);
  });

  test("delayProfilesToDiffEntries - builds a DiffEntry for the default profile", async () => {
    const diff = {
      defaultProfileChanged: true,
      additionalProfilesChanged: false,
      missingTags: [],
      defaultProfile: {} as any,
      additionalProfiles: [],
      defaultProfileFieldChanges: [{ field: "usenetDelay", from: 0, to: 10 }],
      additionalProfilesFieldChanges: [],
    };

    const entries = delayProfilesToDiffEntries(diff);

    expect(entries).toEqual([
      { resourceType: "DelayProfile", name: "default", action: "update", fieldChanges: [{ field: "usenetDelay", from: 0, to: 10 }] },
    ]);
  });
});

describe("areTagsEqual", () => {
  test("does not mutate input arrays", async () => {
    const left = [3, 1, 2];
    const right = [2, 3, 1];

    expect(areTagsEqual(left, right)).toBe(true);
    expect(left).toEqual([3, 1, 2]);
    expect(right).toEqual([2, 3, 1]);
  });
});

describe("tag matching", () => {
  test("mapDelayProfileTags matches labels case-insensitively", () => {
    expect(mapDelayProfileTags({ tags: ["Test", "other"] }, [{ id: 1, label: "test" }])).toEqual([1]);
  });

  test("mapDelayProfileTags drops labels the server does not have", () => {
    expect(mapDelayProfileTags({ tags: ["test", "missing"] }, [{ id: 1, label: "test" }])).toEqual([1]);
  });

  test("a case-variant label is not reported as missing", async () => {
    const configProfiles = {
      default: {
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet",
        usenetDelay: 20,
        torrentDelay: 0,
        tags: ["Test"],
      },
    };

    delayApi.getDelayProfiles.mockResolvedValue([
      {
        id: 7,
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [],
      },
    ]);

    const diff = await sonarrDelay().calculateDiff(configProfiles, [{ id: 1, label: "test" }]);

    expect(diff?.missingTags).toEqual([]);
  });

  test("a case-variant label in an additional profile does not report a tag change", async () => {
    const configProfiles = {
      additional: [
        {
          enableUsenet: true,
          enableTorrent: false,
          preferredProtocol: "usenet",
          usenetDelay: 10,
          torrentDelay: 0,
          bypassIfHighestQuality: false,
          bypassIfAboveCustomFormatScore: false,
          minimumCustomFormatScore: 0,
          order: 2,
          tags: ["Test"],
        },
      ],
    };

    delayApi.getDelayProfiles.mockResolvedValue([
      {
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 1,
        tags: [],
      },
      {
        id: 1,
        enableUsenet: true,
        enableTorrent: false,
        preferredProtocol: "usenet" as any,
        usenetDelay: 10,
        torrentDelay: 0,
        bypassIfHighestQuality: false,
        bypassIfAboveCustomFormatScore: false,
        minimumCustomFormatScore: 0,
        order: 2,
        tags: [1],
      },
    ]);

    const diff = await sonarrDelay().calculateDiff(configProfiles, [{ id: 1, label: "test" }]);

    expect(diff).toBeNull();
  });
});
