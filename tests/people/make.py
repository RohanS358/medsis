"""Fifty invented papers for five invented people. Run: python3 tests/people/make.py   (needs google-chrome, pdftoppm, Pillow)
What each person's papers should lead to is in README.md. Nobody here is real, and neither is any clinic."""
import random, subprocess, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
STYLE = {
    'plain': 'body{font:10.5pt "Liberation Sans"} h1{font-size:17pt} h2{font-size:12.5pt;margin:14px 0 4px}',
    'letter': 'body{font:11pt/1.45 "Liberation Serif"} h1{font-size:15pt;font-weight:normal;border-bottom:1px solid #000} h2{font-size:11.5pt;font-style:italic;margin:12px 0 2px} td,th{border:0;border-bottom:1px solid #999}',
    'lab': 'body{font:9.5pt "DejaVu Sans"} .org{background:#0b5a6b;color:#fff;padding:10px;font-size:15pt} h1{font-size:12pt;text-align:center;letter-spacing:2px} h2{font-size:10.5pt;background:#e3eff1;padding:3px 6px} td,th{border:0;border-bottom:1px dotted #888}',
    'dots': 'body{font:10pt/1.3 "Liberation Mono"} h1,h2,.org{font-size:10pt;margin:10px 0 2px} td,th{border:0;padding:1px 14px 1px 0} th{border-bottom:1px dashed #000}',
    'form': 'body{font:10pt "Liberation Sans Narrow"} main{border:2px solid #333;padding:14px} h1{font-size:14pt;text-align:center;background:#333;color:#fff;padding:5px} h2{font-size:11pt;border-top:1px solid #333;padding-top:6px} .kv span{border:1px solid #777;padding:4px}',
    'rose': 'body{font:10.5pt "Noto Sans","DejaVu Sans"} .org{color:#a1335d;font-size:18pt} h1{font-size:13pt;color:#a1335d} h2{font-size:11.5pt;color:#a1335d;border-left:4px solid #a1335d;padding-left:7px}',
    'hand': '@page{size:148mm 210mm;margin:12mm} body{font:19pt/1.35 "Z003","TeX Gyre Chorus",cursive;color:#1b2f86} .org,h1{font:bold 12pt "Liberation Sans";color:#333;text-align:center;margin:2px} h2{font-size:19pt;margin:6px 0 0;text-decoration:underline}',
    'slip': '@page{size:90mm 150mm;margin:6mm} body{font:9.5pt/1.35 "Liberation Mono"} h1,h2,.org{font-size:10pt;text-align:center;margin:3px} td,th{border:0;padding:1px 4px 1px 0;font-size:8.5pt}',
    'phone': '@page{size:95mm 190mm;margin:0} body{font:11pt "Noto Sans","DejaVu Sans";background:#eef1f5;padding:12px;height:180mm} .org{background:#334;color:#fff;padding:10px;margin:-12px -12px 10px} h1{font-size:14pt} main p,main table{background:#fff;padding:8px;border-radius:8px;width:100%}',
}
BASE = '@page{size:A4;margin:17mm} *{box-sizing:border-box;-webkit-print-color-adjust:exact} body{margin:0;color:#111} .org{font-weight:bold} .sub{font-size:8.5pt;color:#555} h1{margin:6px 0 10px} p{margin:4px 0} ul,ol{margin:4px 0;padding-left:20px} table{border-collapse:collapse;margin:6px 0 10px;min-width:70%} td,th{border:1px solid #999;padding:4px 9px;text-align:left;vertical-align:top} .kv{display:grid;grid-template-columns:1fr 1fr;gap:3px 26px;margin:6px 0 10px} .cols{columns:2;column-gap:30px} .box{padding:7px 10px;margin:8px 0;border-radius:4px} .sign{margin-top:26px}'

# ---------- small pieces ----------
def table(head, *rows): return '<table>' + ('<tr>' + ''.join(f'<th>{h}</th>' for h in head.split('|')) + '</tr>' if head else '') + ''.join('<tr>' + ''.join(f'<td>{c.strip()}</td>' for c in r.split('|')) + '</tr>' for r in rows) + '</table>'
def kv(*x): return '<div class=kv>' + ''.join(f'<span>{i}</span>' for i in x) + '</div>'
def p(*x): return ''.join(f'<p>{i}</p>' for i in x)
def ul(*x): return '<ul>' + ''.join(f'<li>{i}</li>' for i in x) + '</ul>'
def ol(*x): return p(*[f'{n}. {i}' for n, i in enumerate(x, 1)])
def h(t, *body): return f'<h2>{t}</h2>' + ''.join(body)
def box(colour, *body): return f'<div class=box style="background:{colour}">{"".join(body)}</div>'
def sign(t): return f'<p class=sign>{t}</p>'

PAPERS = []  # (person, file name, style, how: pdf | photo | scan, html)
def paper(who, name, style, org, title, *body, how='pdf', sub=''):
    top = (f'<div class=org>{org}</div>' if org else '') + (f'<div class=sub>{sub}</div>' if sub else '') + (f'<h1>{title}</h1>' if title else '')
    PAPERS.append((who, name, style, how, f'<!doctype html><meta charset=utf-8><title>Invented test paper</title><style>{BASE}{STYLE[style]}</style><main>{top}{"".join(body)}</main>'))

# ---------- 1. Sita, 28: first pregnancy, thyroid, diabetes of pregnancy, low mood after the birth ----------
W = 'sita_pregnancy'
paper(W, '01_booking_card_2026-02-20', 'form', 'Marigold Women\'s Clinic (invented), Pokhara', 'ANTENATAL BOOKING CARD',
  kv('Patient Name: Sita Example', 'Age: 28 yrs', 'Visit Date: 20/02/2026', 'Card no: MW-2291', 'LMP: 05/01/2026', 'EDD: 12/10/2026', 'Gravida 1, Para 0', 'Height: 154 cm'),
  h('EXAMINATION', p('BP: 108/68 mmHg', 'Weight: 52 kg', 'Pulse 82 per minute')), h('ALLERGIES', p('None known')),
  h('FAMILY HISTORY', p('Mother has type 2 diabetes. Elder sister takes a thyroid tablet.')),
  h('PLAN', ul('Booking blood tests this week.', 'Folic acid 400 mcg every day until 12 weeks.', 'Dating scan at 12 weeks.', 'Avoid raw meat, alcohol and tobacco.')), sign('Dr. P. Pretend, Obstetrics'))
