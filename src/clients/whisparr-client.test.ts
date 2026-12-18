import { describe, it } from "vitest";
import { expectDownloadClientRedacted } from "./downloadClientRedaction";
import { expectNotificationWriteRedacted } from "./notificationWriteRedaction";
import { WhisparrClient } from "./whisparr-client";

describe("WhisparrClient notification writes", () => {
  it("create and update keep the failure body out of logs and errors", async () => {
    await expectNotificationWriteRedacted(new WhisparrClient("http://arr.test", "api-key"));
  });
});

describe("WhisparrClient download client error redaction", () => {
  it("keeps download client failure bodies out of logs and errors", async () => {
    await expectDownloadClientRedacted(new WhisparrClient("http://arr.test", "api-key"));
  });
});
