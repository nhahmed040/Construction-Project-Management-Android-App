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
    dz_locked: 'This document is approved and locked. Revise it to make changes.',
    dz_rev: 'Rev', dz_status: 'Status', dz_s_draft: 'Draft', dz_s_checked: 'Checked', dz_s_approved: 'Approved',
    dz_doc_title: 'Title', dz_doc_no: 'Document number', dz_purpose: 'Issue purpose', dz_remarks: 'Remarks',
    dz_prepared: 'Prepared by', dz_checked: 'Checked by', dz_approved: 'Approved by', dz_name: 'Name', dz_position: 'Position',
    dz_edit_details: 'Edit details', dz_mark_checked: 'Mark checked', dz_approve: 'Approve', dz_revise: 'Revise (new revision)', dz_back_draft: 'Back to draft',
    dz_approve_note: 'Approving locks this document. To change it later, make a new revision.', dz_check_note: 'Record who checked this document.',
    dz_revise_ask: 'Start revision {r}? The document becomes a draft again and its checked and approved names are cleared.',
    dz_err_empty: 'Nothing to approve yet: this document is empty.', dz_err_rates: 'Every BoQ item needs a quantity and a rate before approval.',
    dz_export_title: 'Excel export', dz_export_note: 'One workbook: a cover sheet with the document details and approvals, then Summary, BOQ, Take Off Sheet and Bar Schedule.',
    dz_export: 'Export design documents (Excel)', dz_use_contract: 'Use as contract BoQ', dz_use_replace: 'Replace the contract BoQ', dz_use_add: 'Add to the contract BoQ',
    dz_use_replace_ask: 'Replace the {n} rows of the contract BoQ with the approved design BoQ?', dz_no_replace: 'The contract BoQ cannot be replaced once a certificate exists. Choose Add instead.',
    dz_used: '{n} rows copied to the contract BoQ.',
    dz_n_items_lbl: 'Items', dz_total: 'Total', dz_unpriced: '{n} items still need a quantity and a rate before the BoQ can be approved.',
    dz_rate_needed: 'rate needed', dz_rate_optional: 'The rate may stay empty while you prepare; it is needed before approval.',
    dz_copy_boq: 'Copy from project BoQ', dz_copy_replace: 'Replace the design BoQ', dz_copy_add: 'Add to the design BoQ',
    dz_copy_replace_ask: 'Replace the {n} rows of the design BoQ?', dz_copied: '{n} rows copied from the project BoQ.'
  };
  var d = window.CB_I18N || (window.CB_I18N = {});
  d.en = d.en || {};
  Object.keys(en).forEach(function (k) { d.en[k] = en[k]; });
})();