paper(W, '02_booking_bloods_2026-02-22', 'lab', 'Lakeside Pretend Diagnostics', 'LABORATORY REPORT',
  kv('Patient Name: Sita Example', 'Age/Sex: 28 Y / F', 'Reported on: 22 Feb 2026', 'Ref. by: Dr. P. Pretend'),
  h('HAEMATOLOGY', table('Test|Result|Unit|Reference Range', 'Haemoglobin|10.4 L|g/dL|11.0 - 15.0', 'MCV|74 L|fL|80 - 96', 'Platelet count|238|10^9/L|150 - 400', 'Ferritin|9 L|ng/mL|15 - 150')),
  h('THYROID', table('Test|Result|Unit|Reference Range', 'TSH|6.8 H|mIU/L|0.1 - 4.0', 'Free T4|0.9|ng/dL|0.8 - 1.7')),
  h('BLOOD GROUP AND SCREENING', table('Test|Result', 'Blood group|B Rh NEGATIVE', 'Antibody screen|Negative', 'HIV 1 and 2|Non-reactive', 'HBsAg|Non-reactive', 'VDRL|Non-reactive')))
paper(W, '03_handwritten_prescription_2026-02-27', 'hand', "Marigold Women's Clinic", '',
  p('Sita Example, 28 F &nbsp; &nbsp; 27/2/2026', '7 weeks pregnant'), h('Rx'), ol('Tab. Levothyroxine 50 mcg OD empty stomach', 'Tab. Ferrous sulphate 200 mg BD', 'Tab. Folic acid 400 mcg OD'), p('Keep iron and thyroid tablet 4 hours apart!', 'TSH again in 4 weeks'), sign('P. Pretend'), how='photo')
paper(W, '04_dating_scan_2026-03-30', 'letter', 'Phewa Example Imaging', 'Obstetric ultrasound report',
  p('Name: Sita Example', 'Date: 30 March 2026'), p('Single live intrauterine pregnancy. Crown-rump length 54 mm, which corresponds to 12 weeks 0 days. Fetal heart activity seen, 158 beats per minute. Nuchal translucency 1.3 mm. The due date of 12 October 2026 is unchanged.', 'Both ovaries appear normal. No fluid collection seen.'), h('Impression', p('Normal early pregnancy scan at 12 weeks.')), sign('Dr. R. Madeup, Radiology'))
paper(W, '05_anomaly_scan_short_2026-05-25', 'plain', '', 'Scan summary', p('Sita Example', '25 May 2026', '20 weeks. Growth normal. No abnormality seen. Placenta low, 14 mm from the cervix. Rescan at 32 weeks.'))
paper(W, '06_glucose_tolerance_test_2026-06-29', 'dots', 'LAKESIDE PRETEND DIAGNOSTICS', 'TEST REPORT',
  p('Name: Sita Example', 'Reported on: 29-Jun-2026', 'Sample: 75 g oral glucose tolerance test, 25 weeks'),
  h('BIOCHEMISTRY', table('Investigation|Value|Units|Ref. Range', 'Glucose, fasting|5.4 H|mmol/L|&lt; 5.1', 'Glucose, 1 hour|10.6 H|mmol/L|&lt; 10.0', 'Glucose, 2 hours|8.9 H|mmol/L|&lt; 8.5', 'TSH|4.4 H|mIU/L|0.2 - 3.0', 'Haemoglobin|10.9 L|g/dL|11.0 - 15.0')), p('*** END OF REPORT ***'))
paper(W, '07_diabetes_in_pregnancy_visit_2026-07-20', 'rose', 'Marigold Women\'s Clinic', 'Visit note',
  p('Patient: Sita Example', 'Date: 2026-07-20', '28 weeks today.'), h('Assessment', p('Diabetes of pregnancy. Two weeks of diet changes were not enough: fasting readings are still 5.6 to 6.1 mmol/L.', 'Thyroid tablet needs a higher dose.')),
  h('Medicines', table('Medicine|Dose|How often|Notes', 'Metformin|500 mg|Twice daily|With breakfast and dinner', 'Levothyroxine|75 mcg|Once daily|Was 50 mcg. Empty stomach', 'Ferrous sulphate|200 mg|Twice daily|Not with the thyroid tablet')),
  h('Given today', p('Anti-D injection, because the blood group is Rh negative.')), h('Vitals', p('BP 116/74 mmHg, weight 61 kg.')),
  h('Advice', ul('Check sugar four times a day: fasting, and one hour after each meal.', 'Walk for 15 minutes after meals.', 'Come the same day if the baby moves less, or for bleeding, bad headache or blurred vision.')), h('Follow-up', p('Next visit: 3 August 2026')), sign('Dr. P. Pretend'))
paper(W, '08_home_sugar_diary_no_year', 'hand', '', '', h('Sugar diary, Sita'),
  table('day|fasting|after food', 'Mon 10|5.2|7.1', 'Tue 11|5.0|7.9 (rice)', 'Wed 12|5.5|6.8', 'Thu 13|forgot|7.4', 'Fri 14|4.9|8.3 momo!', 'Sat 15|5.1|6.9'), p('ask dr about Thursday nights, dizzy'), how='photo')
