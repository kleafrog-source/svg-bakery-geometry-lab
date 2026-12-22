import type { McpToolDef } from '@/lib/mcp/tools';

const descriptions: Record<string, string> = {
  get_workspace_state: 'Read the complete current workspace state, figure catalog, and style presets. Read only; do not change anything.',
  configure_workspace: 'Preferred tool for any request changing one or more settings. Optionally start with resetToDefaults:true, then select a bakePresetId from get_workspace_state, then a style.presetId, then apply one atomic nested patch to any BakeConfig section: geometry, including Magnetic Orbital presets, harmonic or Hall-dipole family, dimension 3 to 10, sensor tilt, topology and threshold shells; icon, timing, optimization, style including polarity themes, access metadata, and filename. Include only requested fields; preserve everything else. The schema gives field names and limits. It validates the complete result before applying; errors leave the workspace unchanged. Baking and gallery saving are separate actions; use them only when explicitly requested.',
  estimate_animation_metrics: 'Estimate SVG size, render load, and configured limits without changing the workspace.',
  configure_shape: 'Set the figure shape, dimension, optional valid parameters, and optional rotation planes.',
  configure_rotation_projection: 'Set rotation planes, isometric projection, camera distance, preview zoom, and camera rotation.',
  configure_style: 'Set line, vertex, background, per-dimension style values, and an optional Magnetic Orbital polarity theme, or select a style preset. Vertex styling is independent from per-dimension edge colors.',
  configure_animation_optimization: 'Set animation timing, keyframes, easing, speed, precision, edge level of detail, and optimization flags.',
  bake_svg: 'Bake the current workspace to SVG and return validation and bake metrics.',
  gallery_list: 'List gallery items. Read only.',
  gallery_load: 'Load the specified gallery item into the workspace.',
  gallery_save: 'Save the current workspace as a new gallery item and add the required structured note. Include a summary, user intent, and capability mapping. Missing capability and improvement suggestion are optional.',
  gallery_update: 'Update the specified gallery item and append a concise change note. Preserve previous notes and pass the current notes revision.',
  gallery_notes_read: 'Read notes for one or more gallery items by id. Read only; does not load or mutate workspace state.',
  gallery_rename: 'Rename the specified gallery item.',
  gallery_delete: 'Delete the specified gallery item.',
};

const hasCyrillic = (value: string) => /[\u0400-\u04FF]/.test(value);
function sanitize(value: unknown, key = ''): unknown {
  if (typeof value === 'string') {
    if (!hasCyrillic(value)) return value;
    if (key === 'description') return 'Use this parameter according to its type, allowed values, and numeric limits.';
    return value.replace(/[\u0400-\u04FF]+/g, '');
  }
  if (Array.isArray(value)) return value.map((item) => sanitize(item, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, sanitize(v, k)]));
  return value;
}
export function cactusEnglishToolDefs(defs: McpToolDef[]): McpToolDef[] {
  return defs.map((def) => ({ name: def.name, description: descriptions[def.name] ?? 'Use this tool with the required parameters.', inputSchema: sanitize(def.inputSchema) as Record<string, unknown> }));
}
export const CACTUS_PROMPTS: Record<string, string> = {
  get_workspace_state: 'Call get_workspace_state with no arguments.',
  configure_workspace: 'Translate the request into one minimal nested patch. Include resetToDefaults:true only if the user requests a reset. Include bakePresetId or style.presetId only if requested. Otherwise change only requested fields and preserve every other value. Use schema field names and limits. Call configure_workspace for the settings change. Baking and gallery saving are separate actions that require explicit requests.',
  estimate_animation_metrics: 'Call estimate_animation_metrics with no arguments. This tool is read-only.',
  configure_shape: 'Choose a visually distinctive figure with dimension 3 to 6 that differs from the current figure if possible. Use valid default parameters for parameterized shapes. Call only configure_shape.',
  configure_rotation_projection: 'Call configure_rotation_projection. Choose valid rotation planes, projection mode, distance, preview zoom, and camera rotation. Use rotations [[0,2],[1,3]], isometric true, distance 3, previewZoom 1, and cameraRotationDeg 30 as valid starting values; adjust them if a better valid composition suits the current figure.',
  configure_style: 'Call configure_style. Choose a visually distinct supported style preset. Use valid preset IDs from the tool schema.',
  configure_animation_optimization: 'Choose cycle duration, keyframe count, easing, precision, and edge level of detail for expressive motion with a reasonable file size. Call only configure_animation_optimization.',
  bake_svg: 'Bake the configured scene as SVG and validate topology and the animation cycle.',
  gallery_save: 'Save the current scene as a new gallery item with a concise summary, user intent, and capability mapping. Add optional missing-capability or improvement fields only when useful. Do not overwrite existing items.',
  gallery_list: 'List gallery items without changing anything.',
  gallery_load: 'Load the requested gallery item into the workspace.',
  gallery_update: 'Read the item notes, then update the requested gallery item and append a concise change note using the current notes revision.',
  gallery_notes_read: 'Read requested gallery note history without loading or changing workspace settings.',
  gallery_rename: 'Rename the requested gallery item.',
  gallery_delete: 'Delete the requested gallery item.',
};
export function containsCyrillic(value: string): boolean { return hasCyrillic(value); }
