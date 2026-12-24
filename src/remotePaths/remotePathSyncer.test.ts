import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RemotePathMappingResource } from "./remotePath.types";
import { remotePathsToDiffEntries, syncRemotePaths } from "./remotePathSyncer";

// Mock env - use importOriginal to preserve other env functions
vi.mock("../env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../env")>();
  return {
    ...actual,
    getEnvs: vi.fn(() => ({
      DRY_RUN: false,
      LOG_LEVEL: "silent",
      DEBUG_CREATE_FILES: false,
      CONFIGARR_VERSION: "test",
      ROOT_PATH: "/tmp/test",
    })),
  };
});

vi.mock("../logger");

describe("remotePathSyncer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return early when no remote_paths in config", async () => {
    const config: any = {
      custom_formats: [],
      quality_profiles: [],
      download_clients: {},
    };

    const result = await syncRemotePaths({} as any, "RADARR", config);

    expect(result).toEqual({
      created: 0,
      updated: 0,
      deleted: 0,
      unchanged: 0,
      arrType: "RADARR",
      diffEntries: [],
    });
  });

  it("should return zero counts when no changes needed", async () => {
    const config: any = {
      custom_formats: [],
      quality_profiles: [],
      download_clients: {
        remote_paths: [],
      },
    };

    const result = await syncRemotePaths({} as any, "RADARR", config);

    expect(result.created).toBe(0);
    expect(result.updated).toBe(0);
    expect(result.deleted).toBe(0);
    expect(result.arrType).toBe("RADARR");
  });

  describe("integration tests", () => {
    let mockRadarrClient: any;

    beforeEach(() => {
      mockRadarrClient = {
        getRemotePathMappings: vi.fn(),
        createRemotePathMapping: vi.fn(),
        updateRemotePathMapping: vi.fn(),
        deleteRemotePathMapping: vi.fn(),
      };
    });

    it("should handle already exists error by falling back to update", async () => {
      const serverMappings: RemotePathMappingResource[] = [
        { id: 1, host: "transmission", remotePath: "/downloads", localPath: "/old/path" },
      ];

      mockRadarrClient.getRemotePathMappings.mockResolvedValue(serverMappings);
      mockRadarrClient.createRemotePathMapping.mockRejectedValue(new Error("RemotePath already configured"));
      mockRadarrClient.updateRemotePathMapping.mockResolvedValue({
        id: 1,
        host: "transmission",
        remotePath: "/downloads",
        localPath: "/new/path",
      });

      const config: any = {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [
            {
              host: "transmission",
              remote_path: "/downloads",
              local_path: "/new/path",
            },
          ],
        },
      };

      const result = await syncRemotePaths(mockRadarrClient, "RADARR", config);

      expect(result.updated).toBe(1);
      expect(mockRadarrClient.updateRemotePathMapping).toHaveBeenCalledWith(
        "1",
        expect.objectContaining({
          id: 1,
          host: "transmission",
          remotePath: "/downloads",
          localPath: "/new/path",
        }),
      );
    });

    it("should normalize paths with trailing slashes for comparison", async () => {
      const serverMappings: RemotePathMappingResource[] = [
        { id: 1, host: "transmission", remotePath: "/downloads/", localPath: "/data/downloads" },
      ];

      mockRadarrClient.getRemotePathMappings.mockResolvedValue(serverMappings);

      const config: any = {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [
            {
              host: "transmission",
              remote_path: "/downloads",
              local_path: "/data/downloads",
            },
          ],
        },
      };

      const result = await syncRemotePaths(mockRadarrClient, "RADARR", config);

      // Should be detected as unchanged (paths are the same after normalization)
      expect(result.unchanged).toBe(1);
      expect(result.created).toBe(0);
      expect(result.updated).toBe(0);
      expect(mockRadarrClient.createRemotePathMapping).not.toHaveBeenCalled();
    });

    it("should treat local_path trailing slashes as unchanged", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "transmission", remotePath: "/downloads/tv", localPath: "/downloads/1/" },
      ]);

      const result = await syncRemotePaths(mockRadarrClient, "SONARR", {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [{ host: "transmission", remote_path: "/downloads/tv", local_path: "/downloads/1" }],
        },
      } as any);

      expect(result.unchanged).toBe(1);
      expect(result.updated).toBe(0);
      expect(mockRadarrClient.updateRemotePathMapping).not.toHaveBeenCalled();
    });

    it("should treat a UNC remote_path with trailing backslash as unchanged", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "download-client", remotePath: "\\\\server\\downloads\\", localPath: "/data/downloads/" },
      ]);

      const config: any = {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [{ host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: "/data/downloads" }],
        },
      };

      const first = await syncRemotePaths(mockRadarrClient, "LIDARR", config);
      const second = await syncRemotePaths(mockRadarrClient, "LIDARR", config);

      expect(first).toMatchObject({ created: 0, updated: 0, deleted: 0, unchanged: 1 });
      expect(second).toMatchObject({ created: 0, updated: 0, deleted: 0, unchanged: 1 });
      expect(mockRadarrClient.createRemotePathMapping).not.toHaveBeenCalled();
      expect(mockRadarrClient.updateRemotePathMapping).not.toHaveBeenCalled();
    });

    it("should create a UNC remote_path that does not exist on the server", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([]);
      mockRadarrClient.createRemotePathMapping.mockResolvedValue({ id: 1 });

      const result = await syncRemotePaths(mockRadarrClient, "LIDARR", {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [{ host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: "/data/downloads" }],
        },
      } as any);

      expect(result.created).toBe(1);
      expect(mockRadarrClient.createRemotePathMapping).toHaveBeenCalledWith({
        host: "download-client",
        remotePath: String.raw`\\server\downloads`,
        localPath: "/data/downloads",
      });
    });

    it("should treat a UNC local_path with trailing backslash as unchanged", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "download-client", remotePath: "\\\\server\\downloads\\", localPath: "\\\\server\\downloads\\" },
      ]);

      const result = await syncRemotePaths(mockRadarrClient, "LIDARR", {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [
            { host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: String.raw`\\server\downloads` },
          ],
        },
      } as any);

      expect(result.unchanged).toBe(1);
      expect(result.updated).toBe(0);
    });

    it("should not match UNC remote_paths on different servers", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "download-client", remotePath: "\\\\other\\downloads\\", localPath: "/data/downloads" },
      ]);
      mockRadarrClient.createRemotePathMapping.mockResolvedValue({ id: 2 });

      const result = await syncRemotePaths(mockRadarrClient, "LIDARR", {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [{ host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: "/data/downloads" }],
        },
      } as any);

      expect(result.created).toBe(1);
      expect(mockRadarrClient.createRemotePathMapping).toHaveBeenCalledTimes(1);
    });

    it("should not match a forward-slash UNC path with a backslash UNC path", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "download-client", remotePath: "//server/downloads", localPath: "/data/downloads" },
      ]);
      mockRadarrClient.createRemotePathMapping.mockResolvedValue({ id: 2 });

      const result = await syncRemotePaths(mockRadarrClient, "LIDARR", {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [{ host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: "/data/downloads" }],
        },
      } as any);

      expect(result.created).toBe(1);
      expect(mockRadarrClient.createRemotePathMapping).toHaveBeenCalledTimes(1);
    });

    it("should not match a POSIX remote_path ending in a backslash", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "transmission", remotePath: "/downloads", localPath: "/data/downloads" },
      ]);
      mockRadarrClient.createRemotePathMapping.mockResolvedValue({ id: 2 });

      const result = await syncRemotePaths(mockRadarrClient, "RADARR", {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [{ host: "transmission", remote_path: "/downloads\\", local_path: "/data/downloads" }],
        },
      } as any);

      expect(result.created).toBe(1);
      expect(mockRadarrClient.createRemotePathMapping).toHaveBeenCalledWith(expect.objectContaining({ remotePath: "/downloads\\" }));
    });

    it("should not treat a POSIX local_path ending in a backslash as the same path", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "transmission", remotePath: "/downloads", localPath: "/data/downloads\\" },
      ]);

      const result = await syncRemotePaths(mockRadarrClient, "RADARR", {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [{ host: "transmission", remote_path: "/downloads", local_path: "/data/downloads" }],
        },
      } as any);

      expect(result.updated).toBe(1);
      expect(result.unchanged).toBe(0);
    });

    it("keeps server-only mapping fields on an update", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "transmission", remotePath: "/downloads", localPath: "/old/path", downloadClientId: 42 },
      ]);

      const result = await syncRemotePaths(mockRadarrClient, "CHAPTARR", {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [{ host: "transmission", remote_path: "/downloads", local_path: "/new/path" }],
        },
      } as any);

      expect(result.updated).toBe(1);
      expect(mockRadarrClient.updateRemotePathMapping).toHaveBeenCalledWith(
        "1",
        expect.objectContaining({ id: 1, localPath: "/new/path", downloadClientId: 42 }),
      );
    });

    it("should delete all mappings when delete_unmanaged_remote_paths is true with empty array", async () => {
      const serverMappings: RemotePathMappingResource[] = [
        { id: 1, host: "transmission", remotePath: "/downloads", localPath: "/data/downloads" },
        { id: 2, host: "qbittorrent", remotePath: "/downloads", localPath: "/data/downloads2" },
      ];

      mockRadarrClient.getRemotePathMappings.mockResolvedValue(serverMappings);
      mockRadarrClient.deleteRemotePathMapping.mockResolvedValue(undefined);

      const config: any = {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [],
          delete_unmanaged_remote_paths: true,
        },
      };

      const result = await syncRemotePaths(mockRadarrClient, "RADARR", config);

      expect(result.deleted).toBe(2);
      expect(mockRadarrClient.deleteRemotePathMapping).toHaveBeenCalledWith("1");
      expect(mockRadarrClient.deleteRemotePathMapping).toHaveBeenCalledWith("2");
    });

    it("should create and update mappings based on diff", async () => {
      const serverMappings: RemotePathMappingResource[] = [
        { id: 1, host: "transmission", remotePath: "/downloads", localPath: "/old/path" },
        { id: 2, host: "qbittorrent", remotePath: "/downloads", localPath: "/data/downloads" },
      ];

      mockRadarrClient.getRemotePathMappings.mockResolvedValue(serverMappings);
      mockRadarrClient.createRemotePathMapping.mockResolvedValue({
        id: 3,
        host: "download-client",
        remotePath: "/downloads",
        localPath: "/data/downloads",
      });
      mockRadarrClient.updateRemotePathMapping.mockResolvedValue({
        id: 1,
        host: "transmission",
        remotePath: "/downloads",
        localPath: "/new/path",
      });

      const config: any = {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [
            {
              host: "transmission",
              remote_path: "/downloads",
              local_path: "/new/path", // Update
            },
            {
              host: "download-client",
              remote_path: "/downloads",
              local_path: "/data/downloads", // Create
            },
          ],
        },
      };

      const result = await syncRemotePaths(mockRadarrClient, "RADARR", config);

      expect(result.created).toBe(1);
      expect(result.updated).toBe(1);
      expect(result.deleted).toBe(1); // qbittorrent deleted
      expect(mockRadarrClient.createRemotePathMapping).toHaveBeenCalledWith({
        host: "download-client",
        remotePath: "/downloads",
        localPath: "/data/downloads",
      });
      expect(mockRadarrClient.updateRemotePathMapping).toHaveBeenCalledWith(
        "1",
        expect.objectContaining({
          id: 1,
          host: "transmission",
          remotePath: "/downloads",
          localPath: "/new/path",
        }),
      );
    });

    it("keeps unlisted mappings with skipDeletions and still creates and updates", async () => {
      mockRadarrClient.getRemotePathMappings.mockResolvedValue([
        { id: 1, host: "transmission", remotePath: "/downloads", localPath: "/old/path" },
        { id: 2, host: "qbittorrent", remotePath: "/downloads", localPath: "/data/downloads" },
      ]);
      const config: any = {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [
            { host: "transmission", remote_path: "/downloads", local_path: "/new/path" },
            { host: "new", remote_path: "/downloads", local_path: "/data/downloads" },
          ],
        },
      };

      const result = await syncRemotePaths(mockRadarrClient, "RADARR", config, { skipDeletions: true });

      expect(result).toMatchObject({ created: 1, updated: 1, deleted: 0 });
      expect(result.diffEntries.map((entry) => entry.action)).toEqual(["create", "update"]);
      expect(mockRadarrClient.deleteRemotePathMapping).not.toHaveBeenCalled();
    });

    it("should handle different hosts with same remote path", async () => {
      const serverMappings: RemotePathMappingResource[] = [];

      mockRadarrClient.getRemotePathMappings.mockResolvedValue(serverMappings);
      mockRadarrClient.createRemotePathMapping
        .mockResolvedValueOnce({
          id: 1,
          host: "transmission",
          remotePath: "/downloads",
          localPath: "/data/downloads",
        })
        .mockResolvedValueOnce({
          id: 2,
          host: "qbittorrent",
          remotePath: "/downloads",
          localPath: "/data/downloads2",
        });

      const config: any = {
        custom_formats: [],
        quality_profiles: [],
        download_clients: {
          remote_paths: [
            {
              host: "transmission",
              remote_path: "/downloads",
              local_path: "/data/downloads",
            },
            {
              host: "qbittorrent",
              remote_path: "/downloads",
              local_path: "/data/downloads2",
            },
          ],
        },
      };

      const result = await syncRemotePaths(mockRadarrClient, "RADARR", config);

      expect(result.created).toBe(2);
      expect(mockRadarrClient.createRemotePathMapping).toHaveBeenCalledTimes(2);
    });
  });

  describe("remotePathsToDiffEntries", () => {
    it("builds create, update, and delete entries", () => {
      const diff = {
        toCreate: [{ host: "host1", remote_path: "/remote", local_path: "/local" }],
        toUpdate: [
          {
            id: 1,
            config: { host: "host2", remote_path: "/remote2", local_path: "/new-local" },
            server: { id: 1, host: "host2", remotePath: "/remote2", localPath: "/old-local" },
          },
        ],
        toDelete: [{ id: 2, host: "host3", remotePath: "/remote3" }],
        unchanged: 0,
      };

      const entries = remotePathsToDiffEntries(diff);

      expect(entries).toEqual([
        { resourceType: "RemotePathMapping", name: "host1 -> /remote", action: "create" },
        {
          resourceType: "RemotePathMapping",
          name: "host2 -> /remote2",
          action: "update",
          fieldChanges: [{ field: "localPath", from: "/old-local", to: "/new-local" }],
        },
        { resourceType: "RemotePathMapping", name: "host3 -> /remote3", action: "delete" },
      ]);
    });
  });
});