paper(W, '09_delivery_discharge_2026-10-07', 'form', 'Annapurna Pretend Hospital, Maternity', 'DISCHARGE SUMMARY',
  kv('Patient Name: Sita Example', 'Hospital No: 88-1042', 'Admitted on: 04/10/2026', 'Discharged on: 07/10/2026', 'Ward: Maternity', 'Consultant: Dr. S. Fictional'),
  h('DIAGNOSIS', p('Emergency caesarean section at 38 weeks 6 days for slow progress and fetal distress. Diabetes of pregnancy.')),
  h('BABY', p('Girl, 3.1 kg, born 04/10/2026 at 03:42. Blood group B Rh positive. Breastfeeding.')),
  h('HOSPITAL COURSE', p('Blood loss 700 mL. Haemoglobin 9.1 g/dL on day 1. Second anti-D injection given on 05/10/2026.')),
  h('MEDICATION ON DISCHARGE', ol('Tab. Paracetamol 1000 mg QID x 5 days', 'Tab. Ibuprofen 400 mg TDS x 5 days', 'Tab. Levothyroxine 50 mcg OD', 'Tab. Ferrous sulphate 200 mg BD x 3 months')),
  h('ADVICE', p('Metformin stopped after delivery.', 'Repeat glucose tolerance test 6 weeks after birth.', 'Come back at once for fever, heavy bleeding, a swollen painful leg, or if the wound opens.')), sign('Dr. S. Fictional'))
paper(W, '10_six_week_check_2026-11-16', 'letter', 'Marigold Women\'s Clinic', 'Postnatal visit note',
  p('Name: Sita Example', 'Date: 16 November 2026'), p('Six weeks after caesarean. Wound healed. Baby feeding well. Sleeps about four hours a night, cries most days and has lost interest in things she liked. No thoughts of harming herself or the baby. Edinburgh score 14 out of 30.'),
  h('Results', table('Test|Result|Unit', 'Glucose, fasting|4.8|mmol/L', 'Glucose, 2 hours|6.9|mmol/L', 'Haemoglobin|11.6|g/dL', 'TSH|2.1|mIU/L')),
  h('Impression', p('Diabetes of pregnancy has gone. Probable postnatal depression.')), h('Plan', p('Referred to the counsellor, first session this week. Husband and mother to take one night feed.', 'Yearly blood sugar test for life.', 'Next appointment: 30 November 2026.')), sign('Dr. P. Pretend'))

# ---------- 2. Bikram, 72: heart failure, irregular heartbeat, kidneys, many medicines, papers that disagree ----------
W = 'bikram_heart_kidney'
paper(W, '01_echo_2025-11-18', 'lab', 'Everest Pretend Heart Centre', 'ECHOCARDIOGRAPHY REPORT',
  kv('Patient Name: Bikram Example', 'Age/Sex: 72 Y / M', 'Report Date: 18 Nov 2025', 'Ref. by: Dr. K. Notreal'),
  h('MEASUREMENTS', table('Parameter|Value|Normal', 'LV ejection fraction|35 %|55 - 70 %', 'LV end-diastolic size|62 mm|42 - 58 mm', 'Left atrium|48 mm|30 - 40 mm', 'Estimated PA pressure|44 mmHg|&lt; 35 mmHg')),
  h('IMPRESSION', p('Enlarged left ventricle with weak pumping. Moderate leak of the mitral valve. Rhythm is atrial fibrillation. No clot seen.')))
paper(W, '02_heart_clinic_letter_2025-11-20', 'letter', 'Everest Pretend Heart Centre', 'Consultation letter',
  p('20 November 2025'), p('Patient: Bikram Example (MRN H-5507), 72 years'), p('Dear colleague,', 'Thank you for sending this retired bus driver, who has had swollen ankles and breathlessness on one flight of stairs for two months. He sleeps on three pillows. He stopped smoking in 2009.'),
  h('Examination', p('BP 148/86 mmHg, weight 66 kg. Pulse 112, irregular. Swelling to mid-shin.')), h('Diagnosis', p('Heart failure with weak pumping. Atrial fibrillation. High blood pressure.')), h('Allergies', p('None known.')),
  h('Medicines', table('Medicine|Dose|How often|Notes', 'Furosemide|40 mg|Once daily|Morning', 'Bisoprolol|2.5 mg|Once daily|Morning', 'Ramipril|2.5 mg|Once daily|Night', 'Warfarin|3 mg|Once daily|6 pm, same time every day')),
  h('Plan', p('INR target 2.0 to 3.0, first check in two weeks. Weigh every morning and phone if up by 2 kg in 3 days. Kidney test in three months.')), sign('Dr. K. Notreal, Cardiology'))
paper(W, '03_inr_slip_2025-12-04', 'slip', 'WARFARIN CLINIC', '', p('Bikram Example', '04 Dec 2025', '-' * 26, 'INR ........ 1.7', 'Target ..... 2.0 - 3.0', 'Dose now ... 4 mg daily', 'Next INR ... 18 Dec 2025'), how='photo')
paper(W, '04_blood_tests_2026-02-12', 'dots', 'KATHMANDU EXAMPLE LAB PVT LTD', 'LAB REPORT',
  p('NAME: BIKRAM EXAMPLE', 'REPORTED ON: 12/02/2026', 'REF: DR NOTREAL'), h('RENAL PROFILE', table('Test|Result|Unit|Reference', 'Urea|68 H|mg/dL|15 - 45', 'Creatinine|1.9 H|mg/dL|0.7 - 1.3', 'eGFR|37 L|mL/min/1.73 m2|&gt; 60', 'Sodium|134 L|mmol/L|135 - 145', 'Potassium|5.6 H|mmol/L|3.5 - 5.1')),
  h('OTHERS', table('Test|Result|Unit|Reference', 'Hemoglobin|11.2 L|g/dL|13.0 - 17.0', 'NT-proBNP|2840 H|pg/mL|&lt; 125', 'INR|2.4||2.0 - 3.0')))
