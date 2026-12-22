import { z } from "zod";
import type { ServerCache } from "../cache";
import type { DownloadClientsClient, TagsClient } from "../clients/capabilities";
import { httpStatus } from "../clients/connection";
import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";
import { isSecretFieldName, SECRET_MASK } from "../diffReport/redactSecrets";
import { getEnvs } from "../env";
import { logger } from "../logger";
import { buildTagPlaceholders, ensureTags, resolveTagNames } from "../tags/tags";
import type { ArrType } from "../types/common.types";
import type { InputConfigDownloadClient, MergedConfigInstance } from "../types/config.types";
import { camelToSnake, snakeToCamel } from "../util";
import { ConfigValidationError } from "../validation";
import type {
  DownloadClientDiff,
  DownloadClientShared,
  DownloadClientSyncResult,
  SecretUpdateMode,
  ValidationResult,
} from "./downloadClient.types";

// Constants
const PRIORITY_MIN = 1;
const PRIORITY_MAX = 50;
const NAME_MAX_LENGTH = 100;

const DownloadClientConfigSchema = z.object({
  name: z
    .string()
    .min(1, "Download client name is required")
    .max(NAME_MAX_LENGTH, `Download client name must be ${NAME_MAX_LENGTH} characters or less`),
  type: z.string().min(1, "Download client type is required"),
  enable: z.boolean().optional().default(true),
  priority: z.number().int("Priority must be an integer").positive("Priority must be positive").optional().default(1),
  remove_completed_downloads: z.boolean().optional().default(true),
  remove_failed_downloads: z.boolean().optional().default(true),
  fields: z.record(z.string(), z.unknown()).optional(),
  sensitive_fields: z.array(z.string().trim().min(1, "Sensitive field name cannot be empty")).optional(),
  tags: z
    .array(z.union([z.string().min(1, "Tag name cannot be empty"), z.number().int().positive("Tag ID must be a positive integer")]))
    .optional()
    .default([]),
});

function normalizeSensitiveFieldKey(fieldName: string): string {
  const withoutPrefix = fieldName.trim().replace(/^fields\./i, "");
  return snakeToCamel(withoutPrefix).toLowerCase();
}

/**
 * Redacts output diff values for user-declared `sensitive_fields` without changing
 * comparison or `update_password` behavior (the server returns these fields in plaintext).
 * Only matches `fields.*` entries so top-level properties like `priority` are never masked.
 */
export function redactConfiguredSensitiveFields(fieldChanges: FieldChange[], sensitiveFields?: string[]): FieldChange[] {
  if (!sensitiveFields || sensitiveFields.length === 0) {
    return fieldChanges;
  }

  const sensitiveSet = new Set(sensitiveFields.map(normalizeSensitiveFieldKey));
  return fieldChanges.map((change) =>
    /^fields\./i.test(change.field) && sensitiveSet.has(normalizeSensitiveFieldKey(change.field))
      ? { ...change, from: SECRET_MASK, to: SECRET_MASK }
      : change,
  );
}

export function downloadClientDiffToDiffEntries<T extends DownloadClientShared>(
  diff: DownloadClientDiff<T>,
  unmanagedToDelete: T[],
): DiffEntry[] {
  const entries: DiffEntry[] = diff.create.map((c) => ({
    resourceType: "DownloadClient",
    name: c.name,
    action: "create" as const,
  }));

  for (const { config, fieldChanges } of diff.update) {
    entries.push({
      resourceType: "DownloadClient",
      name: config.name,
      action: "update",
      fieldChanges: redactConfiguredSensitiveFields(fieldChanges, config.sensitive_fields),
    });
  }

  entries.push(
    ...unmanagedToDelete.map((c) => ({
      resourceType: "DownloadClient",
      name: c.name ?? "unknown",
      action: "delete" as const,
    })),
  );

  return entries;
}

export function filterUnmanagedDownloadClients<T extends DownloadClientShared>(
  serverClients: T[],
  configClients: InputConfigDownloadClient[],
  deleteConfig: Exclude<MergedConfigInstance["download_clients"], undefined>["delete_unmanaged"],
): T[] {
  const { enabled = false, ignore = [] } = deleteConfig ?? {};
  if (!enabled) return [];

  const configKeys = new Set(configClients.filter((c) => c.name && c.type).map((c) => `${c.name}::${c.type.toLowerCase()}`));
  return serverClients.filter((server) => {
    const name = server.name ?? "";
    const implementation = server.implementation?.toLowerCase() ?? "";
    return !configKeys.has(`${name}::${implementation}`) && !ignore.includes(name);
  });
}

