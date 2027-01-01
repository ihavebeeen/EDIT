/**
 * Versioned, bundled photo compositions for the native carousel presets.
 * These are shipped with the application, not registered in the user's asset
 * catalog. Keeping stable IDs means existing drafts still reopen unchanged.
 */
export const photoPresetIds = [
  "blue-journal", "sage-story", "bold-brand", "night-scrapbook",
  "orange-editorial", "holiday-luxe",
] as const;
export type PhotoPresetId = typeof photoPresetIds[number];
export const PRESET_PAGE_COUNT = 6;
export const presetPhotoId = (id: PhotoPresetId, index: number) =>
  "preset-photo-v2-" + id + "-" + (index + 1);
export function presetPhotoPath(assetId: string): string | undefined {
  const match = /^preset-photo-v2-(blue-journal|sage-story|bold-brand|night-scrapbook|orange-editorial|holiday-luxe)-([1-6])$/.exec(assetId);
  return match ? "presets/v2/" + match[1] + "-" + match[2] + ".jpg" : undefined;
}