paper(W, '05_phone_call_note_2026-02-13', 'plain', '', 'Telephone consultation', p('Patient: Bikram Example', 'Date: 13 Feb 2026', 'Called about yesterday\'s blood test. Potassium 5.6, too high. Also has a dry cough since December.'), h('Plan', p('Stop Ramipril.', 'Avoid salt substitutes and fruit juice.', 'Repeat potassium in one week.')), sign('Dr. K. Notreal'))
paper(W, '06_nosebleed_discharge_2026-04-24', 'plain', 'Bagmati Pretend Hospital', 'Discharge summary',
  p('Date: 2026-04-24', 'Patient: Bikram Example Age: 72 Sex: M Patient no: BP-7719', 'Admitted 2026-04-22. Discharged 2026-04-24. Ward: Emergency and General Medicine.'),
  h('Diagnosis', p('Heavy nosebleed because warfarin was working too strongly.')), h('Allergies', p('None known.')),
  h('Hospital stay', p('He had bought diclofenac tablets for knee pain and clarithromycin for a cough from a shop, and took both for six days with warfarin. INR on arrival was 6.2. The nose was packed and vitamin K was given. No blood transfusion was needed.'),
    table('Measurement|On admission|At discharge', 'Blood pressure|162/94 mmHg|138/80 mmHg', 'Haemoglobin|10.1 g/dL|9.8 g/dL', 'INR|6.2 (H)|2.1', 'Creatinine|2.3 mg/dL|2.0 mg/dL')),
  h('Medication on admission', p('Furosemide 40 mg once daily, bisoprolol 2.5 mg once daily, ramipril 2.5 mg once daily, warfarin 4 mg once daily.', 'List given by his son from memory.')),
  h('Medicine changes', p('Warfarin reduced to 3 mg once daily.', 'Continue all other regular medicines.')), h('Advice at home', ul('Never take painkillers such as diclofenac or ibuprofen. Paracetamol is safer.', 'Tell every pharmacy that you take warfarin.')),
  h('Come back urgently if', p('A nosebleed lasts more than 15 minutes, stools turn black, or you hit your head.')), sign('Discharged by: Dr. L. Imaginary, Emergency Medicine'))
paper(W, '07_pharmacy_receipt_2026-05-06', 'slip', 'CORNER PHARMACY (INVENTED)', '', p('Bill 20418 &nbsp; 06-05-2026', 'Customer: B. Example'), table('Item|Qty|Rs', 'Furosemide 40|30|90', 'Bisoprolol 2.5|30|210', 'Warfarin 1mg|90|360', 'Paracetamol 500|20|40', 'Knee cap L|1|450'), p('TOTAL Rs 1150', 'Goods once sold not returned'), how='photo')
paper(W, '08_kidney_clinic_letter_2026-07-15', 'letter', 'Valley Pretend Kidney Unit', 'Clinic letter',
  p('Patient: Bikram Example, 72 M', 'July 15, 2026'), p('Seen with his daughter. Creatinine has moved from 1.9 to 2.0 mg/dL over five months. The kidneys are affected by the heart, by age and by years of high blood pressure. The scan shows both kidneys a little small, with no blockage.', 'He passes urine three times at night. He does not add salt, but eats pickles daily, which contain a lot of it.'),
  h('Results', table('Test|Result|Unit|Normal range', 'Creatinine|2.0 H|mg/dL|0.7 - 1.3', 'eGFR|35 L|mL/min/1.73 m2|above 60', 'Potassium|4.9|mmol/L|3.5 - 5.1', 'Urine albumin/creatinine|212 H|mg/g|below 30')), h('Vitals', p('BP 142/82 mmHg, weight 63 kg.')),
  h('Diagnosis', p('Chronic kidney disease, stage 3b.')), h('Treatment', ol('Tab. Dapagliflozin 10 mg OD morning')),
  h('Advice', p('Stop dapagliflozin for a few days if vomiting, or if not eating and drinking, and phone us.', 'No diclofenac or ibuprofen.', 'Less pickle, papad and instant noodles.')), h('Follow up', p('Follow up on: 20 January 2027')), sign('Dr. N. Unreal, Nephrology'))
paper(W, '09_chest_xray_scanned_2026-09-30', 'letter', 'Bagmati Pretend Hospital, Radiology', 'Chest X-ray report', p('Bikram Example, 72 M', '30/09/2026'), p('Large heart. Small amount of fluid at the base of both lungs. No pneumonia. Compared with April, slightly more fluid.'), sign('Dr. T. Inventado'), how='scan')
paper(W, '10_heart_review_2026-12-09', 'rose', 'Everest Pretend Heart Centre', 'Outpatient visit note',
  kv('Patient: Bikram Example', 'Date: 9 Dec 2026'), h('Findings', p('BP 124/72 mmHg, weight 58 kg.', 'Breathless on two flights of stairs, better than last year. No ankle swelling. Appetite poor, clothes loose.')),
  h('Assessment', p('Heart failure is steadier. INR was in range at only 4 of the last 11 checks, so warfarin is not a good fit any more.', 'Weight down 8 kg in a year, more than fluid explains.')),
  h('Medicine changes', p('Warfarin stopped.', 'Bisoprolol increased to 5 mg once daily, morning.', 'Continue furosemide and dapagliflozin.')), h('Medicines', table('Medicine|Dose|How often|Notes', 'Apixaban|2.5 mg|Twice daily|Start only when INR is below 2. Low dose because of weight and kidneys')),
  h('Plan', p('Blood count, thyroid and albumin for the weight loss. Dietitian visit.', 'Next appointment: 10 March 2027')), sign('Dr. K. Notreal, Cardiology'))

# ---------- 3. Aarav, 7: a child with asthma and a peanut allergy, papers kept by a parent ----------
W = 'aarav_child_asthma'
paper(W, '01_vaccination_card_2025-09-14', 'form', 'Little Steps Pretend Child Clinic', 'IMMUNISATION RECORD', kv("Child's name: Aarav Example", 'Date of birth: 03/11/2018', 'Date: 14/09/2025', 'Sex: M'),
  table('Vaccine|Given on|Next due', 'BCG|2018-11-05|', 'Pentavalent 1, 2, 3|2018-12-15, 2019-01-12, 2019-02-09|', 'Polio 1, 2, 3|2018-12-15, 2019-01-12, 2019-02-09|', 'Pneumococcal 1, 2, 3|2018-12-15, 2019-01-12, 2019-08-05|', 'Measles-rubella 1, 2|2019-08-05, 2020-02-10|', 'Japanese encephalitis|2019-11-10|', 'Influenza|2025-09-14|September 2026'), p('Typhoid: card lost, parent not sure.'))