export abstract class BaseDownloadClientSync<T extends DownloadClientShared> {
  protected readonly logger = logger;
  private schema: T[] | null = null;

  constructor(protected readonly api: DownloadClientsClient<T> & TagsClient) {}

  protected getApi(): DownloadClientsClient<T> & TagsClient {
    return this.api;
  }

  protected abstract getArrType(): ArrType;

  /** Shared diff: reads no per-arr field, so it lives here and only the comparison hooks stay per-arr. */
  public abstract isDownloadClientEqual(
    config: InputConfigDownloadClient,
    server: T,
    cache: ServerCache,
    updatePassword?: SecretUpdateMode,
  ): { equal: boolean; changes: FieldChange[] };

  public abstract shouldUsePartialUpdate(config: InputConfigDownloadClient): boolean;

  public abstract resolveConfig(
    config: InputConfigDownloadClient,
    cache: ServerCache,
    serverClient?: T,
    partialUpdate?: boolean,
    updatePassword?: SecretUpdateMode,
  ): Promise<T>;

  public normalizeConfigFields(configFields: Record<string, unknown>, arrType: ArrType): Record<string, unknown> {
    const normalized: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(configFields)) {
      // Convert to camelCase
      const camelKey = snakeToCamel(key);
      normalized[camelKey] = value;

      // Keep original key if different (for backward compatibility with snake_case)
      if (key !== camelKey) {
        normalized[key] = value;
      }
    }

