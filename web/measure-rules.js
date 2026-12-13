/* How the Ethiopian method of measurement (BaTCoDA technical specification and method of measurement) counts a BoQ item.
   ruleFor(description, unit) -> { rule, ref, mode } or null. Hints only: nothing is calculated or changed from them.
   mode = the measuring mode the standard uses (Length, Area, Volume, Weight, Number). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CBMeasure = factory();
})(this, function () {
  'use strict';
  var RULES = [
    [/(?<!(into|in|filled into|cast into) )(form\s?work|shuttering)(?! and vibrated)/i, 'Area', 'Net area in contact with the finished concrete. No extra for laps, angles or intersections; no deduction for voids up to 0.25 m².', 'BaTCoDA 03253-03254'],
    [/reinforc\w*\s*(bar|steel)|rebar|deformed bar|\bbars?\b.*\bdia/i, 'Weight', 'Net weight of bars in position (official unit weights). No allowance for ties and spacers; laps only where shown or at the maximum bar length.', 'BaTCoDA 0334'],
    [/^(?!.*(wood|timber|eucalyptus|zigba|pine|tid\b|sawn)).*(purlin|truss|structural steel|steel (section|frame|column|beam)|\b(RHS|SHS|IPE|HEA)\b)/i, 'Weight', 'Net weight by profile. No allowance for rolling margin, welds or joints; no deduction for holes and notches.', 'BaTCoDA 0951-0952'],
    [/(?<!for )(plaster|render|pointing)/i, 'Area', 'By area, measured flat (no extra for edges or returns); internal and external separate. The two backing coats are one item, the final coat is measured separately.', 'BaTCoDA 1115'],
    [/\b(concrete|conc\.)\b|\bC-?\d{2}\b/i, 'Volume', 'By volume. No deduction for voids up to 0.25 m². Ribbed slabs by area stating thickness; grouting holes enumerated.', 'BaTCoDA 03153-03154'],
    [/\bfill(ing)?\b|backfill/i, 'Volume', 'Net volume of the void filled, including stockpiling and haulage.', 'BaTCoDA 02314'],
    [/hard\s?core/i, 'Area', 'By area when 300 mm thick or less; by volume when thicker.', 'BaTCoDA 023163'],
    [/excavat|trench|pit\b/i, 'Volume', 'Net volume, in 1.5 m depth stages. Pits and trenches: add 250 mm each side for working space (none for buried masonry needing no bedding). Bulk excavation: drawing limits, else up to 500 mm each side.', 'BaTCoDA 023132-023134'],
    [/top\s?soil|site clearance|clearing/i, 'Area', 'Site clearance and topsoil are measured by area (clearance includes trees up to 80 mm diameter).', 'BaTCoDA 023121, 023131'],
    [/\b(H\.?C\.?B|hollow (concrete )?block|block ?work|brick ?work|brick wall|block wall)\b/i, 'Area', 'By area stating thickness. No deduction for openings up to 0.25 m²; reinforcement and infill are measured under concrete rules.', 'BaTCoDA 0464-0465'],
    [/stone (masonry|wall)|masonry/i, 'Volume', 'Stone walls by volume; stone paving by area stating thickness. No deduction for openings up to 0.25 m².', 'BaTCoDA 0464-0465'],
    [/skirting|\bcopings?\b|\bcills?\b/i, 'Length', 'By length stating material, size and thickness.', 'BaTCoDA 11251'],
    [/tile|screed|floor finish|terrazzo|marble|granite/i, 'Area', 'By area, measured flat with no extra for laps or seams; internal and external separate. Skirting, cills and copings are by length.', 'BaTCoDA 11251'],
    [/gutter|down\s?pipe|ridge|flashing|apron/i, 'Length', 'By length (along the centre line for gutters and downpipes), stating girth.', 'BaTCoDA 0652'],
    [/^(?!.*(vent|heater|socket|switch|terminal)).*(roof|corrugated|cladding|g\.?i\.? sheet|iron sheet)/i, 'Area', 'By area measured flat over the projected area. No extra for slope, laps or beams.', 'BaTCoDA 0651-0652'],
    [/\b(door|window)s?\b/i, 'Number', 'Enumerated, including frames, jambs and cover lists; hardware separate if not in the schedule.', 'BaTCoDA 0763, 1052']
  ];
  function ruleFor(desc) {
    var d = String(desc || '');
    for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(d)) return { mode: RULES[i][1], rule: RULES[i][2], ref: RULES[i][3] };
    return null;
  }
  return { ruleFor: ruleFor };
});
