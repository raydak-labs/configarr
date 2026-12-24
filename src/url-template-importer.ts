import ky from "ky";
import yaml from "yaml";
import { logger } from "./logger";
import { normalizeTemplateCustomFormats } from "./templateCustomFormats";
import type { MappedTemplates } from "./types/common.types";
import { type TrashQP, TrashQPSchema, type TrashQualityDefinition, TrashQualityDefinitionSchema } from "./types/trashguide.types";
import { isRecord } from "./validation";

export const isUrl = (str: string): boolean => {
  try {
    const url = new URL(str);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

/** Lists and mappings that `includeRecyclarrTemplate` merges. */
export const TEMPLATE_SECTIONS = [
  "custom_format_groups",
  "custom_formats",
  "customFormatDefinitions",
  "delay_profiles",
  "download_clients",
  "indexer_config",
  "indexer_settings",
  "media_management",
  "media_naming",
  "media_naming_api",
  "metadata",
  "metadata_profiles",
  "notifications",
  "quality_definition",
  "quality_profiles",
  "release_profiles",
  "root_folders",
  "tags",
] as const satisfies (keyof MappedTemplates)[];

/** Everything `includeRecyclarrTemplate` uses. Content with none of these keys is not a template. */
export const TEMPLATE_SETTINGS: ReadonlySet<string> = new Set([
  ...TEMPLATE_SECTIONS,
  "delete_unmanaged_metadata_profiles",
  "delete_unmanaged_tags",
  "media_type",
] satisfies (keyof MappedTemplates)[]);

const loadTrashTemplateFromUrl = async (url: string): Promise<TrashQP | TrashQualityDefinition | null> => {
  try {
    logger.debug(`Loading TRASH template from URL: ${url}`);
    const response = await ky.get(url, { timeout: 30000 });
    const content = await response.text();
    const parsed: unknown = JSON.parse(content);

    if (parsed == null) {
      logger.warn(`TRASH template content from URL '${url}' is empty. Ignoring.`);
      return null;
    }

    const qualityDefinition = TrashQualityDefinitionSchema.safeParse(parsed);
    const hasQualityProfileItems = typeof parsed === "object" && parsed !== null && "items" in parsed && Array.isArray(parsed.items);
    if (qualityDefinition.success && !hasQualityProfileItems) {
      logger.debug(`Successfully loaded TRASH quality definition from URL: ${url}`);
      return qualityDefinition.data;
    }

    const qualityProfile = TrashQPSchema.safeParse(parsed);
    if (!qualityProfile.success) {
      logger.warn(
        `TRASH template from URL '${url}' is invalid: ${qualityProfile.error.issues[0]?.message ?? "invalid profile"}. Ignoring.`,
      );
      return null;
    }

    logger.debug(`Successfully loaded TRASH template from URL: ${url}`);
    return qualityProfile.data;
  } catch (error) {
    logger.error(`Failed to load TRASH template from URL '${url}': ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
};

const loadRecyclarrTemplateFromUrl = async (url: string): Promise<MappedTemplates | null> => {
  try {
    logger.debug(`Loading template from URL: ${url}`);
    const response = await ky.get(url, { timeout: 30000 });
    const content = await response.text();
    const parsed: unknown = yaml.parse(content);

    if (parsed == null) {
      logger.warn(`Template content from URL '${url}' is empty. Ignoring.`);
      return null;
    }

    // An error page answered with HTTP 200 can parse as a YAML string.
    if (!isRecord(parsed)) {
      logger.warn(`Template content from URL '${url}' is not a YAML mapping. Ignoring.`);
      return null;
    }
    // For example a JSON error body.
    if (!Object.keys(parsed).some((key) => TEMPLATE_SETTINGS.has(key))) {
      logger.warn(
        `Template content from URL '${url}' has no known template settings. TRaSH-Guides templates need 'source: TRASH'. Ignoring.`,
      );
      return null;
    }
    const template: MappedTemplates = parsed;

    if (template.custom_formats) {
      template.custom_formats = normalizeTemplateCustomFormats(template.custom_formats, "Template from URL", url);
    }

    logger.debug(`Successfully loaded template from URL: ${url}`);
    return template;
  } catch (error) {
    logger.error(`Failed to load template from URL '${url}': ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
};

export const loadTemplateFromUrl = async (
  url: string,
  source?: "TRASH" | "RECYCLARR",
): Promise<MappedTemplates | TrashQP | TrashQualityDefinition | null> => {
  if (source === "TRASH") {
    return loadTrashTemplateFromUrl(url);
  }
  return loadRecyclarrTemplateFromUrl(url);
};