    return normalized;
  }

  /**
   * A tag the server does not have yet is represented by a negative placeholder id while diffing
   * (see `tagPlaceholders`). No *arr ever hands out a negative tag id, so those entries are reported
   * by label instead - the same convention as `providerResourceSync`. Real ids stay as they are.
   */
  private renderTagIds(ids: number[], placeholders?: Map<string, number>): Array<number | string> {
    if (!placeholders || placeholders.size === 0) {
      return ids;
    }

    const byId = new Map(Array.from(placeholders, ([label, id]) => [id, label]));

    return ids.map((id) => (id < 0 ? (byId.get(id) ?? id) : id));
  }
  protected isSecretField(fieldName: string): boolean {
    return isSecretFieldName(fieldName);
  }

  private hasConfiguredSecretField(config: InputConfigDownloadClient): boolean {
    if (!config.fields) {
      return false;
    }
    const normalized = this.normalizeConfigFields(config.fields, this.getArrType());
    return Object.entries(normalized).some(([key, value]) => {
      return this.isSecretField(key) && typeof value === "string" && value !== SECRET_MASK;
    });
  }

  private getMaskedSecretFieldChanges(config: InputConfigDownloadClient, serverClient: T, cache: ServerCache): FieldChange[] {
    const rawChanges = this.isDownloadClientEqual(config, serverClient, cache, true).changes;
    const masked = rawChanges
      .filter((change) => this.isSecretField(change.field))
      .map((change) => ({
        field: change.field,
        from: SECRET_MASK,
        to: SECRET_MASK,
      }));

    if (masked.length > 0) {
      return masked;
    }

    const normalized = this.normalizeConfigFields(config.fields || {}, this.getArrType());
    const fallbackChanges: FieldChange[] = [];
    for (const [key, value] of Object.entries(normalized)) {
      if (this.isSecretField(key) && typeof value === "string" && value.length > 0 && value !== SECRET_MASK) {
        fallbackChanges.push({
          field: `fields.${key}`,
          from: SECRET_MASK,
          to: SECRET_MASK,
        });
      }
    }
    return fallbackChanges;
  }

  protected collectSharedFieldChanges(
    config: InputConfigDownloadClient,
    server: T,
    cache: ServerCache,
    updatePassword: SecretUpdateMode = false,
  ): FieldChange[] {
    const changes: FieldChange[] = [];

    if (config.enable !== undefined && config.enable !== server.enable) {
      changes.push({ field: "enable", from: server.enable, to: config.enable });
    }
    if (config.priority !== undefined && config.priority !== server.priority) {
      changes.push({ field: "priority", from: server.priority, to: config.priority });
    }

    const normalizedConfigFields = this.normalizeConfigFields(config.fields || {}, this.getArrType());
    const serverFields = server.fields || [];

    for (const serverField of serverFields) {
      const fieldName = serverField.name;
      if (!fieldName) continue;

      const configValue = normalizedConfigFields[fieldName];
      const serverValue = serverField.value;

      if (configValue === undefined) continue;

      let valuesMatch = JSON.stringify(configValue) === JSON.stringify(serverValue);

      const shouldUpdatePassword = updatePassword === true;
      // A stored secret is not comparable with the configuration. While secrets are not being
      // written, any configured string, including "", is treated as equal so an update never
      // rewrites a secret, even when the stored value is empty.
      if (!valuesMatch && this.isSecretField(fieldName) && typeof configValue === "string" && !shouldUpdatePassword) {
        valuesMatch = true;
      }

      if (!valuesMatch) {
        changes.push({ field: `fields.${fieldName}`, from: serverValue, to: configValue });
      }
    }

    const serverFieldNames = new Set(
      serverFields.map((f) => f.name).filter((name): name is string => typeof name === "string" && name.length > 0),
    );

    for (const key of Object.keys(normalizedConfigFields)) {
      if (key !== snakeToCamel(key)) {
        continue;
      }

      if (!serverFieldNames.has(key) && normalizedConfigFields[key] !== undefined) {
        this.logger.warn(`Config field '${key}' does not exist on server`);
        changes.push({ field: `fields.${key}`, from: undefined, to: normalizedConfigFields[key] });
      }
    }

    const configTags = config.tags;
    if (configTags !== undefined) {
      const placeholders = this.tagPlaceholders(configTags, cache);
      const { ids: resolvedTagIds } = resolveTagNames(configTags, cache.tags, { placeholders });
      const serverTags = server.tags ?? [];

      const sortedConfigTagIds = [...resolvedTagIds].sort();
      const sortedServerTags = [...serverTags].sort();

      if (JSON.stringify(sortedConfigTagIds) !== JSON.stringify(sortedServerTags)) {
        changes.push({ field: "tags", from: sortedServerTags, to: this.renderTagIds(sortedConfigTagIds, placeholders) });
      }
    }

    return changes;
  }

  protected resolveDownloadClientTags(config: InputConfigDownloadClient, cache: ServerCache, serverClient?: T): number[] {
    if (config.tags === undefined) {
      return serverClient?.tags ?? [];
    }

    const { ids } = resolveTagNames(config.tags, cache.tags, { placeholders: this.tagPlaceholders(config.tags, cache) });
    return ids;
  }

  protected findImplementationInSchema(schema: T[], implementation: string): T | undefined {
    return schema.find((s) => s.implementation?.toLowerCase() === implementation.toLowerCase());
  }

  protected mergeFieldsWithSchema<F extends { name?: string | null; value?: unknown }>(
    schemaFields: F[],
    configFields: Record<string, unknown>,
    arrType: ArrType,
    serverFields: F[] | null | undefined,
    partialUpdate = false,
    updatePassword: SecretUpdateMode = true,
  ): F[] {
    const normalizedFields = this.normalizeConfigFields(configFields, arrType);
    const baseFields = partialUpdate && serverFields ? serverFields : schemaFields;

    return baseFields.map((field) => {
      const fieldName = field.name ?? "";
      const isSecret = this.isSecretField(fieldName);
      const shouldUpdatePassword = updatePassword === true;
      const configValue = normalizedFields[fieldName];

      // A secret is only written when the YAML sets it. An omitted secret keeps the stored value,
      // even when update_password is true.
      if (isSecret && configValue === undefined && serverFields) {
        const serverField = serverFields.find((f) => f.name === fieldName);
        if (serverField) {
          return { ...field, value: serverField.value };
        }
      }

      if (!shouldUpdatePassword && isSecret && serverFields) {
        const serverField = serverFields.find((f) => f.name === fieldName);
        if (serverField) {
          return { ...field, value: serverField.value };
        }
      }

      return configValue !== undefined ? { ...field, value: configValue } : field;
    });
  }

  protected validateDownloadClientConfig(config: unknown): {
    valid: boolean;
    errors: string[];
    warnings: string[];
    data?: z.infer<typeof DownloadClientConfigSchema>;
  } {
    const result = DownloadClientConfigSchema.safeParse(config);

    return result.success
      ? { valid: true, errors: [], warnings: [], data: result.data }
      : {
          valid: false,
          errors: result.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`),
          warnings: [],
        };
  }

  public validateDownloadClient(config: InputConfigDownloadClient, schema: T[]): ValidationResult {
    const zodValidation = this.validateDownloadClientConfig(config);

    if (!zodValidation.valid) {
      return zodValidation;
    }

    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate type exists in server schema
    const template = this.findImplementationInSchema(schema, config.type);
    if (!template) {
      const availableTypes = schema
        .map((s) => s.implementation)
        .filter(Boolean)
        .join(", ");
      errors.push(`Unknown download client type '${config.type}'. Available types: ${availableTypes}`);
    } else {
      // Validate potentially required fields and configured field names.
      const requiredFields = (template.fields ?? []).filter((f) => f.value === undefined || f.value === null || f.value === "");

      // Normalize config fields to check against schema field names.
      const arrType = this.getArrType();
      const normalizedFields = this.normalizeConfigFields(config.fields || {}, arrType);
      const schemaFieldNames = new Set(
        (template.fields ?? []).map((field) => field.name).filter((fieldName): fieldName is string => !!fieldName),
      );

      for (const fieldName of Object.keys(normalizedFields)) {
        if (fieldName === snakeToCamel(fieldName) && !schemaFieldNames.has(fieldName)) {
          errors.push(`Field '${fieldName}' does not exist for download client type '${config.type}'`);
        }
      }

      if (config.sensitive_fields && config.sensitive_fields.length > 0) {
        const normalizedSchemaNames = new Set(Array.from(schemaFieldNames, (name) => name.toLowerCase()));
        for (const sensitiveField of config.sensitive_fields) {
          if (!normalizedSchemaNames.has(normalizeSensitiveFieldKey(sensitiveField))) {
            warnings.push(`Sensitive field '${sensitiveField}' does not match any field for download client type '${config.type}'`);
          }
        }
      }

      for (const field of requiredFields) {
        const fieldName = field.name;
        // Check if the field exists in either the original config or normalized fields
        const fieldExists = fieldName && ((config.fields && fieldName in config.fields) || fieldName in normalizedFields);

        if (fieldName && !fieldExists) {
          warnings.push(`Field '${camelToSnake(fieldName)}' may be required for ${config.type}`);
        }
      }
    }

    // Validate priority range
    if (config.priority !== undefined && (config.priority < PRIORITY_MIN || config.priority > PRIORITY_MAX)) {
      warnings.push(`Priority ${config.priority} is outside typical range (${PRIORITY_MIN}-${PRIORITY_MAX})`);
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  public setDownloadClientSchema(schema: T[]): void {
    this.schema = schema;
  }

  protected async getDownloadClientSchema(_cache: ServerCache): Promise<T[]> {
    if (this.schema) {
      return this.schema;
    }

    this.schema = await this.getApi().getDownloadClientSchema();
    return this.schema;
  }

  public filterUnmanagedClients(
    serverClients: T[],
    configClients: InputConfigDownloadClient[],
    deleteConfig: Exclude<MergedConfigInstance["download_clients"], undefined>["delete_unmanaged"],
  ): T[] {
    return filterUnmanagedDownloadClients(serverClients, configClients, deleteConfig);
  }

  async calculateDiff(
    configClients: InputConfigDownloadClient[],
    serverClients: T[],
    cache: ServerCache,
    updatePassword: SecretUpdateMode = false,
  ): Promise<DownloadClientDiff<T>> {
    const create: InputConfigDownloadClient[] = [];
    const update: DownloadClientDiff<T>["update"] = [];
    const unchanged: { config: InputConfigDownloadClient; server: T }[] = [];
    const secretProbe: DownloadClientDiff<T>["secretProbe"] = [];

    const isTestFailureMode = updatePassword === "on_test_failure";
    const comparisonUpdatePassword = isTestFailureMode ? false : updatePassword;

    for (const config of configClients) {
      const serverClient = serverClients.find(
        (s) => s.name === config.name && s.implementation?.toLowerCase() === config.type.toLowerCase(),
      );

      if (!serverClient) {
        create.push(config);
      } else {
        const comparison = this.isDownloadClientEqual(config, serverClient, cache, comparisonUpdatePassword);
        if (!comparison.equal) {
          // In test-failure mode a specified secret is part of every update: the other field
          // differences trigger the write, so send the configured secret with them.
          const includesSecret = isTestFailureMode && this.hasConfiguredSecretField(config);
          const rawFieldChanges = includesSecret
            ? [...comparison.changes, ...this.getMaskedSecretFieldChanges(config, serverClient, cache)]
            : comparison.changes;
          const fieldChanges = redactConfiguredSensitiveFields(rawFieldChanges, config.sensitive_fields);
          const partialUpdate = this.shouldUsePartialUpdate(config);
          update.push({
            config,
            server: serverClient,
            partialUpdate,
            fieldChanges,
            updatePassword: includesSecret ? true : comparisonUpdatePassword,
          });
        } else if (isTestFailureMode && serverClient.enable !== false && this.hasConfiguredSecretField(config)) {
          secretProbe.push({
            config,
            server: serverClient,
            partialUpdate: this.shouldUsePartialUpdate(config),
          });
        } else {
          unchanged.push({ config, server: serverClient });
        }
      }
    }

    const configKeys = new Set(configClients.map((c) => `${c.name}::${c.type.toLowerCase()}`));
    const deleted = serverClients.filter((s) => !configKeys.has(`${s.name ?? ""}::${s.implementation?.toLowerCase() ?? ""}`));

    return { create, update, unchanged, secretProbe, deleted };
  }

  /**
   * Runs the connection tests `calculateDiff` only listed.
   * A credential rejection schedules a secret update. A down client, a timeout, or an *arr 5xx does not.
   */
  private async resolveSecretProbes(diff: DownloadClientDiff<T>, cache: ServerCache): Promise<void> {
    for (const probe of diff.secretProbe) {
      try {
        await this.getApi().testDownloadClient(probe.server);
        diff.unchanged.push({ config: probe.config, server: probe.server });
      } catch (error: unknown) {
        if (!isCredentialTestFailure(error)) {
          const status = httpStatus(error);
          this.logger.info(
            `Download client "${probe.config.name}": connection test failed (${status == null ? "no response" : `HTTP ${status}`}), leaving stored secret`,
          );
          diff.unchanged.push({ config: probe.config, server: probe.server });
          continue;
        }

        const fieldChanges = this.getMaskedSecretFieldChanges(probe.config, probe.server, cache);
        if (fieldChanges.length === 0) {
          this.logger.info(
            `Download client "${probe.config.name}": connection test rejected the stored secret, but the configuration has no non-empty secret to replace it`,
          );
          diff.unchanged.push({ config: probe.config, server: probe.server });
          continue;
        }

        this.logger.info(`Download client "${probe.config.name}": connection test rejected the stored secret, updating secret fields`);
        diff.update.push({
          config: probe.config,
          server: probe.server,
          partialUpdate: probe.partialUpdate,
          fieldChanges,
          updatePassword: true,
        });
      }
    }
  }

  private async validateConfigClients(
    configClients: InputConfigDownloadClient[],
    schema: T[],
  ): Promise<{
    validClients: InputConfigDownloadClient[];
    hasErrors: boolean;
  }> {
    // Check for duplicate name + type combinations
    const compositeKeyCounts = new Map<string, number>();
    for (const config of configClients) {
      if (config.name && config.type) {
        const key = `${config.name}::${config.type.toLowerCase()}`;
        const current = compositeKeyCounts.get(key) ?? 0;
        compositeKeyCounts.set(key, current + 1);
      }
    }

    const validClients: InputConfigDownloadClient[] = [];
    let hasErrors = false;

    for (const config of configClients) {
      const validation = this.validateDownloadClient(config, schema);
      const compositeKey = config.name && config.type ? `${config.name}::${config.type.toLowerCase()}` : "";
      const duplicateCount = compositeKey ? (compositeKeyCounts.get(compositeKey) ?? 0) : 0;
      const isDuplicateComposite = !!compositeKey && duplicateCount > 1;

      if (!validation.valid) {
        this.logger.error(`Validation failed for download client '${config.name}': ${validation.errors.join(", ")}`);
        hasErrors = true;
      }

      if (isDuplicateComposite) {
        this.logger.error(
          `Validation failed for download client '${config.name}' (${config.type}): name and type combination must be unique (appears ${duplicateCount} times in configuration)`,
        );
        hasErrors = true;
      }

      if (validation.warnings.length > 0) {
        this.logger.warn(`Validation warnings for download client '${config.name}': ${validation.warnings.join(", ")}`);
      }

      if (validation.valid && !isDuplicateComposite) {
        validClients.push(config);
      }
    }

    if (hasErrors) {
      this.logger.warn(
        "One or more download client configurations are invalid and will be skipped. Valid clients will still be processed.",
      );
    }

    return { validClients, hasErrors };
  }

  /** Dry runs create nothing, so synthetic ids keep `tags` visible in the diff. */
  private tagPlaceholders(tagNames: (string | number)[], cache: ServerCache): Map<string, number> | undefined {
    if (!getEnvs().DRY_RUN) {
      return undefined;
    }
    return buildTagPlaceholders(
      tagNames.filter((tag): tag is string => typeof tag === "string"),
      cache.tags,
    );
  }

  private async createMissingTags(configClients: InputConfigDownloadClient[], serverCache: ServerCache): Promise<void> {
    const allMissingTags = new Set<string>();

    for (const config of configClients) {
      if (config.tags) {
        const { missing } = resolveTagNames(config.tags, serverCache.tags);
        for (const tag of missing) {
          allMissingTags.add(tag);
        }
      }
    }

    await ensureTags(this.getApi(), serverCache, [...allMissingTags]);
  }

  private async createClients(
    configs: InputConfigDownloadClient[],
    serverCache: ServerCache,
  ): Promise<{ created: InputConfigDownloadClient[]; errors: string[] }> {
    const created: InputConfigDownloadClient[] = [];
    const errors: string[] = [];

    for (const config of configs) {
      try {
        this.logger.info(`Creating download client: '${config.name}' (${config.type})...`);

        const payload = await this.resolveConfig(config, serverCache);

        await this.getApi().createDownloadClient(payload);
        created.push(config);
        this.logger.info(`Created download client: '${config.name}' (${config.type})`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const message = `Create download client '${config.name}' failed: ${errorMessage}`;
        this.logger.error(message);
        errors.push(message);
      }
    }

    return { created, errors };
  }

  private async updateClients(
    updates: DownloadClientDiff<T>["update"],
    serverCache: ServerCache,
    updatePassword: SecretUpdateMode,
  ): Promise<{ updated: DownloadClientDiff<T>["update"]; errors: string[] }> {
    const updated: DownloadClientDiff<T>["update"] = [];
    const errors: string[] = [];

    for (const item of updates) {
      const { config, server, partialUpdate } = item;
      try {
        const updateType = partialUpdate ? "partial" : "full";
        this.logger.info(`Updating download client: '${config.name}' (${updateType} update)...`);

        const itemUpdatePassword = item.updatePassword ?? updatePassword === true;
        const payload = await this.resolveConfig(config, serverCache, server, partialUpdate, itemUpdatePassword);
        payload.id = server.id; // Preserve server ID

        await this.getApi().updateDownloadClient(server.id!.toString(), payload);
        updated.push(item);
        this.logger.info(`Updated download client: '${config.name}' (${config.type})`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const message = `Update download client '${config.name}' failed: ${errorMessage}`;
        this.logger.error(message);
        errors.push(message);
      }
    }

    return { updated, errors };
  }

  private async deleteUnmanagedClients(unmanagedClients: T[]): Promise<{ removed: T[]; errors: string[] }> {
    const removed: T[] = [];
    const errors: string[] = [];

    for (const client of unmanagedClients) {
      try {
        this.logger.info(`Deleting unmanaged download client: '${client.name ?? "Unknown"}' (${client.implementation})...`);
        await this.getApi().deleteDownloadClient(client.id!.toString());
        removed.push(client);
        this.logger.info(`Deleted unmanaged download client: '${client.name ?? "Unknown"}'`);
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const message = `Delete download client '${client.name ?? "Unknown"}' failed: ${errorMessage}`;
        this.logger.error(message);
        errors.push(message);

        // Provide additional diagnostic information for common issues
        if (errorMessage.includes("in use")) {
          this.logger.warn(`Download client '${client.name ?? "Unknown"}' may be in use by active downloads`);
        }
      }
    }

    return { removed, errors };
  }

  public async syncDownloadClients(
    config: Pick<MergedConfigInstance, "download_clients">,
    serverCache: ServerCache,
  ): Promise<DownloadClientSyncResult> {
    const configClients = config.download_clients?.data ?? [];
    const updatePassword: SecretUpdateMode =
      config.download_clients?.update_password === true
        ? true
        : config.download_clients?.update_password_on_test_fail === true
          ? "on_test_failure"
          : false;

    if (configClients.length === 0 && !config.download_clients?.delete_unmanaged?.enabled) {
      this.logger.info("No download clients configured and delete_unmanaged not enabled, skipping");
      return { added: 0, updated: 0, removed: 0, failed: 0, errors: [], diffEntries: [] };
    }

    // Get schema and server clients
    this.logger.debug("Fetching download client schema...");
    const schema = await this.getDownloadClientSchema(serverCache);

    this.logger.debug("Fetching existing download clients...");
    const serverClients = await this.getApi().getDownloadClients();

    this.logger.info(`Found ${serverClients.length} download client(s) on server`);

    // Validate configurations
    this.logger.debug("Validating download client configurations...");
    const { validClients, hasErrors } = await this.validateConfigClients(configClients, schema);

    if (hasErrors && getEnvs().CONFIGARR_ENFORCE_CONFIG_VALIDATION) {
      throw new ConfigValidationError("Download client configuration validation failed.");
    }
    // A skipped client is a change that did not happen: it counts as failed so callers can see
    // the server still holds whatever that entry was supposed to manage.
    const skipped = configClients.length - validClients.length;

    // `ensureTags` creates nothing while DRY_RUN is set, and tags that do not exist on the server yet
    // resolve to stable placeholder ids while diffing, so a dry run reports the same counts as a real
    // run without writing anything.
    await this.createMissingTags(validClients, serverCache);

    // Calculate diff
    const diff = await this.calculateDiff(validClients, serverClients, serverCache, updatePassword);
    await this.resolveSecretProbes(diff, serverCache);

    this.logger.info(
      `Download clients diff - Create: ${diff.create.length}, Update: ${diff.update.length}, Unchanged: ${diff.unchanged.length}`,
    );

    const unmanagedToDelete = config.download_clients?.delete_unmanaged?.enabled
      ? this.filterUnmanagedClients(serverClients, configClients, config.download_clients.delete_unmanaged)
      : [];

    if (getEnvs().DRY_RUN) {
      this.logger.info("DryRun: Would update download clients.");
      return {
        added: diff.create.length,
        updated: diff.update.length,
        removed: unmanagedToDelete.length,
        failed: skipped,
        errors: [],
        diffEntries: downloadClientDiffToDiffEntries(diff, unmanagedToDelete),
      };
    }

    const [{ created, errors: createErrors }, { updated: updatedItems, errors: updateErrors }] = await Promise.all([
      this.createClients(diff.create, serverCache),
      this.updateClients(diff.update, serverCache, updatePassword),
    ]);

    const { removed: deletedItems, errors: deleteErrors } = await this.deleteUnmanagedClients(unmanagedToDelete);

    const added = created.length;
    const updated = updatedItems.length;
    const removed = deletedItems.length;
    const errors = [...createErrors, ...updateErrors, ...deleteErrors];
    const failed = skipped + errors.length;

    if (added > 0 || updated > 0 || removed > 0) {
      this.logger.info(`Download client synchronization complete: +${added} ~${updated} -${removed}`);
    } else if (failed === 0) {
      this.logger.info("Download client synchronization complete - no changes needed");
    }
    if (failed > 0) {
      this.logger.warn(`Download client synchronization complete - ${failed} change(s) failed`);
    }

    return {
      added,
      updated,
      removed,
      failed,
      errors,
      diffEntries: downloadClientDiffToDiffEntries(
        { create: created, update: updatedItems, unchanged: diff.unchanged, secretProbe: [], deleted: [] },
        deletedItems,
      ),
    };
  }
}

const CONNECTIVITY_FAILURE =
  /unable to connect|connection refused|timed?\s*out|timeout|econnrefused|enetunreach|ehostunreach|no route|host unreachable|network is unreachable|getaddrinfo/i;
const CREDENTIAL_FAILURE = /auth|credential|password|api[ _-]?key|unauthori[sz]ed|forbidden|invalid token|login|access denied/i;

/**
 * True only when *arr finished the test and rejected the stored credentials.
 * HTTP 5xx, no response, and connection failures return false so a down client is left alone.
 */
export const isCredentialTestFailure = (error: unknown): boolean => {
  const status = httpStatus(error);
  if (status != null && status !== 400) return false;

  const message = error instanceof Error ? error.message : "";
  if (CONNECTIVITY_FAILURE.test(message)) return false;
  return CREDENTIAL_FAILURE.test(message);
};
