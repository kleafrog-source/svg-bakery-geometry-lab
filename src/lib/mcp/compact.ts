// Compact, token-efficient tool catalog for context-limited models
// (Cactus Needle / Needle 2 / Needle 3). Served at GET /api/mcp?compact=1
// and embedded into the AI chat system prompt when provider kind is 'cactus'.
import { PRESETS } from '@/lib/baker/config';

/** One line per tool: terse trigger description + params with types/ranges. */
export function compactToolCatalog(): string {
  return [
    'SVG Bakery MCP tools (15):',
    'get_workspace_state() -> full state: 5 config sections (geometry/rotation+projection/style/animation+optimization/baking), shape catalog 1D-10D (all ids, dimRange, counts), 10 style presets.',
    `configure_workspace(resetToDefaults?: bool, bakePresetId?: one of ${PRESETS.map((p) => p.id).join('|')}, patch?: partial nested BakeConfig) -> PREFERRED for any user request changing settings: applies optional defaults reset, optional bake preset, optional style.presetId, then requested fields. One atomic call covers geometry, rotation/projection, previewCanvas, icon/baking, timing, optimization, all style fields including 10 per-dimension slots (edit selected entries with style.perDim.slotUpdates [{index,color?,width?,opacity?}]), access title/desc/staticFallback, and filename. Use section names geometry, icon, timing, optimization, style, access, filename; field names and limits match get_workspace_state/UI. Omitted values stay unchanged. Shape changes default missing shape params and sanitize invalid rotations. Validates all fields before applying; errors leave state unchanged and name invalid paths. Returns changed values + revision.`,
    'estimate_animation_metrics(configOverrides?: object) -> deep-patches current config; returns svg size bytes/KB/MB, DOM node breakdown, edges after LOD, visible verts, render load low|medium|high|critical, 6MB limit check.',
    'configure_shape(shape: str, dimension: int 1-10, params?: int[] (ngon [N] 3-12, duoprism [p,q] 3-12), rotations?: [[a,b]] axes 0-9) -> sets figure; planes auto-fixed for dim; returns counts + title. For Magnetic Orbital use configure_workspace geometry.orbital with preset/family/sensorTilt/l/m/mode/topology/shellCount/resolution/radius/threshold.',
    'configure_rotation_projection(rotations?: [[a,b]] a<b<dim, isometric?: bool, distance?: 1.05-20, previewZoom?: 0.2-5, cameraRotationDeg?: -360..360 deg) -> sets rotation/projection/camera.',
    'configure_style(presetId?: one of 10, polarityTheme?: none|salcuni-bipolar-led|magnetic-ct-tomography|lab-blueprint, backgroundMode?: solid|transparent, backgroundColor?: hex, backgroundOpacity?: 0-1, cornerRadiusPercent?: 0-50, edgeColor?: hex, edgeOpacity?: 0.05-1, edgeWidth?: 0.1-24px, verticesShow?: bool, verticesColor?: hex, verticesOpacity?: 0.05-1, verticesWidth?: 0.5-36px, perDimEnabled?: bool, capsuleShow?: bool, capsuleVertexIndex?: int, capsuleRadius?: 0.5-64, capsuleColor?: hex) -> preset first, granular wins.',
    'configure_animation_optimization(durationSeconds?: 1-180s, keyframes?: 4-48, easing?: linear|smooth, speedMultiplier?: 0.05-8 preview-only, precision?: 0-5, edgePercent?: 5-100% LOD, cullDedup?: bool, autoHideVertices?: bool, autoHideThreshold?: 20-4000, minify?: bool) -> sets timing+optimization.',
    'bake_svg() -> runs python bake of current workspace; returns svg bytes, time ms, report (frames/verts/edges/topology_ok/loop_ok/warnings); >6MB -> error.',
    'gallery_list() -> items + storage mode fs|sandbox.',
    'gallery_load(id: str) -> loads item config into workspace.',
    'gallery_save(name?: str <=120, note: {summary: str, userRequest: str, implementation: str, missingCapability?: str, improvementSuggestion?: str}) -> saves current config and required creation note; optional fields may be omitted.',
    'gallery_update(id: str, expectedNotesRevision: int, note: {summary: str, userRequest?: str, implementation?: str, missingCapability?: str, improvementSuggestion?: str}) -> updates config and appends a change note; preserve prior notes.',
    'gallery_notes_read(ids: str[1..20]) -> read-only note history for selected gallery items; does not load or mutate workspace.',
    'gallery_rename(id: str, name: str 1-120) -> renames item.',
    'gallery_delete(id: str) -> deletes item.',
  ].join('\n');
}
