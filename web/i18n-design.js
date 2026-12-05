/* Design documents: texts (English; other languages fall back to English until translated) */
(function () {
  'use strict';
  var en = {
    design: 'Documents', sec_design: 'Documents',
    new_project_docs: 'New project with documents', dz_start: 'Start design documents', dz_start_ask: 'Prepare this project\'s own BoQ, takeoff and bar schedule as design documents. The contract BoQ, takeoff and bars stay as they are.',
    dz_start_copy: 'Start with a copy of the current BoQ', dz_start_empty: 'Start empty',
    dz_title: 'Design documents', dz_intro: 'Prepare the technical documents step by step, in any order. They are kept apart from the contract BoQ, takeoff and bars.',
    dz_steps: 'All steps', dz_step_info: 'Project information', dz_step_boq: 'BoQ', dz_step_takeoff: 'Takeoff', dz_step_bars: 'Bar schedule', dz_step_approvals: 'Approvals',
    dz_st_empty: 'Not started', dz_st_progress: 'In progress', dz_st_complete: 'Complete', dz_soon: 'This step comes in the next update.',
    dz_not_filled: 'Not filled in', dz_n_items: '{n} items', dz_n_lines: '{n} lines', dz_doc_status: '{n} of 3 approved',
    dz_info_note: 'Name, client and location are changed in the project details.',
    dz_project_no: 'Project number', dz_consultant: 'Consultant', dz_contractor: 'Contractor', dz_description: 'Description',
    dz_n_lines_lbl: 'Lines', dz_need_boq: 'Add the BoQ items first: every measurement belongs to a BoQ item.', dz_open_take: 'Open takeoff', dz_open_bars: 'Open bar schedule', dz_measured: 'Measured so far', dz_take_qty: '{n} {u} measured · BoQ {b}', dz_bars_kg: '{n} {u} of bars',
    dz_n_items_lbl: 'Items', dz_total: 'Total', dz_unpriced: '{n} items still need a quantity and a rate before the BoQ can be approved.',
    dz_rate_needed: 'rate needed', dz_rate_optional: 'The rate may stay empty while you prepare; it is needed before approval.',
    dz_copy_boq: 'Copy from project BoQ', dz_copy_replace: 'Replace the design BoQ', dz_copy_add: 'Add to the design BoQ',
    dz_copy_replace_ask: 'Replace the {n} rows of the design BoQ?', dz_copied: '{n} rows copied from the project BoQ.'
  };
  var d = window.CB_I18N || (window.CB_I18N = {});
  d.en = d.en || {};
  Object.keys(en).forEach(function (k) { d.en[k] = en[k]; });
})();
