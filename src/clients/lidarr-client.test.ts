import { describe, it } from "vitest";
import { expectDownloadClientRedacted } from "./downloadClientRedaction";
import { LidarrClient } from "./lidarr-client";
import { expectNotificationWriteRedacted } from "./notificationWriteRedaction";

describe("LidarrClient notification writes", () => {
  it("create and update keep the failure body out of logs and errors", async () => {
    await expectNotificationWriteRedacted(new LidarrClient("http://arr.test", "api-key"));
  });
});

describe("LidarrClient download client error redaction", () => {
  it("keeps download client failure bodies out of logs and errors", async () => {
    await expectDownloadClientRedacted(new LidarrClient("http://arr.test", "api-key"));
  });
});
