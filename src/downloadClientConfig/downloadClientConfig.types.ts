import type { FieldChange } from "../diffReport/diffReport.types";

export type DownloadClientConfigSyncResult = {
  updated: boolean;
  arrType: string;
  fieldChanges: FieldChange[];
};
