import type { MergedConfigInstance } from "../types/config.types";

/**
 * Turns every opt-in cleanup off. Feature code and its preflight checks read the cleanup settings from the
 * config, so both see that nothing gets removed. Features that delete without an opt-in take `skipDeletions`.
 */
export const withoutDeletions = (config: MergedConfigInstance): MergedConfigInstance => ({
  ...config,
  delete_unmanaged_custom_formats: undefined,
  delete_unmanaged_quality_profiles: undefined,
  delete_unmanaged_metadata_profiles: undefined,
  delete_unmanaged_tags: undefined,
  ...(config.download_clients && {
    download_clients: { ...config.download_clients, delete_unmanaged: undefined, delete_unmanaged_remote_paths: undefined },
  }),
  ...(config.import_lists && { import_lists: { ...config.import_lists, delete_unmanaged: undefined } }),
  ...(config.notifications && { notifications: { ...config.notifications, delete_unmanaged: undefined } }),
});
