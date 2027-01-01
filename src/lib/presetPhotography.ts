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
// v4 files are retained verbatim so older drafts still resolve.
const legacyCutouts=["blue-person","blue-notebook","blue-coffee","blue-phone","blue-cloud"] as const;
export const newCutouts=[
  "blue-hydrangea","blue-laptop","sage-computer","sage-person","sage-flowers",
  "brand-bulb","brand-headphones","brand-statue","brand-laptop",
  "night-hand-coffee","night-headphones","night-camera","night-clock","night-passport","night-croissant","night-reader","night-books",
  "orange-pink","orange-heels","orange-shoes","orange-sunglasses","orange-suit",
  "holiday-pine","holiday-tree","holiday-gifts","holiday-products"
] as const;
export const cutoutNames=[...legacyCutouts,...newCutouts] as const;
export type CutoutName=typeof cutoutNames[number];
export const presetCutoutId=(name:CutoutName)=>"preset-cutout-"+(legacyCutouts.some(k=>k===name)?"v4-":"v5-")+name;
export const standaloneNames=[
  "blue-sky","coast","blue-portrait","cafe-desk","sage-leaves","sage-bookshelf","sage-landscape",
  "holiday-interior","holiday-portrait","holiday-skincare","brand-office",
  "sage-hydrangea","holiday-cleanser","holiday-serum",
] as const;
export type StandaloneName=typeof standaloneNames[number];
export const presetStandaloneId=(name:StandaloneName)=>"preset-standalone-v5-"+name;
export const opinionPhotoId=(name:"market"|"records"|"station")=>"preset-opinion-v1-"+name;
export function presetPhotoPath(assetId: string): string | undefined {
  const opinion=/^preset-opinion-v1-(market|records|station)$/.exec(assetId);
  if(opinion)return "presets/opinion-v1/"+opinion[1]+".jpg";
  const cutout=cutoutNames.find(name=>assetId===presetCutoutId(name));
  if(cutout)return "presets/"+(legacyCutouts.some(k=>k===cutout)?"v4/":"v5/")+cutout+".png";
  const standalone=standaloneNames.find(name=>assetId===presetStandaloneId(name));
  if(standalone)return "presets/v5/"+standalone+".jpg";
  const scene=/^preset-scene-v3-night-([1-6])$/.exec(assetId);
  if(scene)return "presets/v3/night-scene-"+scene[1]+".jpg";
  const match = /^preset-photo-v2-(blue-journal|sage-story|bold-brand|night-scrapbook|orange-editorial|holiday-luxe)-([1-6])$/.exec(assetId);
  return match ? "presets/v2/" + match[1] + "-" + match[2] + ".jpg" : undefined;
}