paper(W, '02_wheeze_visit_2026-01-17', 'plain', 'Little Steps Pretend Child Clinic', 'Visit note', p('Patient: Aarav Example', 'Date: 2026-01-17', '7 years, brought by mother. Third time wheezing this winter. Coughs at night. Wakes twice a week. Father smokes on the balcony.'),
  h('Examination', p('Weight 21 kg. Temperature 37.2 C. Oxygen 95 % on room air. Wheeze on both sides.')), h('Diagnosis', p('Asthma, moderate attack. Better after two rounds of salbutamol.')),
  h('Medicines', table('Medicine|Dose|How often|Notes', 'Salbutamol inhaler|100 mcg|2 puffs when needed|Always through the spacer', 'Prednisolone|20 mg|Once daily|For 3 days, then stop')), h('Follow-up', p('Follow up on: 24 January 2026')), sign('Dr. M. Makebelieve, Child health'))
paper(W, '03_allergy_skin_test_2026-03-02', 'lab', 'Pretend Allergy and Chest Centre', 'SKIN PRICK TEST REPORT', kv('Patient Name: Aarav Example', 'Report Date: 02 Mar 2026'),
  table('Allergen|Wheal (mm)|Reading', 'Peanut|9|POSITIVE', 'House dust mite|6|POSITIVE', 'Cat hair|1|Negative', 'Egg white|0|Negative', 'Cow milk|0|Negative', 'Histamine (control)|5|Valid', 'Saline (control)|0|Valid'), h('COMMENT', p('A wheal of 3 mm or more counts as positive. A positive test must be read together with what happens in real life.')), h('ALLERGIES', p('Peanut (hives and vomiting after a peanut sweet), house dust mite')))
paper(W, '04_asthma_action_plan', 'rose', '', 'My Asthma Plan', p('Name: Aarav Example &nbsp; &nbsp; My best peak flow: 210'),
  box('#cfeecb', '<b>GREEN: I am well</b>', p('No cough, I can run and play. Peak flow above 170.', 'Budesonide inhaler 100 mcg, 2 puffs morning and night, every day, even when well. Rinse mouth after.')),
  box('#ffe9b0', '<b>YELLOW: I am getting worse</b>', p('Cough, wheeze or waking at night. Peak flow 105 to 170.', 'Salbutamol 2 to 4 puffs with spacer, up to every 4 hours. See the clinic if this goes on for 24 hours.')),
  box('#ffc9c4', '<b>RED: Emergency</b>', p('Hard to breathe or talk, lips blue, or peak flow under 105.', 'Salbutamol 10 puffs with spacer, one at a time. Call an ambulance. Repeat after 10 minutes if no better.')))
paper(W, '05_school_nurse_note', 'hand', 'Sunrise Example School', '', p('Dear parents,', 'Aarav coughed a lot in PE today and used the blue inhaler (2 puffs) at 11.20. Fine after 10 min.', 'His inhaler is nearly EMPTY. Please send a new one.', 'Also no spacer in his bag.'), sign('School nurse, Tuesday'), how='photo')
paper(W, '06_emergency_allergic_reaction_2026-05-30', 'form', 'Valley Pretend Hospital', 'EMERGENCY DEPARTMENT DISCHARGE SUMMARY', kv('Patient Name: Aarav Example', 'Age/Sex: 7 Y / M', 'Visit Date: 30/05/2026', 'Time in: 16:05'),
  h('PRESENTING COMPLAINT', p('Ate a biscuit at a birthday party. Within 10 minutes: hives, swollen lips, vomiting, noisy breathing.')), h('VITALS', p('Weight: 22 kg', 'Pulse 148, oxygen 91 %, BP 84/50 mmHg')), h('DIAGNOSIS', p('Anaphylaxis. Peanut.')),
  h('TREATMENT GIVEN IN HOSPITAL', p('Adrenaline 0.2 mg into the thigh at 16:08, repeated at 16:14. Oxygen, salbutamol through a mask, fluids by drip. Watched for 8 hours.')),
  h('MEDICATION ON DISCHARGE', ol('Syp. Cetirizine 5 mg OD x 3 days', 'Tab. Prednisolone 20 mg OD x 3 days')), h('ADVICE', ul('Strictly no peanuts. Read every label.', 'Get two adrenaline pens: one for home, one for school.', 'After using a pen always call an ambulance, even if better.')), sign('Dr. J. Fabricated'))
paper(W, '07_adrenaline_pen_prescription_2026-06-05', 'plain', 'Pretend Allergy and Chest Centre', 'Prescription', p('Patient: Aarav Example', 'Date: 5 June 2026', 'Weight 22 kg'), h('Allergy', p('Peanut (anaphylaxis)')), h('Rx', ol('Adrenaline auto-injector 0.15 mg, into the outer thigh in an emergency. Supply 2.', 'Budesonide inhaler 100 mcg, 2 puffs BD with spacer', 'Salbutamol inhaler 100 mcg, 2 puffs SOS')), p('Pens expire: check the date every 6 months.'), sign('Dr. H. Nonesuch'))
paper(W, '08_ear_infection_2026-08-19', 'dots', '', 'OPD SLIP', p('NAME: AARAV EXAMPLE  7/M', 'DATE: 19-08-2026', 'WT: 22 KG  TEMP: 38.6 C'), h('DIAGNOSIS', p('Ear infection, right')), h('RX', ol('Syp. Amoxicillin 250 mg/5 ml, 10 ml BD x 7 days', 'Syp. Paracetamol 250 mg/5 ml, 6 ml SOS')))
paper(W, '09_rash_note_2026-08-24', 'hand', 'Little Steps Child Clinic', '', p('Aarav Example &nbsp; 24/8/26', 'Day 5 of amoxicillin. Pink flat rash on tummy and back, not itchy. Breathing normal. No swelling.'), h('Plan'), p('STOP amoxicillin', '? penicillin allergy, may only be viral', 'No penicillins until tested'), sign('M. Makebelieve'), how='photo')
paper(W, '10_breathing_test_2026-12-01', 'lab', 'Pretend Allergy and Chest Centre', 'SPIROMETRY REPORT', kv('Patient Name: Aarav Example', 'Age: 8 years', 'Report Date: 01 Dec 2026', 'Height: 124 cm, Weight: 23 kg'),
  table('Parameter|Before|% predicted|After salbutamol|Change', 'FVC (L)|1.58|96|1.61|+2 %', 'FEV1 (L)|1.28|88|1.41|+10 %', 'FEV1/FVC|0.81||0.88|', 'Peak flow (L/min)|196|90|222|+13 %'), h('IMPRESSION', p('Nearly normal. Mild narrowing that opens with salbutamol. One attack since June.')), h('PLAN', p('Keep the same inhalers through winter. Flu vaccine is overdue.', 'Next visit: 2 March 2027')), sign('Dr. H. Nonesuch'))

