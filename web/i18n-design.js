/* Design documents: texts (English, Afaan Oromo, Amharic) */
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
    dz_print: 'Print / PDF', dz_doc: 'Document', dz_signature: 'Signature', dz_amount: 'Amount', dz_measured_col: 'Measured', dz_boq_col: 'BoQ qty',
    dz_imp_yes: 'Import', dz_imp_no: 'Leave out', dz_imp_qty: 'Import quantities', dz_imp_rate: 'Import rates', dz_imp_one: 'Keep at least one of quantities and rates: an item with neither is only a note row.',
    dz_step_rates: 'Rate analysis', dz_lib_counts: '{m} materials · {l} trades · {e} equipment', dz_lib_title: 'Price library', dz_lib_note: 'Prices are kept once on this device and used by every project. Import your price list from Excel, or type the prices.',
    dz_lib_profit: 'Profit and overhead', dz_lib_profit_edit: 'Change profit %', dz_lib_missing: '{n} prices are still missing (shown with ⚠). They are never filled in for you.', dz_lib_import: 'Import price list (Excel)',
    dz_lib_materials: 'Materials', dz_lib_labour: 'Labour', dz_lib_equipment: 'Equipment', dz_lib_mixes: 'Mixes', dz_lib_empty: 'Nothing here yet.', dz_price_missing: 'price missing', dz_substitute: 'substitute',
    dz_per_day: 'ETB / day', dz_mix_line: 'Cement {c} kg · sand {s} · aggregate {a} · water {w} (per m³)', dz_lib_delete: 'Delete this line from the price library?',
    dz_f_code: 'Code', dz_f_price_unit: 'Price unit', dz_f_list_price: 'List price', dz_f_analysis_unit: 'Analysis unit', dz_f_conversion: 'Conversion (price unit to analysis unit)', dz_f_trade: 'Trade', dz_f_wage: 'Daily wage',
    dz_f_equipment: 'Equipment', dz_f_rental: 'Daily rental', dz_f_mix: 'Mix', dz_f_cement: 'Cement (kg per m³)', dz_f_sand: 'Sand (m³ per m³)', dz_f_agg: 'Aggregate (m³ per m³)', dz_f_water: 'Water (m³ per m³)',
    dz_lib_none: 'No materials, labour, equipment prices were found in this file.', dz_lib_imported: '{n} lines imported into the price library.', dz_lib_update: 'Update and add (keep the rest)', dz_lib_replace: 'Replace the whole library', dz_lib_replace_ask: 'Replace the whole price library with this file?',
    dz_sec_design: 'Design documents', dz_sec_contract: 'Contract projects', dz_plan_start: 'Planned start', dz_plan_end: 'Planned end',
    dz_start_contract: 'Start contract', dz_start_contract_ask: 'Enter the contract terms. The approved design BoQ becomes the contract BoQ and the contract tabs open. The documents stay as a record.',
    dz_start_contract_ready: 'The BoQ is approved. When the work is awarded, start the contract.', dz_start_contract_wait: 'Available once the BoQ document is approved.',
    dz_contract_started: 'Contract started.', dz_no_access: 'This project is still in design documents. Your role has no access to them.',
    dz_n_items_lbl: 'Items', dz_total: 'Total', dz_unpriced: '{n} items still need a quantity and a rate before the BoQ can be approved.',
    dz_rate_needed: 'rate needed', dz_rate_optional: 'The rate may stay empty while you prepare; it is needed before approval.',
    dz_copy_boq: 'Copy from project BoQ', dz_copy_replace: 'Replace the design BoQ', dz_copy_add: 'Add to the design BoQ',
    dz_copy_replace_ask: 'Replace the {n} rows of the design BoQ?', dz_copied: '{n} rows copied from the project BoQ.'
  };
  var om = {
 "design": "Sanadoota",
 "sec_design": "Sanadoota",
 "new_project_docs": "Pirojektii sanadoota waliin",
 "dz_start": "Sanadoota dizaayinii jalqabi",
 "dz_start_ask": "BoQ, safartuu fi sarara sibiilaa pirojektii kanaa akka sanadoota dizaayiniitti qopheessi. BoQ, safartuu fi sibiilli koontiraataa akkuma jirutti hafu.",
 "dz_start_copy": "Waraqaa BoQ ammaa irraa jalqabi",
 "dz_start_empty": "Duwwaa jalqabi",
 "dz_title": "Sanadoota dizaayinii",
 "dz_intro": "Sanadoota teeknikaa tarkaanfii tarkaanfiidhaan, tartiiba kamiinuu qopheessi. BoQ, safartuu fi sibiila koontiraataa irraa addatti kuufamu.",
 "dz_steps": "Tarkaanfiiwwan hundaa",
 "dz_step_info": "Odeeffannoo pirojektii",
 "dz_step_boq": "BoQ",
 "dz_step_takeoff": "Safartuu",
 "dz_step_bars": "Tarree sibiilaa",
 "dz_step_approvals": "Mirkaneessa",
 "dz_st_empty": "Hin jalqabamne",
 "dz_st_progress": "Adeemsa irra",
 "dz_st_complete": "Xumurameera",
 "dz_soon": "Tarkaanfiin kun fooyya'iinsa itti aanu keessatti dhufa.",
 "dz_not_filled": "Hin guutamne",
 "dz_n_items": "Wantoota {n}",
 "dz_n_lines": "Sararoota {n}",
 "dz_doc_status": "Sadii keessaa {n} mirkanaa'e",
 "dz_info_note": "Maqaan, maamilli fi iddoon pirojektii bal'ina pirojektii keessatti jijjiiramu.",
 "dz_project_no": "Lakkoofsa pirojektii",
 "dz_consultant": "Gorsaa",
 "dz_contractor": "Koontiraaktara",
 "dz_description": "Ibsa",
 "dz_n_lines_lbl": "Sararoota",
 "dz_need_boq": "Dura wantoota BoQ dabali: safartuun hundi wanta BoQ tokkoo ti.",
 "dz_open_take": "Safartuu bani",
 "dz_open_bars": "Tarree sibiilaa bani",
 "dz_measured": "Hanga ammaatti safarame",
 "dz_take_qty": "{n} {u} safarame · BoQ {b}",
 "dz_bars_kg": "Sibiila {n} {u}",
 "dz_locked": "Sanadni kun mirkanaa'ee cufameera. Jijjiiruuf yeroo haaraa (revision) hojjedhu.",
 "dz_rev": "Rev",
 "dz_status": "Haala",
 "dz_s_draft": "Qophaa'aa",
 "dz_s_checked": "Ilaalameera",
 "dz_s_approved": "Mirkanaa'eera",
 "dz_doc_title": "Mata duree",
 "dz_doc_no": "Lakkoofsa sanadaa",
 "dz_purpose": "Kaayyoo ba'iinsaa",
 "dz_remarks": "Yaada",
 "dz_prepared": "Kan qopheesse",
 "dz_checked": "Kan ilaale",
 "dz_approved": "Kan mirkaneesse",
 "dz_name": "Maqaa",
 "dz_position": "Aangoo",
 "dz_edit_details": "Bal'ina gulaali",
 "dz_mark_checked": "Ilaalameera jedhi",
 "dz_approve": "Mirkaneessi",
 "dz_revise": "Haaromsi (revision haaraa)",
 "dz_back_draft": "Gara qophaa'aatti deebi'i",
 "dz_approve_note": "Mirkaneessuun sanada kana cufa. Booda jijjiiruuf revision haaraa hojjedhu.",
 "dz_check_note": "Eenyuun sanada kana ilaale galmeessi.",
 "dz_revise_ask": "Revision {r} jalqabaa? Sanadni deebi'ee qophaa'aa ta'a; maqaan ilaalaa fi mirkaneessaa ni haqama.",
 "dz_err_empty": "Mirkaneessuuf wanti hin jiru: sanadni kun duwwaadha.",
 "dz_err_rates": "Wanti BoQ hundi mirkaneessuun dura hanga fi gatii (rate) qabaachuu qaba.",
 "dz_export_title": "Excel baasi",
 "dz_export_note": "Faayilii tokko: fuula duraa bal'ina sanadaa fi mirkaneessaa waliin, itti aansee Cuunfaa, BOQ, Take Off Sheet fi Tarree Sibiilaa.",
 "dz_export": "Sanadoota dizaayinii baasi (Excel)",
 "dz_use_contract": "BoQ koontiraataa godhii fayyadami",
 "dz_use_replace": "BoQ koontiraataa bakkaan buusi",
 "dz_use_add": "BoQ koontiraataatti dabali",
 "dz_use_replace_ask": "Sararoota {n} BoQ koontiraataa BoQ dizaayinii mirkanaa'een bakkaan buusuu?",
 "dz_no_replace": "Ragaan kaffaltii erga jiraateen booda BoQ koontiraataa bakkaan buusuun hin danda'amu. Dabaluu filadhu.",
 "dz_used": "Sararoonni {n} BoQ koontiraataatti garagalaniiru.",
 "dz_print": "Maxxansi / PDF",
 "dz_doc": "Sanada",
 "dz_signature": "Mallattoo",
 "dz_amount": "Hanga maallaqaa",
 "dz_measured_col": "Kan safarame",
 "dz_boq_col": "Hanga BoQ",
 'dz_imp_yes':'Galchi','dz_imp_no':'Dhiisi','dz_imp_qty':'Hanga galchi','dz_imp_rate':'Gatii (rate) galchi','dz_imp_one':'Hanga yookaan gatii tokko yoo xiqqaate eegi: wanti lamaan hin qabne sarara yaadannoo qofa.','dz_step_rates':'Xiinxala gatii','dz_lib_counts':'Meeshaalee {m} · ogeessota {l} · meeshaa hojii {e}','dz_lib_title':'Galmee gatii','dz_lib_note':'Gatiin fi makiin altokkoon meeshaa kana irra kuufama; pirojektii hundaaf ni oola. Galmee gatii Excel irraa galchi yookaan gatii barreessi.','dz_lib_profit':'Bu\'aa fi baasii olaanaa','dz_lib_profit_edit':'Bu\'aa % jijjiiri','dz_lib_missing':'Gatiin {n} ammallee hin jiru (⚠ jedhamee argama). Dhuguma isiniif hin guutamu.','dz_lib_import':'Galmee gatii galchi (Excel)','dz_lib_materials':'Meeshaalee','dz_lib_labour':'Humna namaa','dz_lib_equipment':'Meeshaa hojii','dz_lib_mixes':'Makiiwwan','dz_lib_empty':'Ammaaf wanti hin jiru.','dz_price_missing':'gatiin hin jiru','dz_substitute':'bakka bu\'aa','dz_per_day':'ETB / guyyaa','dz_mix_line':'Simmuntoo {c} kg · cirracha {s} · cirracha dhagaa {a} · bishaan {w} (m³ tokkoon)','dz_lib_delete':'Sarara kana galmee gatii irraa haquu?','dz_f_code':'Koodii','dz_f_price_unit':'Yuunitii gatii','dz_f_list_price':'Gatii tarree','dz_f_analysis_unit':'Yuunitii xiinxalaa','dz_f_conversion':'Jijjiirraa (yuunitii gatii gara yuunitii xiinxalaatti)','dz_f_trade':'Ogummaa','dz_f_wage':'Kaffaltii guyyaa','dz_f_equipment':'Meeshaa hojii','dz_f_rental':'Kiraa guyyaa','dz_f_mix':'Makaa','dz_f_cement':'Simmuntoo (kg m³ tokkoon)','dz_f_sand':'Cirracha (m³ m³ tokkoon)','dz_f_agg':'Cirracha dhagaa (m³ m³ tokkoon)','dz_f_water':'Bishaan (m³ m³ tokkoon)','dz_lib_none':'Faayilii kana keessatti meeshaan, humni namaa, meeshaan hojii yookaan makiin hin argamne.','dz_lib_imported':'Sararoonni {n} galmee gatii keessatti galaniiru.','dz_lib_update':'Haaromsii dabali (kan hafe eegi)','dz_lib_replace':'Galmee guutuu bakka buusi','dz_lib_replace_ask':'Galmee gatii guutuu faayilii kanaan bakka buusuu?','dz_sec_design':'Sanadoota dizaayinii','dz_sec_contract':'Pirojektoota koontiraataa','dz_plan_start':'Jalqaba karoorfame','dz_plan_end':'Xumura karoorfame','dz_start_contract':'Koontiraata jalqabi','dz_start_contract_ask':'Haalawwan koontiraataa galchi. BoQ dizaayinii mirkanaa\'e BoQ koontiraataa ta\'a; tabiin koontiraataa ni banama. Sanadoonni akka galmeetti hafu.','dz_start_contract_ready':'BoQ mirkanaa\'eera. Hojiin yeroo kennamu koontiraata jalqabi.','dz_start_contract_wait':'BoQ erga mirkanaa\'een booda argama.','dz_contract_started':'Koontiraatni jalqabameera.','dz_no_access':'Pirojektiin kun ammallee sanadoota dizaayinii keessa jira. Gahee keetiin hin argattu.',
 "dz_n_items_lbl": "Wantoota",
 "dz_total": "Waliigala",
 "dz_unpriced": "Wantoonni {n} BoQ mirkaneessuun dura hanga fi gatii (rate) barbaadu.",
 "dz_rate_needed": "gatiin ni barbaachisa",
 "dz_rate_optional": "Yeroo qopheessitu gatiin duwwaa ta'uu danda'a; mirkaneessuun dura ni barbaachisa.",
 "dz_copy_boq": "BoQ pirojektii irraa garagalchi",
 "dz_copy_replace": "BoQ dizaayinii bakkaan buusi",
 "dz_copy_add": "BoQ dizaayiniitti dabali",
 "dz_copy_replace_ask": "Sararoota {n} BoQ dizaayinii bakkaan buusuu?",
 "dz_copied": "Sararoonni {n} BoQ pirojektii irraa garagalaniiru."
};
  var am = {
 "design": "ሰነዶች",
 "sec_design": "ሰነዶች",
 "new_project_docs": "አዲስ ፕሮጀክት ከሰነዶች ጋር",
 "dz_start": "የዲዛይን ሰነዶችን ጀምር",
 "dz_start_ask": "የዚህን ፕሮጀክት የራሱን BoQ፣ የመጠን ልኬት እና የብረት ዝርዝር እንደ ዲዛይን ሰነዶች አዘጋጅ። የውል BoQ፣ ልኬት እና ብረት እንደነበሩ ይቆያሉ።",
 "dz_start_copy": "ከአሁኑ BoQ ቅጂ ጀምር",
 "dz_start_empty": "ባዶ ጀምር",
 "dz_title": "የዲዛይን ሰነዶች",
 "dz_intro": "ቴክኒካዊ ሰነዶችን ደረጃ በደረጃ፣ በፈለጉት ቅደም ተከተል ያዘጋጁ። ከውል BoQ፣ ልኬት እና ብረት ተለይተው ይቀመጣሉ።",
 "dz_steps": "ሁሉም ደረጃዎች",
 "dz_step_info": "የፕሮጀክት መረጃ",
 "dz_step_boq": "BoQ",
 "dz_step_takeoff": "የመጠን ልኬት",
 "dz_step_bars": "የብረት ዝርዝር",
 "dz_step_approvals": "ማጽደቂያ",
 "dz_st_empty": "አልተጀመረም",
 "dz_st_progress": "በሂደት ላይ",
 "dz_st_complete": "ተጠናቋል",
 "dz_soon": "ይህ ደረጃ በሚቀጥለው ዝመና ይመጣል።",
 "dz_not_filled": "አልተሞላም",
 "dz_n_items": "{n} ዕቃዎች",
 "dz_n_lines": "{n} መስመሮች",
 "dz_doc_status": "ከ3 {n} ጸድቀዋል",
 "dz_info_note": "ስም፣ ደንበኛ እና ቦታ በፕሮጀክቱ ዝርዝር ውስጥ ይቀየራሉ።",
 "dz_project_no": "የፕሮጀክት ቁጥር",
 "dz_consultant": "አማካሪ",
 "dz_contractor": "ኮንትራክተር",
 "dz_description": "መግለጫ",
 "dz_n_lines_lbl": "መስመሮች",
 "dz_need_boq": "መጀመሪያ የBoQ ዕቃዎችን ጨምር፤ እያንዳንዱ ልኬት የBoQ ዕቃ ነው።",
 "dz_open_take": "ልኬቱን ክፈት",
 "dz_open_bars": "የብረት ዝርዝሩን ክፈት",
 "dz_measured": "እስካሁን የተለካ",
 "dz_take_qty": "{n} {u} ተለክቷል · BoQ {b}",
 "dz_bars_kg": "{n} {u} ብረት",
 "dz_locked": "ይህ ሰነድ ጸድቋል እና ተቆልፏል። ለመቀየር አዲስ ክለሳ ያድርጉ።",
 "dz_rev": "ክለሳ",
 "dz_status": "ሁኔታ",
 "dz_s_draft": "ረቂቅ",
 "dz_s_checked": "ተረጋግጧል",
 "dz_s_approved": "ጸድቋል",
 "dz_doc_title": "ርዕስ",
 "dz_doc_no": "የሰነድ ቁጥር",
 "dz_purpose": "የሚወጣበት ዓላማ",
 "dz_remarks": "ማስታወሻ",
 "dz_prepared": "ያዘጋጀው",
 "dz_checked": "ያረጋገጠው",
 "dz_approved": "ያጸደቀው",
 "dz_name": "ስም",
 "dz_position": "ኃላፊነት",
 "dz_edit_details": "ዝርዝር አስተካክል",
 "dz_mark_checked": "ተረጋግጧል በል",
 "dz_approve": "አጽድቅ",
 "dz_revise": "ከልስ (አዲስ ክለሳ)",
 "dz_back_draft": "ወደ ረቂቅ መልስ",
 "dz_approve_note": "ማጽደቅ ይህን ሰነድ ይቆልፋል። በኋላ ለመቀየር አዲስ ክለሳ ያድርጉ።",
 "dz_check_note": "ይህን ሰነድ ማን እንዳረጋገጠ ይመዝግቡ።",
 "dz_revise_ask": "ክለሳ {r} ይጀመር? ሰነዱ እንደገና ረቂቅ ይሆናል፤ የአረጋጋጭ እና የአጽዳቂ ስሞች ይጠፋሉ።",
 "dz_err_empty": "ለማጽደቅ ምንም የለም፤ ይህ ሰነድ ባዶ ነው።",
 "dz_err_rates": "ከማጽደቅ በፊት እያንዳንዱ የBoQ ዕቃ ብዛት እና ዋጋ ሊኖረው ይገባል።",
 "dz_export_title": "Excel ላክ",
 "dz_export_note": "አንድ ፋይል፡ የሰነድ ዝርዝር እና ማጽደቂያ ያለው የፊት ገጽ፣ ከዚያም ማጠቃለያ፣ BOQ፣ Take Off Sheet እና የብረት ዝርዝር።",
 "dz_export": "የዲዛይን ሰነዶችን ላክ (Excel)",
 "dz_use_contract": "እንደ የውል BoQ ተጠቀም",
 "dz_use_replace": "የውል BoQ ተካ",
 "dz_use_add": "ወደ የውል BoQ ጨምር",
 "dz_use_replace_ask": "የውል BoQ {n} መስመሮችን በጸደቀው የዲዛይን BoQ ልተካ?",
 "dz_no_replace": "ሰርተፊኬት ከተፈጠረ በኋላ የውል BoQ መተካት አይቻልም። በምትኩ ጨምርን ይምረጡ።",
 "dz_used": "{n} መስመሮች ወደ የውል BoQ ተቀድተዋል።",
 "dz_print": "አትም / PDF",
 "dz_doc": "ሰነድ",
 "dz_signature": "ፊርማ",
 "dz_amount": "መጠን (ብር)",
 "dz_measured_col": "የተለካ",
 "dz_boq_col": "የBoQ ብዛት",
 'dz_imp_yes':'አስገባ','dz_imp_no':'ተው','dz_imp_qty':'ብዛት አስገባ','dz_imp_rate':'ዋጋ አስገባ','dz_imp_one':'ከብዛት እና ከዋጋ ቢያንስ አንዱን ያቆዩ፤ ሁለቱም የሌለው ዕቃ የማስታወሻ መስመር ብቻ ነው።','dz_step_rates':'የዋጋ ትንተና','dz_lib_counts':'{m} ዕቃዎች · {l} ሙያዎች · {e} መሣሪያዎች','dz_lib_title':'የዋጋ ዝርዝር','dz_lib_note':'ዋጋዎች እና ድብልቆች አንድ ጊዜ በዚህ መሣሪያ ላይ ተቀምጠው በሁሉም ፕሮጀክቶች ይጠቀማሉ። የዋጋ ዝርዝርዎን ከExcel ያስገቡ ወይም ዋጋዎችን ይተይቡ።','dz_lib_profit':'ትርፍ እና ወጪ','dz_lib_profit_edit':'ትርፍ % ቀይር','dz_lib_missing':'{n} ዋጋዎች አሁንም የሉም (በ⚠ ይታያሉ)። በራስ አይሞሉም።','dz_lib_import':'የዋጋ ዝርዝር አስገባ (Excel)','dz_lib_materials':'ዕቃዎች','dz_lib_labour':'የሰው ኃይል','dz_lib_equipment':'መሣሪያዎች','dz_lib_mixes':'ድብልቆች','dz_lib_empty':'እስካሁን ምንም የለም።','dz_price_missing':'ዋጋ የለም','dz_substitute':'ምትክ','dz_per_day':'ብር / ቀን','dz_mix_line':'ሲሚንቶ {c} ኪ.ግ · አሸዋ {s} · ጠጠር {a} · ውሃ {w} (በአንድ ሜ³)','dz_lib_delete':'ይህን መስመር ከዋጋ ዝርዝሩ ይሰረዝ?','dz_f_code':'ኮድ','dz_f_price_unit':'የዋጋ መለኪያ','dz_f_list_price':'የዝርዝር ዋጋ','dz_f_analysis_unit':'የትንተና መለኪያ','dz_f_conversion':'ልወጣ (ከዋጋ መለኪያ ወደ ትንተና መለኪያ)','dz_f_trade':'ሙያ','dz_f_wage':'የቀን ደመወዝ','dz_f_equipment':'መሣሪያ','dz_f_rental':'የቀን ኪራይ','dz_f_mix':'ድብልቅ','dz_f_cement':'ሲሚንቶ (ኪ.ግ በሜ³)','dz_f_sand':'አሸዋ (ሜ³ በሜ³)','dz_f_agg':'ጠጠር (ሜ³ በሜ³)','dz_f_water':'ውሃ (ሜ³ በሜ³)','dz_lib_none':'በዚህ ፋይል ውስጥ ዕቃዎች፣ የሰው ኃይል፣ መሣሪያዎች ወይም ድብልቆች አልተገኙም።','dz_lib_imported':'{n} መስመሮች ወደ የዋጋ ዝርዝሩ ገብተዋል።','dz_lib_update':'አዘምን እና ጨምር (የቀረውን አቆይ)','dz_lib_replace':'ሙሉውን ዝርዝር ተካ','dz_lib_replace_ask':'ሙሉውን የዋጋ ዝርዝር በዚህ ፋይል ልተካ?','dz_sec_design':'የዲዛይን ሰነዶች','dz_sec_contract':'የውል ፕሮጀክቶች','dz_plan_start':'የታቀደ መጀመሪያ','dz_plan_end':'የታቀደ ማብቂያ','dz_start_contract':'ውል ጀምር','dz_start_contract_ask':'የውል ውሎችን ያስገቡ። የጸደቀው የዲዛይን BoQ የውል BoQ ይሆናል፤ የውል ትሮችም ይከፈታሉ። ሰነዶቹ እንደ መዝገብ ይቆያሉ።','dz_start_contract_ready':'BoQ ጸድቋል። ሥራው ሲሰጥ ውሉን ይጀምሩ።','dz_start_contract_wait':'የBoQ ሰነድ ከጸደቀ በኋላ ይገኛል።','dz_contract_started':'ውል ተጀምሯል።','dz_no_access':'ይህ ፕሮጀክት አሁንም በዲዛይን ሰነዶች ደረጃ ነው። ሚናዎ መዳረሻ የለውም።',
 "dz_n_items_lbl": "ዕቃዎች",
 "dz_total": "ድምር",
 "dz_unpriced": "{n} ዕቃዎች BoQ ከመጽደቁ በፊት ብዛት እና ዋጋ ያስፈልጋቸዋል።",
 "dz_rate_needed": "ዋጋ ያስፈልጋል",
 "dz_rate_optional": "በማዘጋጀት ጊዜ ዋጋ ባዶ ሊሆን ይችላል፤ ከማጽደቅ በፊት ግን ያስፈልጋል።",
 "dz_copy_boq": "ከፕሮጀክት BoQ ቅዳ",
 "dz_copy_replace": "የዲዛይን BoQ ተካ",
 "dz_copy_add": "ወደ የዲዛይን BoQ ጨምር",
 "dz_copy_replace_ask": "የዲዛይን BoQ {n} መስመሮችን ልተካ?",
 "dz_copied": "{n} መስመሮች ከፕሮጀክት BoQ ተቀድተዋል።"
};
  Object.assign(en, {"dz_add_eqp": "Add equipment", "dz_add_lab": "Add labour", "dz_add_mat": "Add material", "dz_add_mix": "Add concrete/mortar mix", "dz_an_applied": "rate applied", "dz_an_boq_qty": "BoQ quantity", "dz_an_check": "{n} price(s) missing - the unit cost is incomplete.", "dz_an_day": "day", "dz_an_delete": "Delete this rate analysis?", "dz_an_direct": "Direct cost (a+b+c)", "dz_an_done": "Items analysed", "dz_an_incomplete": "incomplete", "dz_an_no": "No. of workers/machines", "dz_an_none": "Not analysed yet", "dz_an_note": "Work out the unit rate of each BoQ item: output per day, materials, labour and equipment. Prices come from the price library.", "dz_an_ok": "All prices are present.", "dz_an_output": "Output per day", "dz_an_qty_unit": "Quantity per unit", "dz_an_refresh": "Refresh prices from library", "dz_an_refreshed": "{n} price(s) updated.", "dz_an_tab": "Analysis", "dz_an_total_title": "Total unit cost", "dz_an_uf": "Utilisation factor", "dz_an_unit_cost": "Unit cost", "dz_an_use": "Use as BoQ rate", "dz_an_use_incomplete": "Some prices are missing. Use this unit cost as the BoQ rate anyway?", "dz_an_used": "BoQ rate set to {r}.", "dz_custom": "custom", "dz_f_unit_price": "Unit price", "dz_mix_vol": "Volume of mix (m³)", "dz_no_mixes": "The price library has no mixes yet.", "dz_pick_lib": "From price library"});
  Object.assign(om, {"dz_add_eqp": "Meeshaa hojii dabali", "dz_add_lab": "Humna namaa dabali", "dz_add_mat": "Meeshaa dabali", "dz_add_mix": "Makaa konkiriitii/maasii dabali", "dz_an_applied": "gatiin fayyadameera", "dz_an_boq_qty": "Hanga BoQ", "dz_an_check": "Gatiin {n} hin jiru - gatiin yuunitii guutuu miti.", "dz_an_day": "guyyaa", "dz_an_delete": "Xiinxalli gatii kun haqamu?", "dz_an_direct": "Baasii kallattii (a+b+c)", "dz_an_done": "Wantoota xiinxalaman", "dz_an_incomplete": "guutuu miti", "dz_an_no": "Lakkoofsa hojjettootaa/maashinoota", "dz_an_none": "Ammallee hin xiinxalamne", "dz_an_note": "Gatii yuunitii wanta BoQ hundaa herregi: oomishaa guyyaa, meeshaalee, humna namaa fi meeshaa hojii. Gatiin galmee gatii irraa fudhatama.", "dz_an_ok": "Gatiin hundi jira.", "dz_an_output": "Oomishaa guyyaa", "dz_an_qty_unit": "Hanga yuunitii tokkoon", "dz_an_refresh": "Galmee irraa gatii haaromsi", "dz_an_refreshed": "Gatiin {n} haaromfameera.", "dz_an_tab": "Xiinxala", "dz_an_total_title": "Gatii yuunitii waliigalaa", "dz_an_uf": "Fayyadama (UF)", "dz_an_unit_cost": "Gatii yuunitii", "dz_an_use": "Gatii BoQ godhi", "dz_an_use_incomplete": "Gatiin muraasni hin jiru. Ta'us gatii yuunitii kana gatii BoQ godhuu?", "dz_an_used": "Gatiin BoQ {r} ta'eera.", "dz_custom": "of kenne", "dz_f_unit_price": "Gatii yuunitii", "dz_mix_vol": "Bal'ina makaa (m³)", "dz_no_mixes": "Galmee gatii keessa makiin hin jiru.", "dz_pick_lib": "Galmee gatii irraa"});
  Object.assign(am, {"dz_add_eqp": "መሣሪያ ጨምር", "dz_add_lab": "የሰው ኃይል ጨምር", "dz_add_mat": "ዕቃ ጨምር", "dz_add_mix": "የኮንክሪት/ሞርታር ድብልቅ ጨምር", "dz_an_applied": "ዋጋ ተተግብሯል", "dz_an_boq_qty": "የBoQ ብዛት", "dz_an_check": "{n} ዋጋ(ዎች) የሉም - የአንድ መለኪያ ዋጋ ሙሉ አይደለም።", "dz_an_day": "ቀን", "dz_an_delete": "ይህ የዋጋ ትንተና ይሰረዝ?", "dz_an_direct": "ቀጥተኛ ወጪ (a+b+c)", "dz_an_done": "የተተነተኑ ዕቃዎች", "dz_an_incomplete": "ያልተሟላ", "dz_an_no": "የሠራተኛ/ማሽን ብዛት", "dz_an_none": "ገና አልተተነተነም", "dz_an_note": "የእያንዳንዱን የBoQ ዕቃ የአንድ መለኪያ ዋጋ ያስሉ፦ የቀን ምርት፣ ዕቃዎች፣ የሰው ኃይል እና መሣሪያ። ዋጋዎች ከዋጋ ዝርዝሩ ይወሰዳሉ።", "dz_an_ok": "ሁሉም ዋጋዎች አሉ።", "dz_an_output": "የቀን ምርት", "dz_an_qty_unit": "በአንድ መለኪያ ብዛት", "dz_an_refresh": "ዋጋዎችን ከዝርዝሩ አድስ", "dz_an_refreshed": "{n} ዋጋ(ዎች) ተዘምነዋል።", "dz_an_tab": "ትንተና", "dz_an_total_title": "ጠቅላላ የአንድ መለኪያ ወጪ", "dz_an_uf": "የአጠቃቀም መጠን (UF)", "dz_an_unit_cost": "የአንድ መለኪያ ወጪ", "dz_an_use": "እንደ BoQ ዋጋ ተጠቀም", "dz_an_use_incomplete": "አንዳንድ ዋጋዎች የሉም። ይህን ወጪ ቢሆንም እንደ BoQ ዋጋ ልጠቀም?", "dz_an_used": "የBoQ ዋጋ {r} ሆኗል።", "dz_custom": "ራስዎ", "dz_f_unit_price": "የአንድ መለኪያ ዋጋ", "dz_mix_vol": "የድብልቅ መጠን (ሜ³)", "dz_no_mixes": "የዋጋ ዝርዝሩ ገና ድብልቅ የለውም።", "dz_pick_lib": "ከዋጋ ዝርዝር"});
  Object.assign(en, {"sp_home": "Home", "sp_design": "Design Documents", "sp_contract": "Contract Projects", "sp_libs": "Libraries", "sp_projects": "Projects", "sp_docs": "Documents", "sp_rates": "Rates", "sp_more": "More", "sp_n_projects": "{n} projects", "sp_docs_approved": "Documents approved", "sp_recent": "Recently opened", "sp_no_rates_project": "Create a design documents project first.", "sp_docs_empty": "No documents yet. Start a design documents project.", "sp_no_design": "No design documents projects yet. Tap ＋ to start one."});
  Object.assign(om, {"sp_home": "Mana", "sp_design": "Sanadoota Dizaayinii", "sp_contract": "Pirojektoota Koontiraataa", "sp_libs": "Galmeewwan", "sp_projects": "Pirojektoota", "sp_docs": "Sanadoota", "sp_rates": "Gatii", "sp_more": "Dabalata", "sp_n_projects": "Pirojektoonni {n}", "sp_docs_approved": "Sanadoonni mirkanaa'an", "sp_recent": "Dhiyeenya banaman", "sp_no_rates_project": "Dura pirojektii sanadoota dizaayinii uumi.", "sp_docs_empty": "Sanadni hin jiru. Pirojektii sanadoota dizaayinii jalqabi.", "sp_no_design": "Pirojektiin sanadoota dizaayinii hin jiru. ＋ tuqi."});
  Object.assign(am, {"sp_home": "ዋና ገጽ", "sp_design": "የዲዛይን ሰነዶች", "sp_contract": "የውል ፕሮጀክቶች", "sp_libs": "ቤተ-ዝርዝሮች", "sp_projects": "ፕሮጀክቶች", "sp_docs": "ሰነዶች", "sp_rates": "ዋጋዎች", "sp_more": "ተጨማሪ", "sp_n_projects": "{n} ፕሮጀክቶች", "sp_docs_approved": "የጸደቁ ሰነዶች", "sp_recent": "በቅርብ የተከፈቱ", "sp_no_rates_project": "መጀመሪያ የዲዛይን ሰነዶች ፕሮጀክት ይፍጠሩ።", "sp_docs_empty": "ገና ሰነድ የለም። የዲዛይን ሰነዶች ፕሮጀክት ይጀምሩ።", "sp_no_design": "ገና የዲዛይን ሰነዶች ፕሮጀክት የለም። ＋ ይንኩ።"});
  Object.assign(en, {"sp_cost": "Cost"});
  Object.assign(om, {"sp_cost": "Baasii"});
  Object.assign(am, {"sp_cost": "ወጪ"});
  Object.assign(en, {"na_title": "Needs attention", "na_clear": "Nothing needs attention now.", "na_overdue": "{n} overdue", "na_soon": "{n} due soon", "na_late": "{n} late task(s)"});
  Object.assign(om, {"na_title": "Of-eeggannoo barbaachisu", "na_clear": "Amma wanti of-eeggannoo barbaachisu hin jiru.", "na_overdue": "{n} yeroon darbeera", "na_soon": "{n} dhiyeenyatti", "na_late": "hojiin {n} oleera"});
  Object.assign(am, {"na_title": "ትኩረት የሚፈልግ", "na_clear": "አሁን ትኩረት የሚፈልግ ነገር የለም።", "na_overdue": "{n} ጊዜው አልፏል", "na_soon": "{n} በቅርቡ የሚደርስ", "na_late": "{n} የዘገየ ሥራ"});
  Object.assign(en, {"cert_register": "All certificates", "cert_col_no": "Certificate", "cert_col_status": "Status", "total_label": "Total"});
  Object.assign(om, {"cert_register": "Waraqaa raggaasisaa hundi", "cert_col_no": "Waraqaa raggaasisaa", "cert_col_status": "Haala", "total_label": "Waliigala"});
  Object.assign(am, {"cert_register": "ሁሉም የክፍያ ማረጋገጫዎች", "cert_col_no": "ማረጋገጫ", "cert_col_status": "ሁኔታ", "total_label": "ድምር"});
  Object.assign(en, {"cr_gross": "Gross", "cr_vat": "VAT", "cr_ret": "Retention", "cr_adv": "Advance recov.", "cr_net": "Net payable", "cr_cash": "Cash due", "cr_recv": "Received", "cr_bal": "Balance"});
  Object.assign(om, {"cr_gross": "Waliigala", "cr_vat": "VAT", "cr_ret": "Qabamee", "cr_adv": "Deebii dhiyeessii", "cr_net": "Kaffaltii qulqulluu", "cr_cash": "Maallaqa kaffalamu", "cr_recv": "Argame", "cr_bal": "Hafe"});
  Object.assign(am, {"cr_gross": "ጠቅላላ", "cr_vat": "ቫት", "cr_ret": "ማቆያ", "cr_adv": "የቅድሚያ ተመላሽ", "cr_net": "የተጣራ ክፍያ", "cr_cash": "የሚከፈል ገንዘብ", "cr_recv": "የተቀበለ", "cr_bal": "ቀሪ"});
  Object.assign(en, {"dz_tpl_tab": "Library", "dz_apply_lib": "Apply from library", "dz_import_an": "Import analyses (Excel)", "dz_save_tpl": "Save to library", "dz_tpl_saved": "Saved to the library.", "dz_tpl_none": "The library has no analyses yet. Save one from an analysis, or import from Excel.", "dz_tpl_note": "Analyses kept once on this device; \"Apply from library\" copies them into the BoQ items with a similar description. Prices are taken from the price library.", "dz_tpl_count": "Analyses in the library", "dz_tpl_delete": "Delete this analysis from the library?", "dz_apply_none": "No analysis in the library matches the items without one.", "dz_apply_conf": "Apply {n} confident matches", "dz_apply_conf_note": "These have a similar description and the same unit ({n}).", "dz_apply_review": "Please check {n} possible matches", "dz_apply_done": "{n} analyses added.", "dz_use_it": "Apply", "dz_skip": "Skip", "dz_match_pct": "{p}% match", "dz_no_blocks": "No analysis blocks found in this file.", "dz_an_import_found": "{n} analyses found", "dz_an_matched": "{m} matched to BoQ items", "dz_imp_both": "Add {a} to this project and keep all {n} in the library", "dz_imp_lib": "Keep all {n} in the library only", "dz_imp_proj": "Add {a} to this project only", "dz_imp_result": "Added {a} to the project (skipped {s} that already had one); {n} in the library.", "dz_unread": "{n} quantity formulas could not be read."});
  Object.assign(om, {"dz_tpl_tab": "Galmee", "dz_apply_lib": "Galmee irraa fayyadami", "dz_import_an": "Xiinxala galchi (Excel)", "dz_save_tpl": "Galmee keessa olkaa'i", "dz_tpl_saved": "Galmee keessa kuufameera.", "dz_tpl_none": "Galmee keessa xiinxalli hin jiru. Xiinxala tokko irraa olkaa'i yookaan Excel irraa galchi.", "dz_tpl_note": "Xiinxalli altokkoon meeshaa kana irra kuufama; \"Galmee irraa fayyadami\" wantoota BoQ ibsa wal fakkaatu qaban irratti garagalcha. Gatiin galmee gatii irraa fudhatama.", "dz_tpl_count": "Xiinxala galmee keessa jiru", "dz_tpl_delete": "Xiinxala kana galmee keessaa haquu?", "dz_apply_none": "Xiinxalli galmee keessa jiru wantoota kan hin qabne waliin hin wal simu.", "dz_apply_conf": "Wal simiinsa mirkanaa'aa {n} fayyadami", "dz_apply_conf_note": "Ibsi wal fakkaataa fi yuunitiin tokko ({n}).", "dz_apply_review": "Wal simiinsa ta'uu danda'u {n} ilaali", "dz_apply_done": "Xiinxalli {n} dabalameera.", "dz_use_it": "Fayyadami", "dz_skip": "Dhiisi", "dz_match_pct": "{p}% wal simaa", "dz_no_blocks": "Faayilii kana keessatti xiinxalli hin argamne.", "dz_an_import_found": "Xiinxalli {n} argameera", "dz_an_matched": "{m} wantoota BoQ waliin wal simaniiru", "dz_imp_both": "Pirojektii kanatti {a} dabali, hunda {n} galmee keessa eegi", "dz_imp_lib": "Hunda {n} galmee keessa qofa eegi", "dz_imp_proj": "Pirojektii kanatti qofa {a} dabali", "dz_imp_result": "Pirojektiitti {a} dabalameera ({s} duraan qabu dhiifameera); galmee keessa {n}.", "dz_unread": "Foormulaa hanga {n} dubbisuun hin danda'amne."});
  Object.assign(am, {"dz_tpl_tab": "ቤተ-ዝርዝር", "dz_apply_lib": "ከቤተ-ዝርዝር ተጠቀም", "dz_import_an": "ትንተናዎችን አስገባ (Excel)", "dz_save_tpl": "ወደ ቤተ-ዝርዝር አስቀምጥ", "dz_tpl_saved": "ወደ ቤተ-ዝርዝር ተቀምጧል።", "dz_tpl_none": "በቤተ-ዝርዝሩ ውስጥ ገና ትንተና የለም። ከአንድ ትንተና ያስቀምጡ ወይም ከExcel ያስገቡ።", "dz_tpl_note": "ትንተናዎች አንድ ጊዜ በዚህ መሣሪያ ላይ ይቀመጣሉ፤ \"ከቤተ-ዝርዝር ተጠቀም\" ተመሳሳይ መግለጫ ወዳላቸው የBoQ ዕቃዎች ይገለብጣቸዋል። ዋጋዎች ከዋጋ ዝርዝሩ ይወሰዳሉ።", "dz_tpl_count": "በቤተ-ዝርዝሩ ያሉ ትንተናዎች", "dz_tpl_delete": "ይህ ትንተና ከቤተ-ዝርዝሩ ይሰረዝ?", "dz_apply_none": "በቤተ-ዝርዝሩ ያለ ትንተና ትንተና ከሌላቸው ዕቃዎች ጋር አይመሳሰልም።", "dz_apply_conf": "{n} እርግጠኛ ግጥሚያዎችን ተጠቀም", "dz_apply_conf_note": "ተመሳሳይ መግለጫ እና አንድ ዓይነት መለኪያ ({n})።", "dz_apply_review": "{n} ሊሆኑ የሚችሉ ግጥሚያዎችን ያረጋግጡ", "dz_apply_done": "{n} ትንተናዎች ተጨምረዋል።", "dz_use_it": "ተጠቀም", "dz_skip": "ዝለል", "dz_match_pct": "{p}% ተመሳሳይ", "dz_no_blocks": "በዚህ ፋይል ውስጥ የትንተና ክፍሎች አልተገኙም።", "dz_an_import_found": "{n} ትንተናዎች ተገኝተዋል", "dz_an_matched": "{m} ከBoQ ዕቃዎች ጋር ተጣጥመዋል", "dz_imp_both": "{a}ን ወደ ይህ ፕሮጀክት ጨምር እና ሁሉንም {n} በቤተ-ዝርዝር አቆይ", "dz_imp_lib": "ሁሉንም {n} በቤተ-ዝርዝር ብቻ አቆይ", "dz_imp_proj": "{a}ን ወደ ይህ ፕሮጀክት ብቻ ጨምር", "dz_imp_result": "{a} ወደ ፕሮጀክቱ ተጨምሯል ({s} ቀድሞ ያላቸው ተዘልለዋል)፤ በቤተ-ዝርዝር {n}።", "dz_unread": "{n} የብዛት ቀመሮች ሊነበቡ አልቻሉም።"});
  Object.assign(en, {"about_new_d1": "Home with two spaces: Design Documents and Contract Projects", "about_new_d2": "Design documents: BoQ, takeoff and bar schedule with check, approval, revisions, Excel and PDF", "about_new_d3": "Rate analysis: price library, an analysis for every BoQ item, “Use as BoQ rate”, Excel sheets with live formulas", "about_new_d4": "Analysis library: import analyses from Excel and apply them to similar items", "about_new_d5": "Project dashboard with key figures and a “Needs attention” list"});
  Object.assign(om, {"about_new_d1": "Mana bakka lamaan: Sanadoota Dizaayinii fi Pirojektoota Koontiraataa", "about_new_d2": "Sanadoota dizaayinii: BoQ, safartuu fi baarii sirna, ilaalcha, mirkaneessa, foyyeessa, Excel fi PDF", "about_new_d3": "Xiinxala gatii: galmee gatii, xiinxala wanta BoQ hundaaf, “Gatii BoQ godhi”, Excel foormulaa jiraataa waliin", "about_new_d4": "Galmee xiinxalaa: Excel irraa galchuu fi wantoota wal fakkaataniif fayyadamuu", "about_new_d5": "Daashboordii pirojektii: lakkoofsota ijoo fi tarreeffama “Of-eeggannoo barbaachisu”"});
  Object.assign(am, {"about_new_d1": "ዋና ገጽ ከሁለት ክፍሎች ጋር፦ የዲዛይን ሰነዶች እና የውል ፕሮጀክቶች", "about_new_d2": "የዲዛይን ሰነዶች፦ BoQ፣ የመለኪያ ሰነድ እና የብረት ዝርዝር ከማረጋገጥ፣ ማጽደቅ፣ ክለሳ፣ Excel እና PDF ጋር", "about_new_d3": "የዋጋ ትንተና፦ የዋጋ ዝርዝር፣ ለእያንዳንዱ BoQ ዕቃ ትንተና፣ “እንደ BoQ ዋጋ ተጠቀም”፣ ሕያው ቀመሮች ያሉት የExcel ገጾች", "about_new_d4": "የትንተና ቤተ-ዝርዝር፦ ከExcel ማስገባት እና ለተመሳሳይ ዕቃዎች መጠቀም", "about_new_d5": "የፕሮጀክት ዳሽቦርድ ከዋና አሃዞች እና “ትኩረት የሚፈልግ” ዝርዝር ጋር"});
  Object.assign(en, {"about_new_d13": "National productivity norms as a second library: pick one per task, choose the region, see a suggestion for the common works", "nn_region": "Region for national norms", "nn_region_nat": "National (median of the regions)", "nn_region_note": "Only used by tasks that take a national norm. The built-in norms are not changed.", "nn_pick": "National norms", "nn_title": "National productivity norms", "nn_note": "Output per crew-day. Region: {r}.", "nn_search": "Search the norms (for example: plaster, excavation, block)", "nn_suggest": "Suggested for this work (tap to use)", "nn_all": "All national norms", "nn_none": "No norm found.", "nn_more": "{n} more. Type more words to narrow the list."});
  Object.assign(om, {"about_new_d13": "Safartuuwwan oomishaa biyyaalessaa ceesisaa lammaffaa ta'anii: hojii tokkoon tokkoon filadhu, naannoo filadhu, hojiiwwan beekamaniif yaada ilaali", "nn_region": "Naannoo safartuuwwan biyyaalessaatiif", "nn_region_nat": "Biyyaalessaa (giddu galeessa naannoolee)", "nn_region_note": "Hojiiwwan safartuu biyyaalessaa fudhatan qofaaf fayyada. Safartuuwwan ijaaraman hin jijjiiramu.", "nn_pick": "Safartuu biyyaalessaa", "nn_title": "Safartuuwwan oomishaa biyyaalessaa", "nn_note": "Oomishni gareen guyyaatti. Naannoo: {r}.", "nn_search": "Safartuu barbaadi (fakkeenyaaf: plaster, excavation, block)", "nn_suggest": "Hojii kanaaf kan yaadame (fayyadamuuf tuqi)", "nn_all": "Safartuuwwan biyyaalessaa hundi", "nn_none": "Safartuun hin argamne.", "nn_more": "{n} kan biraa. Tarree xiqqeessuuf jecha dabali."});
  Object.assign(am, {"about_new_d13": "ብሔራዊ የምርታማነት መለኪያዎች እንደ ሁለተኛ ቤተ መጻሕፍት፦ ለእያንዳንዱ ሥራ አንዱን ይምረጡ፣ ክልል ይምረጡ፣ ለተለመዱ ሥራዎች ጥቆማ ይመልከቱ", "nn_region": "ለብሔራዊ መለኪያዎች ክልል", "nn_region_nat": "ብሔራዊ (የክልሎች መካከለኛ)", "nn_region_note": "ብሔራዊ መለኪያ በሚወስዱ ሥራዎች ብቻ ይሠራል። አብሮ የተሰሩ መለኪያዎች አይቀየሩም።", "nn_pick": "ብሔራዊ መለኪያ", "nn_title": "ብሔራዊ የምርታማነት መለኪያዎች", "nn_note": "በቡድን በቀን የሚሠራ መጠን። ክልል፦ {r}።", "nn_search": "መለኪያ ይፈልጉ (ለምሳሌ፦ plaster, excavation, block)", "nn_suggest": "ለዚህ ሥራ የተጠቆመ (ለመጠቀም ይንኩ)", "nn_all": "ሁሉም ብሔራዊ መለኪያዎች", "nn_none": "መለኪያ አልተገኘም።", "nn_more": "ሌሎች {n}። ዝርዝሩን ለማጥበብ ተጨማሪ ቃላት ይጻፉ።"});
  Object.assign(en, {"about_new_d12": "Overhead and profit are two separate percentages (default 10% + 10%) in the price library and in every rate analysis; older analyses keep the same total", "dz_lib_overhead": "Overhead", "dz_lib_profit_edit": "Change overhead and profit %"});
  Object.assign(om, {"about_new_d12": "Baasii dabalataa fi bu'aan kuufama gatii fi xiinxala gatii hunda keessatti pirsantii adda addaa ti (jalqabbii 10% + 10%); xiinxalli durii waliigala wal fakkaatu qabata", "dz_lib_overhead": "Baasii dabalataa (overhead)", "dz_lib_profit_edit": "Baasii dabalataa fi bu'aa % jijjiiri"});
  Object.assign(am, {"about_new_d12": "ተጨማሪ ወጪ (overhead) እና ትርፍ በዋጋ ዝርዝርና በእያንዳንዱ የዋጋ ትንተና ውስጥ ሁለት የተለያዩ መቶኛዎች ናቸው (መነሻ 10% + 10%)፤ የቆዩ ትንተናዎች ድምራቸውን ይይዛሉ", "dz_lib_overhead": "ተጨማሪ ወጪ (overhead)", "dz_lib_profit_edit": "ተጨማሪ ወጪና ትርፍ % ቀይር"});
  Object.assign(en, {"about_new_d11": "New project with documents can start from the Building BoQ (choose sections and single items); Documents projects can be deleted from the Design list", "tp_nd0": "Add BoQ items, then the takeoff and bar schedule.", "tp_nd1": "1. Enter quantities in the BoQ step.", "tp_nd2": "2. Fill rates from the rate analysis, or use the reference rates.", "tp_nd3": "3. Prepare the takeoff and bar schedule, then check and approve.", "tp_ready_note_d": "{n} items added to the design BoQ. Open it to enter quantities.", "tp_ready_empty_d": "Empty documents project created.", "tp_ref_short": "ref. {r}", "dz_del_ask": "Delete this documents project? {n} of {m} documents are approved. A contract project made from it is not touched. You can undo right after."});
  Object.assign(om, {"about_new_d11": "Pirojektiin galmee wajjin BoQ Building irraa jalqabuu danda'a (kutaa fi wantoota tokkoon filadhu); pirojektiin galmee tarree Design irraa haquu ni danda'ama", "tp_nd0": "Wantoota BoQ ida'i, itti aansee safartuu fi sagantaa sibiilaa.", "tp_nd1": "1. Tarkaanfii BoQ keessatti hamma galchi.", "tp_nd2": "2. Xiinxala gatii irraa gatii guuti, ykn gatii wabii fayyadami.", "tp_nd3": "3. Safartuu fi sagantaa sibiilaa qopheessi, achiis ilaali mirkaneessi.", "tp_ready_note_d": "Wantoonni {n} BoQ dizaayinii keessatti dabalaman. Hamma galchuuf bani.", "tp_ready_empty_d": "Pirojektiin galmee duwwaan uumameera.", "tp_ref_short": "wabii {r}", "dz_del_ask": "Pirojektii galmee kana haquu? Galmeewwan {n} kan {m} mirkanaa'aniiru. Pirojektiin koontiraatii isa irraa hojjetame hin tuqamu. Yeruma sana deebisuu dandeessa."});
  Object.assign(am, {"about_new_d11": "ሰነድ ያለው አዲስ ፕሮጀክት ከBuilding BoQ ሊጀምር ይችላል (ክፍሎችንና ነጠላ ንጥሎችን ይምረጡ)፤ የሰነድ ፕሮጀክቶች ከዲዛይን ዝርዝር መሰረዝ ይችላሉ", "tp_nd0": "የBoQ ንጥሎችን ያክሉ፣ ከዚያ ቴክ-ኦፍና የብረት ዝርዝር።", "tp_nd1": "1. በBoQ ደረጃ ብዛት ያስገቡ።", "tp_nd2": "2. ዋጋን ከዋጋ ትንተና ይሙሉ፣ ወይም የማጣቀሻ ዋጋ ይጠቀሙ።", "tp_nd3": "3. ቴክ-ኦፍና የብረት ዝርዝር ያዘጋጁ፣ ከዚያ ይፈትሹና ያጽድቁ።", "tp_ready_note_d": "{n} ንጥሎች ወደ ዲዛይን BoQ ተጨምረዋል። ብዛት ለማስገባት ይክፈቱት።", "tp_ready_empty_d": "ባዶ የሰነድ ፕሮጀክት ተፈጥሯል።", "tp_ref_short": "ማጣቀሻ {r}", "dz_del_ask": "ይህን የሰነድ ፕሮጀክት ይሰረዝ? ከ{m} ሰነዶች {n} ጸድቀዋል። ከእሱ የተሠራ የኮንትራት ፕሮጀክት አይነካም። ወዲያው መመለስ ይችላሉ።"});
  Object.assign(en, {"about_new_d10": "Calmer main screens: bell with badge for reminders, sync line under the project name, pinned section tabs with + beside them, one schedule toolbar, profit shown once costs exist, next-step card", "pf_add_costs": "Add costs to see it", "ns_text": "Next step: {pct} of the work is done, but there is no plan yet.", "ns_btn": "Open Planning to generate it", "rem_bell": "Reminders: {n}, {d} overdue", "rem_none": "Nothing is due soon.", "sync_local": "Saved on this device"});
  Object.assign(om, {"about_new_d10": "Fuulli ijoo callaa: gabaajee mallattoo qabuun yaadachiisaaf, haala wal-simannaa maqaa pirojektii jala, gabateen kutaa maxxanfamee + wajjin, toolbarii sagantaa tokko, bu'aan yeroo baasiin jiru qofa, kaardii tarkaanfii itti aanu", "pf_add_costs": "Baasii ida'i argachuuf", "ns_text": "Tarkaanfii itti aanu: hojiin {pct} xumurameera, garuu karoorri hin jiru.", "ns_btn": "Karoora uumuuf Karoora bani", "rem_bell": "Yaadachiisa: {n}, {d} yeroon darbe", "rem_none": "Yeroo dhiyootti kan kaffalamu hin jiru.", "sync_local": "Meeshaa kanarratti kuufame"});
  Object.assign(am, {"about_new_d10": "ቀለል ያሉ ዋና ማያ ገጾች፡ ለማስታወሻ ደወል ከቁጥር ጋር፣ ከፕሮጀክቱ ስም በታች የማመሳሰል መስመር፣ የተሰኩ የክፍል ትሮች ከ+ ጋር፣ አንድ የፕሮግራም መሣሪያ መስመር፣ ወጪ ሲኖር ብቻ ትርፍ፣ የቀጣይ እርምጃ ካርድ", "pf_add_costs": "ለማየት ወጪ ያክሉ", "ns_text": "ቀጣይ እርምጃ፦ ሥራው {pct} ተጠናቋል፣ ግን እስካሁን እቅድ የለም።", "ns_btn": "ለመፍጠር እቅድን ክፈት", "rem_bell": "ማስታወሻዎች፡ {n}፣ {d} ያለፈባቸው", "rem_none": "በቅርቡ የሚከፈል የለም።", "sync_local": "በዚህ መሣሪያ ላይ ተቀምጧል"});
  Object.assign(en, {"about_new_d9":"New project wizard: open each section and tick or clear single BoQ items","tp_new":"New project","tp_back":"Back","tp_next":"Next","tp_create":"Create project","tp_open":"Open BoQ","tp_building_sub":"Standard BoQ, {n} items. Quantities and rates start empty; each item keeps a reference rate.","tp_empty_sub":"A blank project. Add items yourself.","tp_save_tpl":"Save a project as a template","tp_save_tpl_sub":"From any project you own, later.","tp_name":"Project name","tp_zone":"Price zone","tp_zone_note":"Prices come from this zone's list. Items with no price show in Missing prices.","tp_choose":"Choose what the project needs. You can add the rest later.","tp_extra":"extra","tp_tpl":"Template","tp_sections_n":"Sections","tp_items_n":"Items","tp_next_title":"What happens next","tp_n0":"Add your own BoQ items, then quantities and rates.","tp_n1":"1. Enter quantities in the BoQ.","tp_n2":"2. Add rates, or use the reference rates.","tp_n3":"3. Generate the schedule: work norms are matched from the wording.","tp_n_note":"Nothing is sent to the client.","tp_ready":"{name} is ready","tp_ready_note":"{n} items added. Open the BoQ to enter quantities.","tp_ready_empty":"Empty project created.","tp_name_req":"Enter a project name","tp_s1":"Template","tp_s2":"Sections","tp_s3":"Review","tp_step":"Step {n} of 3: {what}","tp_done":"Done"});
  Object.assign(om, {"about_new_d9":"Wizardii pirojektii haaraa: kutaa hunda banuun wantoota BoQ tokkoon filachuu ykn haquu dandeessa","tp_new":"Pirojektii haaraa","tp_back":"Duubatti","tp_next":"Itti aanu","tp_create":"Pirojektii uumi","tp_open":"BoQ bani","tp_building_sub":"BoQ standaardii, wantoota {n}. Hamma fi gatiin duwwaa jalqaba; wanti hundi gatii wabii qaba.","tp_empty_sub":"Pirojektii duwwaa. Ofumaa itti ida'i.","tp_save_tpl":"Pirojektii akka template-tti kuusi","tp_save_tpl_sub":"Pirojektii kee kamiyyuu irraa, booda.","tp_name":"Maqaa pirojektii","tp_zone":"Naannoo gatii","tp_zone_note":"Gatiin tarree naannoo kanaa irraa dhufa. Wanti gatii hin qabne gatii hin jirre keessatti mul'ata.","tp_choose":"Wanta pirojektichi barbaachisu filadhu. Kan hafe booda ida'uu dandeessa.","tp_extra":"dabalataa","tp_tpl":"Templeetii","tp_sections_n":"Kutaalee","tp_items_n":"Wantoota","tp_next_title":"Itti aanee maal ta'a","tp_n0":"Wantoota BoQ kee ida'i, itti aansee hamma fi gatii.","tp_n1":"1. BoQ keessatti hamma galchi.","tp_n2":"2. Gatii ida'i, ykn gatii wabii fayyadami.","tp_n3":"3. Sagantaa hojii uumi: safartuun hojii jechoota irraa wal simata.","tp_n_note":"Kan ergamu hin jiru.","tp_ready":"{name} qophaa'eera","tp_ready_note":"Wantoonni {n} dabalaman. Hamma galchuuf BoQ bani.","tp_ready_empty":"Pirojektiin duwwaan uumameera.","tp_name_req":"Maqaa pirojektii galchi","tp_s1":"Templeetii","tp_s2":"Kutaalee","tp_s3":"Ilaalcha","tp_step":"Tarkaanfii {n} kan 3: {what}","tp_done":"Xumurameera"});
  Object.assign(am, {"about_new_d9":"አዲስ የፕሮጀክት መመሪያ፡ እያንዳንዱን ክፍል ከፍተው የBoQ ንጥሎችን ምረጡ ወይም አጥፉ","tp_new":"አዲስ ፕሮጀክት","tp_back":"ተመለስ","tp_next":"ቀጣይ","tp_create":"ፕሮጀክት ፍጠር","tp_open":"BoQ ክፈት","tp_building_sub":"መደበኛ BoQ፣ {n} ንጥሎች። ብዛትና ዋጋ መጀመሪያ ባዶ ናቸው፤ እያንዳንዱ ንጥል የማጣቀሻ ዋጋ ይይዛል።","tp_empty_sub":"ባዶ ፕሮጀክት። ንጥሎችን ራስዎ ያክሉ።","tp_save_tpl":"ፕሮጀክትን እንደ ቴምፕሌት አስቀምጥ","tp_save_tpl_sub":"ከማንኛውም የእርስዎ ፕሮጀክት፣ በኋላ።","tp_name":"የፕሮጀክት ስም","tp_zone":"የዋጋ ዞን","tp_zone_note":"ዋጋዎች ከዚህ ዞን ዝርዝር ይመጣሉ። ዋጋ የሌላቸው ንጥሎች በጎደሉ ዋጋዎች ውስጥ ይታያሉ።","tp_choose":"ፕሮጀክቱ የሚፈልገውን ይምረጡ። የቀረውን በኋላ ማከል ይችላሉ።","tp_extra":"ተጨማሪ","tp_tpl":"ቴምፕሌት","tp_sections_n":"ክፍሎች","tp_items_n":"ንጥሎች","tp_next_title":"ቀጥሎ ምን ይሆናል","tp_n0":"የራስዎን BoQ ንጥሎች ያክሉ፣ ከዚያ ብዛትና ዋጋ።","tp_n1":"1. በBoQ ውስጥ ብዛት ያስገቡ።","tp_n2":"2. ዋጋ ያክሉ፣ ወይም የማጣቀሻ ዋጋ ይጠቀሙ።","tp_n3":"3. መርሐ ግብር ይፍጠሩ፤ የሥራ መለኪያዎች ከቃላቱ ይመሳሰላሉ።","tp_n_note":"ለደንበኛው ምንም አይላክም።","tp_ready":"{name} ዝግጁ ነው","tp_ready_note":"{n} ንጥሎች ተጨምረዋል። ብዛት ለማስገባት BoQ ይክፈቱ።","tp_ready_empty":"ባዶ ፕሮጀክት ተፈጥሯል።","tp_name_req":"የፕሮጀክት ስም ያስገቡ","tp_s1":"ቴምፕሌት","tp_s2":"ክፍሎች","tp_s3":"ማረጋገጫ","tp_step":"ደረጃ {n} ከ3፡ {what}","tp_done":"ተጠናቀቀ"});
  Object.assign(en, {"about_new_d7": "Old-price warning, prices changed by owner and engineers only, and one price change updates every analysis", "dz_stale_after": "Prices are old after", "dz_months": "months", "dz_off": "off", "dz_stale_warn": "{n} prices are older than {m} months (shown with ⏳). Check them with your suppliers.", "dz_undated": "{n} prices have no date yet.", "dz_price_roles": "Only the owner, editors and engineers can change prices.", "dz_stale_edit": "Change old-price limit", "dz_checked_today": "Mark all prices as checked today", "dz_checked_confirm": "Set today's date on every price that has a value? Do this only after you checked them.", "dz_checked_done": "{n} prices marked as checked today.", "dz_price_pushed": "Price changed in {n} analysis lines ({m} BoQ items). BoQ rates are not changed until you use the analysed rates.", "dz_stale_in_an": "{n} analysis lines ({m} BoQ items) use prices older than {k} months.", "about_new_d8": "New project from the standard Building BoQ: choose sections, reference rates beside empty rates", "tp_in": "Include", "tp_out": "Leave out", "tp_title": "New project from a template", "tp_start": "Start from", "tp_standard": "Standard Building BoQ ({n} items)", "tp_empty": "Empty project", "tp_standard_note": "Wording, units and order as in the standard BoQ ({src}). Quantities and rates start empty. Each item keeps a reference rate beside its empty rate.", "tp_empty_note": "Add your own groups and items.", "tp_sections": "Sections the job needs", "tp_sections_note": "Choose what the project needs. You can add the rest later.", "tp_extras_note": "Large-building extras (off by default):", "tp_none": "Choose at least one section.", "tp_review": "{n} items will be added. 1. Enter the quantities in the BoQ. 2. Add the rates, or use the reference rates. 3. Generate the schedule: the work norms are matched from each item's wording. Nothing is sent to the client.", "tp_fill_ref": "Use reference rates for {n} empty rates", "tp_fill_ref_ask": "Put the reference rate in {n} empty rates? You can change each one afterwards.", "tp_ref_note": "Reference rate from the standard BoQ: {r}. It is a guide only; it is not used until you enter it as the rate.", "dz_all_title": "Use all as BoQ rates", "dz_all_note": "Each BoQ item beside its analysed rate. Only complete analyses (output and every price filled) are used; the others keep the BoQ rate they have.", "dz_all_complete": "Complete analyses", "dz_all_incomplete": "{n} analyses are incomplete and will not be used.", "dz_all_before": "BoQ total now", "dz_all_after": "BoQ total after using the analysed rates", "dz_all_refresh": "Refresh prices from the library", "dz_all_use": "Use {n} analysed rates as BoQ rates", "dz_all_confirm": "Change {n} BoQ rates? The BoQ total goes from {a} to {b}.", "dz_all_done": "{n} BoQ rates updated.", "dz_miss_title": "Missing prices ({n})", "dz_miss_note": "Prices that are empty in your analyses. Tap one to enter the price, then refresh the prices from the library.", "dz_miss_none": "No missing prices.", "dz_miss_used": "stops {n} item(s)", "dz_miss_notlib": "not in the price library yet", "dz_f_transport": "Loading and transport (% of supply price)", "dz_f_group": "Group", "dz_f_date": "Price date", "dz_transport_short": "transport", "dz_lib_zone": "Price zone", "dz_lib_zone_edit": "Change price zone", "about_new_d6": "Price lists with loading and transport %, starter lists, and import of the Finance Store cost workbook", "dz_starter": "Add starter lists", "dz_starter_done": "{n} lines added without prices. Enter the prices to use them."});
  Object.assign(om, {"about_new_d7": "Akeekkachiisa gatii dulloomee, gatii abbaan qabeenyaa fi injiinerotni qofa jijjiiran, fi jijjiirama gatii tokko xiinxala hunda haaromsa", "dz_stale_after": "Gatiin dulloomu booda", "dz_months": "ji'a", "dz_off": "cufame", "dz_stale_warn": "Gatiin {n} ji'a {m} caalaa (⏳). Dhiyeessitoota irratti mirkaneeffadhu.", "dz_undated": "Gatiin {n} ammaaf guyyaa hin qabu.", "dz_price_roles": "Abbaan qabeenyaa, fooyyessitoonni fi injiinerotni qofa gatii jijjiiruu danda'u.", "dz_stale_edit": "Daangaa gatii dulloomee jijjiiri", "dz_checked_today": "Gatii hunda har'a ilaalameera jedhii mallatteessi", "dz_checked_confirm": "Gatii gatii qabu hundatti guyyaa har'aa kaa'uu? Erga ilaaltee booda qofa godhi.", "dz_checked_done": "Gatiin {n} har'a ilaalameera jedhamee mallatteeffameera.", "dz_price_pushed": "Gatiin sararoota xiinxalaa {n} keessatti jijjiirameera (wantoota BoQ {m}). Gatiin BoQ hanga gatii xiinxalaa fayyadamtutti hin jijjiiramu.", "dz_stale_in_an": "Sararoonni xiinxalaa {n} (wantoota BoQ {m}) gatii ji'a {k} caalaa dulloome fayyadamu.", "about_new_d8": "Pirojektii haaraa BoQ Ijaarsa idilee irraa: kutaalee filadhu, gatii wabii gatii duwwaa bira", "tp_in": "Hammachiisi", "tp_out": "Dhiisi", "tp_title": "Pirojektii mudaa irraa haaraa", "tp_start": "Eegaluu", "tp_standard": "BoQ Ijaarsa Idilee ({n} wantoota)", "tp_empty": "Pirojektii duwwaa", "tp_standard_note": "Ibsi, yuunitii fi tartiibni akka BoQ idilee ({src}). Hanga fi gatiin duwwaa jalqaba. Wanti hundi gatii wabii isaa gatii duwwaa isaa bira qaba.", "tp_empty_note": "Garee fi wantoota kee ofiin dabali.", "tp_sections": "Kutaalee hojichi barbaadu", "tp_sections_note": "Pirojektichi waan barbaadu filadhu. Kan hafe booda dabaluu dandeessa.", "tp_extras_note": "Dabalataa ijaarsa guddaa (durtiin cufame):", "tp_none": "Kutaa yoo xiqqaate tokko filadhu.", "tp_review": "Wantoonni {n} ni dabalamu. 1. Hanga BoQ keessatti galchi. 2. Gatii dabali, ykn gatii wabii fayyadami. 3. Sagantaa uumi: sadarkaan hojii ibsa wanta tokko tokkoon walsimsiifama. Maamilaaf homtu hin ergamu.", "tp_fill_ref": "Gatii duwwaa {n} gatii wabiitiin guuti", "tp_fill_ref_ask": "Gatii duwwaa {n} keessatti gatii wabii kaa'uu? Booda tokko tokkoon jijjiiruu dandeessa.", "tp_ref_note": "Gatii wabii BoQ idilee irraa: {r}. Qajeelfama qofa; hanga akka gatiitti galchitu hin fayyadamu.", "dz_all_title": "Hunda akka gatii BoQ fayyadami", "dz_all_note": "Wanti BoQ hundi gatii xiinxalaa isaa wajjin. Xiinxalli guutuu qofa (oomishni fi gatiin hundi guutame) ni fayyadama; kaan gatii BoQ qabu ni qabatu.", "dz_all_complete": "Xiinxala guutuu", "dz_all_incomplete": "Xiinxalli {n} guutuu miti; hin fayyadamu.", "dz_all_before": "Walitti qabama BoQ amma", "dz_all_after": "Walitti qabama BoQ erga gatii xiinxalaa fayyadamee booda", "dz_all_refresh": "Gatii tarree irraa haaromsi", "dz_all_use": "Gatii xiinxalaa {n} akka gatii BoQ fayyadami", "dz_all_confirm": "Gatii BoQ {n} jijjiirtaa? Walitti qabamni {a} irraa gara {b} deema.", "dz_all_done": "Gatiin BoQ {n} haaromfameera.", "dz_miss_title": "Gatiin hir'ate ({n})", "dz_miss_note": "Gatiin xiinxala kee keessatti duwwaa ta'e. Tokko tuqi, gatii galchi, achiin tarree irraa haaromsi.", "dz_miss_none": "Gatiin hir'ate hin jiru.", "dz_miss_used": "wanta {n} dhaabsisa", "dz_miss_notlib": "tarree gatii keessa hin jiru", "dz_f_transport": "Fe'insa fi geejjiba (% gatii dhiyeessii)", "dz_f_group": "Garee", "dz_f_date": "Guyyaa gatii", "dz_transport_short": "geejjiba", "dz_lib_zone": "Naannoo gatii", "dz_lib_zone_edit": "Naannoo gatii jijjiiri", "about_new_d6": "Tarreeffama gatii fe'insa fi geejjiba (%) waliin, tarreeffama jalqabaa, fi buufata hojii Finance Store galchuu", "dz_starter": "Tarreeffama jalqabaa dabali", "dz_starter_done": "Sararri {n} gatii malee dabalame. Itti fayyadamuuf gatii galchi."});
  Object.assign(am, {"about_new_d7": "የአሮጌ ዋጋ ማስጠንቀቂያ፣ ዋጋ በባለቤት እና መሐንዲሶች ብቻ ይቀየራል፣ እና አንድ የዋጋ ለውጥ ሁሉንም ትንተና ያዘምናል", "dz_stale_after": "ዋጋዎች የሚያረጁት ከ", "dz_months": "ወራት", "dz_off": "ጠፍቷል", "dz_stale_warn": "{n} ዋጋዎች ከ{m} ወራት በላይ ያረጁ ናቸው (⏳)። ከአቅራቢዎች ጋር ያረጋግጡ።", "dz_undated": "{n} ዋጋዎች ገና ቀን የላቸውም።", "dz_price_roles": "ዋጋ መቀየር የሚችሉት ባለቤት፣ አርታኢዎች እና መሐንዲሶች ብቻ ናቸው።", "dz_stale_edit": "የአሮጌ ዋጋ ገደብ ቀይር", "dz_checked_today": "ሁሉንም ዋጋዎች ዛሬ እንደተረጋገጡ ምልክት አድርግ", "dz_checked_confirm": "ዋጋ ባላቸው ሁሉ ላይ የዛሬን ቀን ላስቀምጥ? ካረጋገጡ በኋላ ብቻ ያድርጉ።", "dz_checked_done": "{n} ዋጋዎች ዛሬ እንደተረጋገጡ ተምልክተዋል።", "dz_price_pushed": "ዋጋ በ{n} የትንተና መስመሮች ተቀይሯል ({m} የBoQ ዕቃዎች)። የተተነተኑ ዋጋዎችን እስኪጠቀሙ ድረስ የBoQ ዋጋዎች አይቀየሩም።", "dz_stale_in_an": "{n} የትንተና መስመሮች ({m} የBoQ ዕቃዎች) ከ{k} ወራት በላይ ያረጁ ዋጋዎችን ይጠቀማሉ።", "about_new_d8": "አዲስ ፕሮጀክት ከመደበኛ የሕንፃ BoQ፦ ክፍሎችን ይምረጡ፣ የማጣቀሻ ዋጋ ከባዶ ዋጋ አጠገብ", "tp_in": "አካትት", "tp_out": "ተው", "tp_title": "አዲስ ፕሮጀክት ከአብነት", "tp_start": "ከ ጀምር", "tp_standard": "መደበኛ የሕንፃ BoQ ({n} ዕቃዎች)", "tp_empty": "ባዶ ፕሮጀክት", "tp_standard_note": "ገለጻ፣ መለኪያ እና ቅደም ተከተል እንደ መደበኛ BoQ ({src})። ብዛትና ዋጋ ባዶ ሆነው ይጀምራሉ። እያንዳንዱ ዕቃ ከባዶ ዋጋው አጠገብ የማጣቀሻ ዋጋ ይይዛል።", "tp_empty_note": "የራስዎን ቡድኖችና ዕቃዎች ይጨምሩ።", "tp_sections": "ሥራው የሚፈልጋቸው ክፍሎች", "tp_sections_note": "ፕሮጀክቱ የሚፈልገውን ይምረጡ። የቀረውን በኋላ መጨመር ይችላሉ።", "tp_extras_note": "የትልቅ ሕንፃ ተጨማሪዎች (በነባሪ ጠፍተዋል)፦", "tp_none": "ቢያንስ አንድ ክፍል ይምረጡ።", "tp_review": "{n} ዕቃዎች ይጨመራሉ። 1. ብዛቱን በBoQ ያስገቡ። 2. ዋጋ ይጨምሩ ወይም የማጣቀሻ ዋጋ ይጠቀሙ። 3. መርሐግብር ያውጡ፦ የሥራ መመዘኛዎች ከዕቃው ገለጻ ይመሳሰላሉ። ለደንበኛ ምንም አይላክም።", "tp_fill_ref": "ለ{n} ባዶ ዋጋዎች የማጣቀሻ ዋጋ ተጠቀም", "tp_fill_ref_ask": "በ{n} ባዶ ዋጋዎች የማጣቀሻ ዋጋ ይግባ? ከዚያ በኋላ እያንዳንዱን መቀየር ይችላሉ።", "tp_ref_note": "ከመደበኛ BoQ የማጣቀሻ ዋጋ፦ {r}። መመሪያ ብቻ ነው፤ እንደ ዋጋ እስካላስገቡት አይጠቀምም።", "dz_all_title": "ሁሉንም እንደ BoQ ዋጋ ተጠቀም", "dz_all_note": "እያንዳንዱ የBoQ ዕቃ ከተተነተነው ዋጋ ጋር። የተሟሉ ትንተናዎች (ውጤትና ሁሉም ዋጋ የተሞላ) ብቻ ይጠቀማሉ፤ ሌሎቹ ያላቸውን የBoQ ዋጋ ይይዛሉ።", "dz_all_complete": "የተሟሉ ትንተናዎች", "dz_all_incomplete": "{n} ትንተናዎች ያልተሟሉ ናቸው፤ አይጠቀሙም።", "dz_all_before": "የአሁኑ BoQ ድምር", "dz_all_after": "የተተነተነ ዋጋ ከተጠቀሙ በኋላ BoQ ድምር", "dz_all_refresh": "ዋጋዎችን ከዝርዝሩ አድስ", "dz_all_use": "{n} የተተነተኑ ዋጋዎችን እንደ BoQ ዋጋ ተጠቀም", "dz_all_confirm": "{n} የBoQ ዋጋዎች ይቀየሩ? ድምሩ ከ{a} ወደ {b} ይሄዳል።", "dz_all_done": "{n} የBoQ ዋጋዎች ተዘምነዋል።", "dz_miss_title": "የጎደሉ ዋጋዎች ({n})", "dz_miss_note": "በትንተናዎ ውስጥ ባዶ የሆኑ ዋጋዎች። አንዱን ይንኩ፣ ዋጋ ያስገቡ፣ ከዚያ ከዝርዝሩ ያድሱ።", "dz_miss_none": "የጎደለ ዋጋ የለም።", "dz_miss_used": "{n} ዕቃዎችን ያቆማል", "dz_miss_notlib": "በዋጋ ዝርዝር ውስጥ ገና የለም", "dz_f_transport": "ጭነት እና ትራንስፖርት (% ከአቅርቦት ዋጋ)", "dz_f_group": "ቡድን", "dz_f_date": "የዋጋ ቀን", "dz_transport_short": "ትራንስፖርት", "dz_lib_zone": "የዋጋ ዞን", "dz_lib_zone_edit": "የዋጋ ዞን ቀይር", "about_new_d6": "የዋጋ ዝርዝሮች ከጭነት እና ትራንስፖርት % ጋር፣ መነሻ ዝርዝሮች፣ እና የFinance Store ወጪ ደብተር ማስገባት", "dz_starter": "መነሻ ዝርዝሮችን ጨምር", "dz_starter_done": "{n} መስመሮች ያለ ዋጋ ተጨመሩ። ለመጠቀም ዋጋ ያስገቡ።"});
  var d = window.CB_I18N || (window.CB_I18N = {});
  [['en', en], ['om', om], ['am', am]].forEach(function (x) {
    var t = d[x[0]] || (d[x[0]] = {});
    Object.keys(x[1]).forEach(function (k) { t[k] = x[1][k]; });
  });
})();
