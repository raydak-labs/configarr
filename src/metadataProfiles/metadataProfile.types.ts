import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";
import type { InputConfigMetadataProfile } from "../types/config.types";

// All metadata profiles must have at least id and name
export interface BaseMetadataProfileResource {
  id?: number;
  name?: string | null;
}

export interface MetadataProfileDiff<T extends BaseMetadataProfileResource = BaseMetadataProfileResource> {
  missingOnServer: InputConfigMetadataProfile[];
  changed: Array<{ config: InputConfigMetadataProfile; server: T; fieldChanges: FieldChange[] }>;
  noChanges: T[];
}

export interface MetadataProfileSyncResult {
  added: number;
  removed: number;
  updated: number;
  diffEntries: DiffEntry[];
}