# ---------- 4. Tenzin, 34: tuberculosis far from a hospital, liver trouble from the tablets, very thin papers ----------
W = 'tenzin_tb_remote'
paper(W, '01_health_post_referral', 'hand', 'Upper Valley Health Post (invented)', '', p('To: District Hospital', 'Tenzin, 34 M, trekking guide', 'Cough 2 months, fever at night, losing weight.', 'Some blood in sputum x 3.', 'Please test for TB.'), sign('Health assistant'), how='photo')
paper(W, '02_sputum_test_2026-03-16', 'dots', 'DISTRICT EXAMPLE HOSPITAL LAB', 'MOLECULAR TEST REPORT', p('Name: Tenzin Example', 'Date: 16 Mar 2026', 'Sample: sputum'), p('M. tuberculosis ........ DETECTED (medium)', 'Rifampicin resistance ... NOT DETECTED'))
paper(W, '03_chest_xray_scanned_2026-03-17', 'plain', 'District Example Hospital', 'X-ray chest', p('Tenzin Example 34/M', '17/03/2026', 'Patchy shadow in the right upper lung with a 2 cm hole (cavity). Left lung clear. Heart size normal.'), how='scan')
paper(W, '04_tb_treatment_card_2026-03-18', 'form', 'District Example Hospital, TB Clinic', 'TB TREATMENT CARD', kv('Name: Tenzin Example', 'Age/Sex: 34 / M', 'Date: 18/03/2026', 'Nepali date: 2082-12-04', 'Weight: 49 kg', 'TB no: 114/82'),
  h('DIAGNOSIS', p('Pulmonary TB, new case. HIV non-reactive.')), h('MEDICINES', table('Drug|Strength per tablet|Tablets a day|Duration', 'Rifampicin + Isoniazid + Pyrazinamide + Ethambutol|150/75/400/275 mg|3 together, empty stomach|2 months', 'Rifampicin + Isoniazid|150/75 mg|3 together, empty stomach|next 4 months')),
  h('ADVICE', ul('Swallow the tablets in front of your treatment supporter every day.', 'Urine turns orange. This is normal.', 'Come at once for yellow eyes, vomiting, or trouble seeing colours.', 'No alcohol.', 'Wear a mask for the first 2 weeks. Test family at home.')))
paper(W, '05_first_blood_tests_2026-03-18', 'plain', '', 'Lab', p('Tenzin Example, 18 Mar 2026'), table('', 'ALT|28', 'AST|31', 'Bilirubin|0.7', 'Creatinine|0.8', 'Hb|12.1', 'Sugar random|96'))
paper(W, '06_nepali_health_post_note_2083-01-20', 'letter', 'माथिल्लो उपत्यका स्वास्थ्य चौकी (काल्पनिक)', 'बिरामी जाँच पुर्जा',
  p('नाम: तेन्जिन (उदाहरण), उमेर ३४ वर्ष', 'मिति: २०८३-०१-२०'), p('एक हप्तादेखि खान मन छैन, वाकवाकी लाग्छ, पिसाब गाढा पहेँलो छ।', 'आँखा अलि पहेँलो देखिन्छ। ज्वरो छैन।', 'टी.बी.को औषधि ४७ दिनदेखि खाँदै।'), h('सल्लाह', p('जिल्ला अस्पतालमा तुरुन्तै कलेजोको जाँच गराउनुहोस्।', 'रक्सी नपिउनुहोस्।')), sign('स्वास्थ्य सहायक'))
paper(W, '07_liver_tests_2026-05-06', 'dots', 'DISTRICT EXAMPLE HOSPITAL LAB', 'LAB REPORT', p('Name: Tenzin Example', 'Date: 06 May 2026'), table('Test|Result', 'ALT|246', 'AST|198', 'Bilirubin total|3.1', 'INR|1.2', 'Hepatitis B, C, A, E|negative'), p('Phoned to TB clinic 14:10'))
paper(W, '08_hospital_stay_liver_2026-05-19', 'plain', 'District Example Hospital', 'Discharge summary', p('Date: 2026-05-19', 'Patient: Tenzin Example Age: 34 Sex: M', 'Admitted 2026-05-07. Discharged 2026-05-19.'), h('Diagnosis', p('Liver inflammation caused by TB medicines.')),
  h('Hospital stay', p('All TB medicines were stopped on 2026-05-07. Nausea went after four days and the eyes cleared after nine.'), table('Test|On admission|At discharge', 'ALT|246 U/L (H)|74 U/L (H)', 'Bilirubin|3.1 mg/dL (H)|1.1 mg/dL', 'Weight|51 kg|50 kg')),
  h('Plan', p('Medicines will be given back one at a time, with a liver test between each. Do not restart the old packets at home. Pyrazinamide will not be used again.')), h('Come back urgently if', p('Eyes turn yellow, you vomit, or you feel confused or very sleepy.')), sign('Discharged by: Dr. G. Phantom, Medicine'))
