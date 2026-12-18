import { describe, it } from "vitest";
import { expectDownloadClientRedacted } from "./downloadClientRedaction";
import { expectNotificationWriteRedacted } from "./notificationWriteRedaction";
import { ReadarrClient } from "./readarr-client";

describe("ReadarrClient notification writes", () => {
  it("create and update keep the failure body out of logs and errors", async () => {
    await expectNotificationWriteRedacted(new ReadarrClient("http://arr.test", "api-key"));
  });
});

describe("ReadarrClient download client error redaction", () => {
  it("keeps download client failure bodies out of logs and errors", async () => {
    await expectDownloadClientRedacted(new ReadarrClient("http://arr.test", "api-key"));
  });
});
