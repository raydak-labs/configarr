import { beforeEach, describe, expect, it, vi } from "vitest";
import { SeerrSyncer } from "./seerrSyncer";

const seerrClient = { getMainSettings: vi.fn(), updateMainSettings: vi.fn() };

vi.mock("../logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../clients/client", () => ({ getClient: vi.fn(() => seerrClient) }));

const instance = { base_url: "http://seerr:5055", api_key: "key" };
const httpError = (status: number) => new Error(`HTTP ${status}`, { cause: { response: { status } } });

describe("SeerrSyncer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports an empty diff for a set-up instance", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });

    const result = await new SeerrSyncer().run(instance, "main");

    expect(result).toEqual({ report: { arrType: "SEERR", instanceName: "main", entries: [] }, errors: [] });
  });

  it("reports a 403 from the settings API as a set-up error instead of throwing", async () => {
    seerrClient.getMainSettings.mockRejectedValue(httpError(403));

    const result = await new SeerrSyncer().run(instance, "main");

    expect(result.report.entries).toEqual([]);
    expect(result.errors).toEqual([expect.stringContaining("Seerr must be set up before configarr can manage it")]);
  });

  it("syncs main_settings and reports the change", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });

    const result = await new SeerrSyncer().run({ ...instance, main_settings: { applicationTitle: "Configarr" } }, "main");

    expect(seerrClient.updateMainSettings).toHaveBeenCalledWith({ applicationTitle: "Configarr" });
    expect(result.report.entries).toEqual([expect.objectContaining({ resourceType: "SeerrMainSettings", action: "update" })]);
  });

  it("lets any other settings failure fail the instance", async () => {
    seerrClient.getMainSettings.mockRejectedValue(httpError(500));

    await expect(new SeerrSyncer().run(instance, "main")).rejects.toThrow("HTTP 500");
  });
});
