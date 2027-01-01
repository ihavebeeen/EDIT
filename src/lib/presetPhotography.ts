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
export const presetSceneId=(index:number)=>"preset-scene-v3-night-"+(index+1);
export const cutoutNames=["blue-person","blue-notebook","blue-coffee","blue-phone","blue-cloud"] as const;
export type CutoutName=typeof cutoutNames[number];
export const presetCutoutId=(name:CutoutName)=>"preset-cutout-v4-"+name;
export function presetPhotoPath(assetId: string): string | undefined {
  const cutout=cutoutNames.find(name=>assetId===presetCutoutId(name));
  if(cutout)return "presets/v4/"+cutout+".png";
  const scene=/^preset-scene-v3-night-([1-6])$/.exec(assetId);
  if(scene)return "presets/v3/night-scene-"+scene[1]+".jpg";
  const match = /^preset-photo-v2-(blue-journal|sage-story|bold-brand|night-scrapbook|orange-editorial|holiday-luxe)-([1-6])$/.exec(assetId);
  return match ? "presets/v2/" + match[1] + "-" + match[2] + ".jpg" : undefined;
}
