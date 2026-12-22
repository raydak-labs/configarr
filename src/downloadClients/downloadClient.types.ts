import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";
import type { InputConfigDownloadClient } from "../types/config.types";

export type SecretUpdateMode = boolean | "on_test_failure";

export type DownloadClientField = {
  name?: string | null;
  value?: unknown;
  order?: number;
  label?: string | null;
  unit?: string | null;
  helpText?: string | null;
  helpTextWarning?: string | null;
  helpLink?: string | null;
  type?: string | null;
  advanced?: boolean;
  selectOptions?: unknown;
  selectOptionsProviderAction?: string | null;
  section?: string | null;
  hidden?: string | null;
  privacy?: string | null;
  placeholder?: string | null;
  isFloat?: boolean;
};

export type DownloadClientShared = {
  id?: number;
  name?: string | null;
  fields?: DownloadClientField[] | null;
  implementationName?: string | null;
  implementation?: string | null;
  configContract?: string | null;
  infoLink?: string | null;
  tags?: number[] | null;
  enable?: boolean;
  protocol?: string;
  priority?: number;
};

export type MediaDownloadClientResource = DownloadClientShared & {
  removeCompletedDownloads?: boolean;
  removeFailedDownloads?: boolean;
};

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface ConnectionTestResult {
  success: boolean;
  message?: string;
  error?: string;
}

export type DownloadClientDiff<T extends DownloadClientShared> = {
  create: InputConfigDownloadClient[];
  update: {
    config: InputConfigDownloadClient;
    server: T;
    partialUpdate: boolean;
    fieldChanges: FieldChange[];
    updatePassword?: boolean;
  }[];
  unchanged: { config: InputConfigDownloadClient; server: T }[];
  /** Equal, enabled clients whose stored secret still has to be tested. `calculateDiff` does not call the API. */
  secretProbe: { config: InputConfigDownloadClient; server: T; partialUpdate: boolean }[];
  deleted: T[];
};

export interface DownloadClientSyncResult {
  added: number;
  updated: number;
  removed: number;
  /** Configured or unmanaged clients left unapplied: rejected writes plus entries skipped by validation. */
  failed: number;
  /** One message per create, update or delete that failed. Entries skipped by validation only warn, so they are not listed. */
  errors: string[];
  diffEntries: DiffEntry[];
}
