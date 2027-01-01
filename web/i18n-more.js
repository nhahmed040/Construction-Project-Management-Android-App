/* Extra UI text for printing, photos and the bill of quantities. Merged into window.CB_I18N.
   English is the fallback for any missing key.
   Afaan Oromoo and Amharic wording should be reviewed by a native speaker. */
(function () {
  var add = {
    en: {
      print: 'Print / save PDF', print_statement: 'Print project statement', print_failed: 'Could not open the print dialog',
      cert_title: 'Interim Payment Certificate', statement_title: 'Project statement', prepared: 'Prepared on', valuation: 'Valuation',
      prev_certified: 'Previously certified', cum_certified: 'Total certified to date',
      contractor: 'Contractor', consultant: 'Client / Consultant', signature: 'Name, signature and date',
      work_done: 'Work done to date', item_no: 'No.', item_desc: 'Description', unit: 'Unit', qty: 'Qty', rate: 'Rate', amount: 'Amount', done_to_date: 'Done to date',
      boq: 'BoQ', boq_title: 'Bill of quantities', boq_total: 'BoQ total', work_value: 'Value of work done', physical_pct: 'Physical progress',
      boq_vs_contract: 'BoQ minus contract sum', set_contract_from_boq: 'Set contract sum from BoQ',
      edit_item: 'Edit item', import_boq: 'Import BoQ (CSV)', export_boq: 'Export BoQ (CSV)',
      cert_from_progress: 'Create certificate from progress', nothing_to_certify: 'No new work to certify since the last certificate.',
      no_items: 'No BoQ items yet. Tap + to add one, or import a CSV.', boq_import_confirm: 'Add {n} items to this BoQ?',
      over_qty: 'More than the BoQ quantity',
      progress_short: 'Progress', add_boq: 'Add', more_btn: 'More',
      cert_includes: 'This file has {a} take-off lines and {b} bar lines.',
      photos: 'Photos', add_photo: 'Add photo', site_photos: 'Project photos', remove_photo: 'Remove photo',
      confirm_remove_photo: 'Remove this photo?', photo_fail: 'Could not add that photo',
      photo_missing: 'Photo not on this device',
      photos_restored: '{n} photos restored',
    },
    om: {
      print: 'Maxxansi / PDF olkaa\'i', print_statement: 'Ibsa pirojektii maxxansi', print_failed: 'Fuula maxxansuu banuun hin danda\'amne',
      cert_title: 'Ragaa Kaffaltii Yeroo', statement_title: 'Ibsa pirojektii', prepared: 'Guyyaa qophaa\'e', valuation: 'Qabxii hojii',
      prev_certified: 'Kan duraan mirkanaa\'e', cum_certified: 'Waliigala hanga ammaatti mirkanaa\'e',
      contractor: 'Koontiraaktara', consultant: 'Maamila / Gorsaa', signature: 'Maqaa, mallattoo fi guyyaa',
      work_done: 'Hojii hanga ammaatti hojjetame', item_no: 'Lak.', item_desc: 'Ibsa', unit: 'Safartuu', qty: 'Hanga', rate: 'Gatii', amount: 'Waliigala', done_to_date: 'Hanga ammaatti hojjetame',
      boq: 'BoQ', boq_title: 'Tarreeffama hojii fi hanga (BoQ)', boq_total: 'Waliigala BoQ', work_value: 'Gatii hojii hojjetame', physical_pct: 'Adeemsa hojii',
      boq_vs_contract: 'BoQ hir\'ifame waliigala koontiraata', set_contract_from_boq: 'Waliigala koontiraata BoQ irraa kaa\'i',
      edit_item: 'Wanta sirreessi', import_boq: 'BoQ galchi (CSV)', export_boq: 'BoQ baasi (CSV)',
      cert_from_progress: 'Adeemsa irraa ragaa uumi', nothing_to_certify: 'Ragaa darbe booda hojiin haaraan mirkaneeffamu hin jiru.',
      no_items: 'Wanti BoQ hin jiru. Dabaluuf + tuqi yookaan CSV galchi.', boq_import_confirm: 'Wanta {n} BoQ kanatti dabaluu?',
      over_qty: 'Hanga BoQ caalee jira',
      progress_short: 'Guddina', add_boq: 'Dabali', more_btn: 'Kan biraa',
      cert_includes: 'Faayilii kun sarara safartuu {a} fi sarara sibiilaa {b} qaba.',
      photos: 'Suuraalee', add_photo: 'Suura dabali', site_photos: 'Suuraalee pirojektii', remove_photo: 'Suura balleessi',
      confirm_remove_photo: 'Suura kana balleessuu?', photo_fail: 'Suura sana dabaluun hin danda\'amne',
      photo_missing: 'Suurri meeshaa kana irra hin jiru',
      photos_restored: 'Suuraan {n} deebi\'eera',
    },
    am: {
      print: 'አትም / PDF አስቀምጥ', print_statement: 'የፕሮጀክት መግለጫ አትም', print_failed: 'የማተሚያ መስኮቱን መክፈት አልተቻለም',
      cert_title: 'ጊዜያዊ የክፍያ ሰርተፊኬት', statement_title: 'የፕሮጀክት መግለጫ', prepared: 'የተዘጋጀበት ቀን', valuation: 'የሥራ ግምት',
      prev_certified: 'ከዚህ በፊት የተረጋገጠ', cum_certified: 'እስካሁን የተረጋገጠ ጠቅላላ',
      contractor: 'ኮንትራክተር', consultant: 'ደንበኛ / አማካሪ', signature: 'ስም፣ ፊርማና ቀን',
      work_done: 'እስካሁን የተሠራ ሥራ', item_no: 'ቁ.', item_desc: 'መግለጫ', unit: 'መለኪያ', qty: 'መጠን', rate: 'ነጠላ ዋጋ', amount: 'ድምር', done_to_date: 'እስካሁን የተሠራ',
      boq: 'BoQ', boq_title: 'የሥራና የብዛት ዝርዝር (BoQ)', boq_total: 'የBoQ ድምር', work_value: 'የተሠራ ሥራ ዋጋ', physical_pct: 'የሥራ ሂደት',
      boq_vs_contract: 'BoQ ሲቀነስ የውል ድምር', set_contract_from_boq: 'የውል ድምርን ከBoQ አድርግ',
      edit_item: 'ዝርዝር አርም', import_boq: 'BoQ አስገባ (CSV)', export_boq: 'BoQ ላክ (CSV)',
      cert_from_progress: 'ከሂደቱ ሰርተፊኬት ፍጠር', nothing_to_certify: 'ከመጨረሻው ሰርተፊኬት ወዲህ የሚረጋገጥ አዲስ ሥራ የለም።',
      no_items: 'ገና የBoQ ዝርዝር የለም። ለመጨመር + ይንኩ ወይም CSV ያስገቡ።', boq_import_confirm: '{n} ዝርዝሮች ወደዚህ BoQ ይጨመሩ?',
      over_qty: 'ከBoQ መጠን በላይ ነው',
      progress_short: 'ሂደት', add_boq: 'ጨምር', more_btn: 'ተጨማሪ',
      cert_includes: 'ይህ ፋይል {a} የመለኪያ መስመሮች እና {b} የብረት መስመሮች አሉት።',
      photos: 'ፎቶዎች', add_photo: 'ፎቶ ጨምር', site_photos: 'የፕሮጀክት ፎቶዎች', remove_photo: 'ፎቶ አስወግድ',
      confirm_remove_photo: 'ይህ ፎቶ ይወገድ?', photo_fail: 'ያንን ፎቶ መጨመር አልተቻለም',
      photo_missing: 'ፎቶው በዚህ መሣሪያ ላይ የለም',
      photos_restored: '{n} ፎቶዎች ተመልሰዋል',
    }
  };
  var cal = {
    en: { calendar: 'Calendar', cal_gregorian: 'Gregorian', cal_ethiopian: 'Ethiopian (E.C.)', day: 'Day', month: 'Month', year: 'Year',
          },
    om: { calendar: 'Kaaleendarii', cal_gregorian: 'Gregorian', cal_ethiopian: 'Itiyoophiyaa (E.C.)', day: 'Guyyaa', month: 'Ji\'a', year: 'Waggaa',
          },
    am: { calendar: 'ቀን መቁጠሪያ', cal_gregorian: 'ግሪጎሪያን', cal_ethiopian: 'ኢትዮጵያዊ (ዓ.ም.)', day: 'ቀን', month: 'ወር', year: 'ዓመት',
          }
  };
  Object.keys(cal).forEach(function (l) { Object.keys(cal[l]).forEach(function (k) { add[l][k] = cal[l][k]; }); });
  var share = {
    en: { today: 'Today', about: 'About', app_version: 'Version', created_by: 'Created by', continue_google: 'Continue with Google', or_email: 'or use email and password', google_failed: 'Google sign-in failed ({c})', google_no_account: 'No Google account on this phone. Add one in Android Settings → Accounts.', advanced: 'Advanced (change Firebase project)', full_name: 'Full name', phone: 'Phone number', company: 'Company / organization', job_role: 'Role / job title', confirm_password: 'Confirm password', pw_mismatch: 'The two passwords are not the same', need_name: 'Please enter your full name', my_profile: 'My profile', profile_saved: 'Profile saved', complete_profile: 'Please add your name so partners can see who you are.', about_you: 'About you (shown to people you share books with)', share_with: 'Share this book', db_url: 'Database URL', api_key: 'Web API key', email: 'Email', password: 'Password (6+ characters)', sign_in: 'Sign in', sign_up: 'Create account', sign_out: 'Sign out', cloud_backup_now: 'Back up now', cloud_restore: 'Restore from online backup', cloud_backup_done: 'Backed up online', cloud_no_backup: 'No online backup found', cloud_last_backup: 'Last online backup: {t}', bad_db_url: 'That is not a Firebase database URL', need_config: 'Enter the database URL and Web API key first', need_signin: 'Sign in first', sharing_on: 'This book is shared online ({r})', role_owner: 'Owner', role_edit: 'Can edit', role_view: 'View only', copy: 'Copy', copied: 'Copied', members: 'People with access', remove: 'Remove', join_ph: 'Paste invite code', join: 'Join', joined: 'Joined “{n}”', bad_code: 'That invite code is not valid', already_joined: 'You already joined this book', sync_now: 'Sync now', last_sync: 'Last sync: {t}', never: 'never', synced: 'Synced', sync_gone: '“{n}” is no longer shared. It is now only on this phone.', err_network: 'No internet connection', err_permission: 'Not allowed (check your role, invite code and the database rules)', err_exists: 'That email already has an account. Use Sign in', err_login: 'Wrong email or password', err_weak: 'Password must be at least 6 characters', err_email: 'Check the email address', err_provider: 'Turn on Email/Password sign-in in Firebase (see README)', err_many: 'Too many attempts. Try again later', err_key: 'The Web API key is not valid', err_generic: 'Online action failed ({c})', },
    om: { today: 'Har\'a', about: 'Waa\'ee', app_version: 'Gosa', created_by: 'Kan hojjete' }, am: { today: 'ዛሬ', about: 'ስለ መተግበሪያው', app_version: 'ስሪት', created_by: 'የፈጠረው' }
  };
  Object.keys(share).forEach(function (l) { Object.keys(share[l]).forEach(function (k) { add[l][k] = share[l][k]; }); });
  add.en.save_failed = 'NOT SAVED: the storage is full. Your last changes will be lost when the app closes. Make a backup now, then delete old projects, restore points or items in Recently deleted.';
  add.om.save_failed = "HIN OLKAA'AMNE: kuusaan guuteera. Yoo appiin cufame jijjiiramni dhumaa ni bada. Amma backup godhi, sana booda pirojektoota moofaa ykn qabxiiwwan deebisuu haqi.";
  add.am.save_failed = 'አልተቀመጠም፦ ማከማቻው ሞልቷል። መተግበሪያው ሲዘጋ የመጨረሻ ለውጦችዎ ይጠፋሉ። አሁን ምትኬ ያስቀምጡ፣ ከዚያ የቆዩ ፕሮጀክቶችን ወይም የመመለሻ ነጥቦችን ይሰርዙ።';
  Object.keys(add).forEach(function (lang) {
    var d = window.CB_I18N[lang] || (window.CB_I18N[lang] = {});
    Object.keys(add[lang]).forEach(function (k) { d[k] = add[lang][k]; });
  });
})();