paper(W, '09_restart_plan_2026-06-08', 'letter', 'District Example Hospital, TB Clinic', 'Treatment letter', p('Patient: Tenzin Example', '8 June 2026'), p('ALT is now 38 with rifampicin, isoniazid and ethambutol all back. Because pyrazinamide can not be used, the total treatment is 9 months from the restart instead of 6.'),
  h('Medicines', table('Medicine|Dose|How often|Until', 'Rifampicin|450 mg|Once daily, empty stomach|February 2027', 'Isoniazid|225 mg|Once daily|February 2027', 'Ethambutol|800 mg|Once daily|End of July 2026', 'Pyridoxine|10 mg|Once daily|February 2027')), h('Plan', p('Liver test every two weeks for two months. Weigh monthly.')), sign('Dr. G. Phantom'))
paper(W, '10_follow_up_card_2026-12-16', 'slip', 'TB CLINIC FOLLOW-UP', '', p('Tenzin Example', '16 Dec 2026'), table('', 'Weight|57 kg', 'Sputum smear|negative', 'ALT|31', 'Missed doses|3 (snow)'), p('Continue same', 'Next: 13 Jan 2027'), how='photo')

# ---------- 5. Kamala, 54: breast cancer treated abroad, American dates, one paper wrong about her allergy ----------
W = 'kamala_breast_cancer'
paper(W, '01_mammogram_2026-01-13', 'letter', 'Lakeshore Pretend Imaging, Ohio', 'Diagnostic mammogram and ultrasound', kv('Patient: Kamala Example', 'DOB: 04/22/1971', 'Exam date: 01/13/2026', 'MRN: 000-55-EX'),
  h('Findings', p('Left breast, 2 o\'clock, 5 cm from the nipple: irregular mass with spiky edges, 2.3 x 1.9 cm. One enlarged lymph node in the left armpit, 1.4 cm. Right breast normal.')), h('Impression', p('BI-RADS 5: highly suggestive of cancer. Needle biopsy of the mass and the lymph node is recommended.')), sign('Electronically signed by: E. Fictitious, MD'))
paper(W, '02_biopsy_pathology_2026-01-21', 'dots', 'LAKESHORE PRETEND PATHOLOGY', 'SURGICAL PATHOLOGY REPORT', p('PATIENT: KAMALA EXAMPLE', 'REPORTED: 01/21/2026', 'SPECIMEN: A. LEFT BREAST MASS, CORE BIOPSY. B. LEFT AXILLARY NODE, CORE BIOPSY.'),
  h('FINAL DIAGNOSIS', p('A. Invasive ductal carcinoma, grade 2 of 3.', 'B. Metastatic carcinoma in lymph node.')), h('RECEPTORS', table('Marker|Result|Percent', 'Estrogen receptor (ER)|POSITIVE|90 %', 'Progesterone receptor (PR)|POSITIVE|70 %', 'HER2 (IHC)|NEGATIVE|1+', 'Ki-67||24 %')))
paper(W, '03_surgery_discharge_2026-02-07', 'rose', 'Lakeshore Pretend Medical Center', 'After-visit and discharge summary', kv('Patient: Kamala Example', 'Discharge date: 02/07/2026'), h('Procedure', p('Left lumpectomy with sentinel lymph node biopsy on 02/06/2026.')), h('Allergies', p('Penicillin (hives and throat swelling)')),
  h('Medicines', table('Medication|Dose|How often|Notes', 'Acetaminophen|650 mg|Every 6 hours if needed|For 5 days', 'Tramadol|50 mg|Every 6 hours if needed|For 3 days, for strong pain only')),
  h('Caring for your drain', ol('Empty it morning and night and write down the amount.', 'Call when it is under 30 mL a day for two days.')), h('Call us if', ul('Temperature above 100.4 F.', 'Redness that spreads, or pus.', 'Swelling of the left arm.')), p('No blood pressure readings or needles in the left arm.'), sign('A. Nobody, MD, Surgery'))
paper(W, '04_tumor_board_letter_2026-02-16', 'letter', 'Lakeshore Pretend Cancer Center', 'Tumor board letter', p('February 16, 2026'), p('Patient: Kamala Example'), p('Dear Ms. Example,', 'Our team met today to talk about your results. The lump was 2.4 cm and was fully removed with clear edges. Two of the three lymph nodes we checked had cancer cells. This is stage pT2 N1. Scans of your chest, belly and bones show no spread.', 'We recommend chemotherapy first, then radiation, then a hormone-blocking tablet for at least five years. We expect this treatment to give you a good chance of cure, and we will go at your pace.', 'Please bring someone with you to the first visit, and write down your questions.'), sign('R. Placeholder, MD, Medical Oncology'))
paper(W, '05_chemo_day_sheet_2026-03-09', 'form', 'Lakeshore Pretend Cancer Center, Infusion', 'CHEMOTHERAPY RECORD: CYCLE 1 OF 4', kv('Patient Name: Kamala Example', 'Visit Date: 03/09/2026', 'Height: 157 cm', 'Weight: 60.5 kg (133 lb)', 'Body surface: 1.62 m2', 'BP: 132/78 mmHg'),
  h('GIVEN TODAY BY DRIP', table('Agent|Per m2|Amount given|Time', 'Doxorubicin|60 mg|97 mg|10:15', 'Cyclophosphamide|600 mg|972 mg|10:40')), h('LAB TODAY', table('Test|Result|Unit|Reference Range', 'WBC|6.8|K/uL|4.0 - 11.0', 'Neutrophils (ANC)|4.1|K/uL|1.8 - 7.7', 'Hemoglobin|12.4|g/dL|12.0 - 16.0', 'Platelets|262|K/uL|150 - 400')),
  h('HOME MEDICATIONS', table('Medication|Dose|How often|Duration', 'Ondansetron|8 mg|Twice daily|3 days', 'Dexamethasone|4 mg|Once daily with breakfast|3 days')), h('ADVICE', p('Urine may look red for a day. Hair loss starts in about 2 to 3 weeks. Next cycle: 03/30/2026.')))
paper(W, '06_phone_lab_message_2026-03-20', 'phone', 'Pretend Portal', 'New test result', p('Kamala, your blood count from <b>Mar 20, 2026</b> is ready.'), table('', 'WBC|0.9 LOW', 'ANC|0.3 CRITICAL', 'Hemoglobin|9.8 LOW', 'Platelets|88 LOW'), p('Your care team has been told. If your temperature is 100.4 F or more, go to the emergency room now.'), how='photo')
paper(W, '07_fever_hospital_stay_2026-03-26', 'plain', 'Riverbend Pretend Hospital', 'Discharge summary', p('Date: 2026-03-26', 'Patient: Kamala Example Age: 54 Sex: F', 'Admitted 2026-03-22. Discharged 2026-03-26.'), h('Diagnosis', p('Fever with a very low white cell count after chemotherapy.')), h('Allergies', p('NKDA')),
  h('Hospital stay', p('Temperature 38.9 C at home. Given meropenem by drip for four days. Blood cultures grew nothing. No fever for 48 hours before going home.'), table('Test|On admission|At discharge', 'WBC|0.7 (L)|4.4', 'Neutrophils|0.2 (L)|2.6', 'Hemoglobin|9.1 (L)|9.3 (L)', 'Platelets|71 (L)|134 (L)')), h('Plan', p('Cycle 2 delayed by one week. Filgrastim injections after every later cycle.')), sign('Discharged by: Dr. O. Mirage, Hospital Medicine'))
paper(W, '08_radiation_complete_2026-08-10', 'letter', 'Lakeshore Pretend Cancer Center', 'Radiation completion summary', p('Patient: Kamala Example', 'August 10, 2026'), p('Left breast and lymph node area, 40 Gy in 15 sessions, July 20 to August 7. All sessions completed. Skin is red and tender under the breast, with no open areas.'), h('Advice', p('Plain moisturizer twice a day. No sun on the area for a year. Tiredness can last some weeks.')))
paper(W, '09_hormone_tablet_start_2026-09-01', 'plain', 'Lakeshore Pretend Cancer Center', 'Prescription and bone scan result', p('Patient: Kamala Example', 'Visit date: 09/01/2026', 'BP 136/82 mmHg, weight 58 kg'), h('Results', table('Test|Result|Unit|Reference Range', 'Vitamin D, 25-OH|17 L|ng/mL|30 - 100', 'Calcium|9.2|mg/dL|8.6 - 10.3', 'Bone density, hip|-2.1|T-score|above -1.0')),
  h('Medicines', table('Medication|Dose|How often|Duration', 'Letrozole|2.5 mg|Once daily|5 years', 'Calcium carbonate|500 mg|Twice daily with food|', 'Vitamin D3|50 mcg|Once daily|')), h('Allergies', p('Penicillin (hives and throat swelling)')), p('Bone density again in 2 years.'), sign('R. Placeholder, MD'))
paper(W, '10_message_from_nurse_2026-12-08', 'plain', '', '', p('From: Oncology nurse line', 'To: Kamala Example', 'Sent: Dec 8, 2026'), p('Hi Kamala, thank you for calling. Stiff hands in the morning and hot flashes are both common with letrozole. Please do not stop it on your own.', 'Dr. Placeholder would like you to try venlafaxine 37.5 mg once daily for the hot flashes. The pharmacy has it ready.', 'If the stiffness is not better in 6 weeks we can talk about changing to another tablet.', 'Your next mammogram is due in January 2027.'))

# ---------- printing ----------
def photo(png: Path, out: Path, seed: int):
    """As if someone held a phone over it: tilted, on a table, uneven light, a little soft."""
    r = random.Random(seed); im = Image.open(png).convert('RGB')
    im = Image.blend(im, Image.new('RGB', im.size, (238, 228, 205)), .18)
    m = 70; back = Image.new('RGB', (im.width + 2 * m, im.height + 2 * m), r.choice([(94, 70, 52), (70, 80, 88), (120, 104, 84)]))
    sheet = Image.new('RGBA', back.size, (0, 0, 0, 0)); sheet.paste(im, (m, m)); sheet = sheet.rotate(r.uniform(-2.6, 2.6), Image.BICUBIC)
    back.paste(sheet, (0, 0), sheet)
    shade = Image.new('L', back.size, 0); d = ImageDraw.Draw(shade); x = r.choice([0, back.width])
    d.ellipse([x - back.width * .7, back.height * .35, x + back.width * .7, back.height * 1.35], fill=85)
    back = Image.composite(Image.new('RGB', back.size, (20, 18, 24)), back, shade.filter(ImageFilter.GaussianBlur(160)))
    back.filter(ImageFilter.GaussianBlur(.6)).save(out, quality=80)

def main():
    assert len(PAPERS) == 50 and all(sum(x[0] == w for x in PAPERS) == 10 for w in {x[0] for x in PAPERS})
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        for i, (who, name, _, how, html) in enumerate(PAPERS):
            d = HERE / who; d.mkdir(exist_ok=True); src = t / 'a.html'; pdf = t / 'a.pdf'; src.write_text(html)
            subprocess.run(['google-chrome', '--headless', '--disable-gpu', f'--user-data-dir={t}/chrome', '--no-pdf-header-footer', f'--print-to-pdf={pdf}', src.as_uri()], check=True, capture_output=True, timeout=60)
            if how == 'pdf': (d / f'{name}.pdf').write_bytes(pdf.read_bytes()); continue
            subprocess.run(['pdftoppm', '-r', '130', '-png', '-singlefile', pdf, t / 'a'], check=True)
            if how == 'photo': photo(t / 'a.png', d / f'{name}.jpg', i)
            else: Image.open(t / 'a.png').convert('L').rotate(.7, fillcolor=250).save(d / f'{name}.pdf', resolution=130)

if __name__ == '__main__': main()
