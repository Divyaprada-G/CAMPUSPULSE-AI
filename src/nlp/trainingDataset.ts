import { GrievanceCategoryName } from '../types';

export interface BaseTrainingExample {
  id: string;
  text: string;
  category: GrievanceCategoryName;
}

export const BASE_TRAINING_DATASET: BaseTrainingExample[] = [
  // 1. Infrastructure (20 examples: English, Kannada, Roman Kannada, Mixed)
  {
    id: 'tr-inf-1',
    text: 'Central Library wifi is disconnecting repeatedly on the second floor reading hall.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-2',
    text: 'Washrooms in Academic Block B have clogged sinks and broken door latches.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-3',
    text: 'Classroom A-204 ceiling fan and lights are not working since yesterday.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-4',
    text: 'Streetlights along the pathway near Main Gate are dark and unsafe after 7 PM.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-5',
    text: 'Campus shuttle bus route 4 is delayed every morning at the bus bay.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-6',
    text: 'Rainwater is leaking through the ceiling near the elevator on Block A top floor.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-7',
    text: 'Air conditioning in the Central Library reference section is off in the afternoon.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-8',
    text: 'Broken benches in classroom B-108 have sharp protruding metal edges.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-9',
    text: 'Drinking water cooler near Block B ground floor gives mild electric shock.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-10',
    text: 'CCTV cameras near the two-wheeler parking bay are offline.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-11',
    text: 'ಕೇಂದ್ರ ಗ್ರಂಥಾಲಯದಲ್ಲಿ ವೈಫೈ ಇಂಟರ್ನೆಟ್ ಸರಿಯಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-12',
    text: 'ಅಕಾಡೆಮಿಕ್ ಬ್ಲಾಕ್ ಬಿ ಶೌಚಾಲಯಗಳು ತುಂಬಾ ಕೊಳಕಾಗಿವೆ ಮತ್ತು ನಲ್ಲಿಗಳು ಮುರಿದಿವೆ.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-13',
    text: 'ಮುಖ್ಯ ದ್ವಾರದಿಂದ ಹಾಸ್ಟೆಲ್ ದಾರಿಯಲ್ಲಿ ಬೀದಿ ದೀಪಗಳು ಉರಿಯುತ್ತಿಲ್ಲ, ರಾತ್ರಿ ಭಯವಾಗುತ್ತಿದೆ.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-14',
    text: 'ಕ್ಯಾಂಪಸ್ ಬಸ್ ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ ಬರುತ್ತಿಲ್ಲ, ಬೆಳಗಿನ ತರಗತಿ ತಪ್ಪುತ್ತಿದೆ.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-15',
    text: 'ವಿದ್ಯುತ್ ಕಡಿತದ ಸಮಯದಲ್ಲಿ ಲಿಫ್ಟ್ ಸ್ಥಗಿತಗೊಳ್ಳುತ್ತಿದೆ, ಜನರೇಟರ್ ಸರಿಪಡಿಸಿ.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-16',
    text: 'Library AC work agtilla tumba hot ide afternoon time nalli.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-17',
    text: 'Block A washroom tumba dirty ide cleaning yavaga madtharo gothilla.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-18',
    text: 'Main gate road nalli streetlights illa raatri dark aagi unsafe anisutte.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-19',
    text: 'Taragati room B-102 nalli bench haalagide mathu fan work agtilla.',
    category: 'Infrastructure',
  },
  {
    id: 'tr-inf-20',
    text: 'Campus bus bay nalli tumba rush aagthide morning extra bus beku.',
    category: 'Infrastructure',
  },

  // 2. Academics (20 examples)
  {
    id: 'tr-aca-1',
    text: 'Unable to download semester hall ticket from student portal before tomorrow exam.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-2',
    text: 'Internal assessment marks for Data Structures are missing from the grade sheet.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-3',
    text: 'Revaluation results for fourth semester backlog paper are delayed by five weeks.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-4',
    text: 'Two core elective exams are scheduled in the same afternoon slot in the timetable.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-5',
    text: 'Question paper in yesterday afternoon exam had out of syllabus numerical problems.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-6',
    text: 'Attendance shortage list includes students who were on approved sports duty.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-7',
    text: 'Syllabus copy for the new Machine Learning course has not been uploaded.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-8',
    text: 'Final year project guide allocation and viva schedule are still pending.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-9',
    text: 'Extra coaching classes for mathematics backlog students were cancelled without notice.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-10',
    text: 'Assignment submission deadline closed early before midnight on the course portal.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-11',
    text: 'ಪರೀಕ್ಷಾ ಹಾಲ್ ಟಿಕೆಟ್ ಡೌನ್‌ಲೋಡ್ ಆಗುತ್ತಿಲ್ಲ, ನಾಳೆ ಪರೀಕ್ಷೆ ಇದೆ.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-12',
    text: 'ನಮ್ಮ ಸೆಮಿಸ್ಟರ್ ಪರೀಕ್ಷಾ ವೇಳಾಪಟ್ಟಿಯಲ್ಲಿ ಎರಡು ವಿಷಯಗಳು ಒಂದೇ ದಿನ ಬಂದಿವೆ.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-13',
    text: 'ಆಂತರಿಕ ಮೌಲ್ಯಮಾಪನ ಅಂಕಗಳು ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ತಪ್ಪಾಗಿ ತೋರಿಸುತ್ತಿವೆ.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-14',
    text: 'ಮರುಮೌಲ್ಯಮಾಪನ ಫಲಿತಾಂಶ ಇನ್ನೂ ಪ್ರಕಟವಾಗಿಲ್ಲ, ಪರೀಕ್ಷೆ ಶುಲ್ಕ ಕಟ್ಟಲು ತೊಂದರೆ.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-15',
    text: 'ಪಠ್ಯಕ್ರಮ ಪೂರ್ಣಗೊಳ್ಳದೆ ಪರೀಕ್ಷೆ ದಿನಾಂಕ ಘೋಷಿಸಲಾಗಿದೆ, ತರಗತಿ ನಡೆಸಿ.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-16',
    text: 'Exam hall ticket download agtilla portal nalli naale pareekshe ide.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-17',
    text: 'Internal marks thappu aagi update aagide faculty check maadbeku.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-18',
    text: 'Attendance percentage sarige calculate agtilla tumba samasye aagide.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-19',
    text: 'Syllabus innu mugidilla aadre next week internal test ittiddare.',
    category: 'Academics',
  },
  {
    id: 'tr-aca-20',
    text: 'Pareekshe timetable change aagide aadre official notice bandilla.',
    category: 'Academics',
  },

  // 3. Hostel and Food (20 examples)
  {
    id: 'tr-hos-1',
    text: 'No water supply in Boys Hostel Block 1 and 2 since yesterday evening.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-2',
    text: 'Breakfast served in the Central Dining Mess Hall today was cold and stale.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-3',
    text: 'Mess food quality caused stomach upset and food poisoning symptoms for hostel students.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-4',
    text: 'Solar water heater and geyser on Cauvery Wing Girls Hostel third floor stopped working.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-5',
    text: 'Hostel washing machines in the laundry room have been out of service for two weeks.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-6',
    text: 'Mosquito menace and bed bugs in Hostel Block 2 rooms need urgent pest control.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-7',
    text: 'Senior students near hostel canteen are intimidating first year residents late at night.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-8',
    text: 'Hostel warden office is delaying medical room allocation on the ground floor.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-9',
    text: 'Mess plates are not washed hygienically and drinking water purifier in hostel is leaking.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-10',
    text: 'Girls hostel curfew timing and gate entry rules need flexibility for medical emergencies.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-11',
    text: 'ಬಾಲಕರ ಹಾಸ್ಟೆಲ್‌ನಲ್ಲಿ ಬೆಳಗ್ಗೆಯಿಂದ ನೀರು ಬರುತ್ತಿಲ್ಲ, ಟ್ಯಾಂಕ್ ಖಾಲಿಯಾಗಿದೆ.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-12',
    text: 'ಹಾಸ್ಟೆಲ್ ಮೆಸ್ ಊಟದ ಗುಣಮಟ್ಟ ತುಂಬಾ ಕೆಟ್ಟದಾಗಿದೆ, ಅನ್ನ ಅರ್ಧ ಬೆಂದಿರುತ್ತದೆ.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-13',
    text: 'ಮೆಸ್ ಹಾಲ್‌ನಲ್ಲಿ ಶುಚಿತ್ವ ಕಾಪಾಡುತ್ತಿಲ್ಲ, ತಟ್ಟೆಗಳು ಕೊಳಕಾಗಿವೆ.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-14',
    text: 'ಹಾಸ್ಟೆಲ್ ಕುಡಿಯುವ ನೀರಿನ ಫಿಲ್ಟರ್ ಹಾಳಾಗಿದೆ, ಶುದ್ಧ ನೀರು ಸಿಗುತ್ತಿಲ್ಲ.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-15',
    text: 'ಕಾವೇರಿ ಹಾಸ್ಟೆಲ್ ಕೊಠಡಿಗಳಲ್ಲಿ ರಾತ್ರಿ ವಿದ್ಯುತ್ ಹೋದಾಗ ಜನರೇಟರ್ ಇಲ್ಲ.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-16',
    text: 'Boys hostel nalli water barthilla morning inda snana madakke neeru illa.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-17',
    text: 'Hostel mess nalli oota tumba ketta taste ide sambar sari illa.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-18',
    text: 'Hostel kothadi nalli bed bugs tumba aagide spray madbeku bega.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-19',
    text: 'Cauvery hostel 2nd floor nalli hot water barthilla geyser haalagide.',
    category: 'Hostel and Food',
  },
  {
    id: 'tr-hos-20',
    text: 'Mess rebate application form last month du warden office nalli approve agtilla.',
    category: 'Hostel and Food',
  },

  // 4. Laboratory and Equipment (20 examples)
  {
    id: 'tr-lab-1',
    text: 'Twelve desktop computers in Computer Science Lab 3 are stuck on boot loop and missing compilers.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-2',
    text: 'Projector in Lecture Hall A-204 has a dim purple tint and flickering HDMI cable.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-3',
    text: 'Oscilloscopes and multimeter probes in the Electronics Lab give inaccurate readings.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-4',
    text: 'Chemistry laboratory fume hood exhaust fan is jammed and chemicals smell strong.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-5',
    text: 'Microscope lenses and centrifuge machine in the Biotechnology Lab need calibration.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-6',
    text: '3D printer and CNC lathe equipment in the Mechanical Workshop have broken power supplies.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-7',
    text: 'Fire extinguisher in the Computer Lab corridor is expired and needs replacement.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-8',
    text: 'Library barcode scanner and self-check kiosk equipment are not reading student ID cards.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-9',
    text: 'Auditorium microphone audio mixer and speaker amplifier have loose connections.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-10',
    text: 'Lab network switches and ethernet cables in CS Lab 2 keep dropping packets during practicals.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-11',
    text: 'ಕಂಪ್ಯೂಟರ್ ಲ್ಯಾಬ್‌ನಲ್ಲಿ ಹಲವು ಕಂಪ್ಯೂಟರ್‌ಗಳು ಆನ್ ಆಗುತ್ತಿಲ್ಲ, ಪ್ರಾಕ್ಟಿಕಲ್‌ಗೆ ತೊಂದರೆ.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-12',
    text: 'ತರಗತಿ ಕೊಠಡಿಯಲ್ಲಿ ಪ್ರೊಜೆಕ್ಟರ್ ಮತ್ತು ಮೈಕ್ ಉಪಕರಣಗಳು ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-13',
    text: 'ಪ್ರಯೋಗಾಲಯದಲ್ಲಿ ಅಗ್ನಿಶಾಮಕ ಉಪಕರಣಗಳ ಅವಧಿ ಮುಗಿದಿದೆ, ತಕ್ಷಣ ಬದಲಾಯಿಸಿ.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-14',
    text: 'ರಸಾಯನಶಾಸ್ತ್ರ ಪ್ರಯೋಗಾಲಯದ ಉಪಕರಣಗಳು ಮತ್ತು ಎಕ್ಸಾಸ್ಟ್ ಫ್ಯಾನ್ ಹಾಳಾಗಿವೆ.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-15',
    text: 'ಸೆಮಿನಾರ್ ಹಾಲ್ ಧ್ವನಿ ಉಪಕರಣ ಮತ್ತು ಸ್ಪೀಕರ್ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸುತ್ತಿಲ್ಲ.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-16',
    text: 'CS lab nalli half of the computers slow aagide software run agtilla.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-17',
    text: 'Classroom projector blur aagi kanstha ide HDMI cable work agtilla.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-18',
    text: 'Lab network cable damaged aagi ethernet equipment connection cut aagide.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-19',
    text: 'Electronics lab oscilloscope equipment repair madbeku practical exam ide.',
    category: 'Laboratory and Equipment',
  },
  {
    id: 'tr-lab-20',
    text: 'Library books issue madakke barcode scanner device work agtilla.',
    category: 'Laboratory and Equipment',
  },

  // 5. Placement and Administration (20 examples)
  {
    id: 'tr-adm-1',
    text: 'Paid semester tuition fees via UPI three days ago but ERP portal receipt is still pending.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-2',
    text: 'Bonafide certificate requested for education loan renewal is stuck at registrar counter.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-3',
    text: 'State scholarship verification form is awaiting institutional approval before Friday deadline.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-4',
    text: 'Placement cell portal is not showing campus recruitment drive shortlists for final year.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-5',
    text: 'Internship NOC letter and placement verification signature delayed at administration office.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-6',
    text: 'Duplicate student ID card fee paid last month but registrar office has not issued card.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-7',
    text: 'Caution deposit refund from accounts section has not been credited to bank account.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-8',
    text: 'Transfer certificate and migration documents delayed for job onboarding and placement.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-9',
    text: 'Accounts counter closes early before lunch hour causing long queues for fee challan.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-10',
    text: 'Pre-placement mock interview schedule and resume verification updates are missing.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-11',
    text: 'ಬ್ಯಾಂಕ್ ಮೂಲಕ ಶುಲ್ಕ ಪಾವತಿಸಿದರೂ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ರಶೀದಿ ಬಂದಿಲ್ಲ, ದಂಡ ತೋರಿಸುತ್ತಿದೆ.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-12',
    text: 'ವಿದ್ಯಾರ್ಥಿವೇತನ ಅರ್ಜಿ ಪರಿಶೀಲನೆ ಇನ್ನೂ ಕಾಲೇಜು ಕಚೇರಿಯಲ್ಲಿ ಬಾಕಿ ಇದೆ.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-13',
    text: 'ಬೋನಾಫೈಡ್ ಸರ್ಟಿಫಿಕೇಟ್ ನೀಡಲು ಕಚೇರಿಯಲ್ಲಿ ಹತ್ತು ದಿನಗಳಿಂದ ವಿಳಂಬವಾಗುತ್ತಿದೆ.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-14',
    text: 'ಗುರುತಿನ ಚೀಟಿ ಕಳೆದುಹೋಗಿ ಅರ್ಜಿ ಸಲ್ಲಿಸಿದರೂ ಹೊಸ ಐಡಿ ಕಾರ್ಡ್ ನೀಡಿಲ್ಲ.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-15',
    text: 'ಉದ್ಯೋಗ ನೇಮಕಾತಿ ಮತ್ತು ಪ್ಲೇಸ್‌ಮೆಂಟ್ ಸೆಲ್ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಕಂಪನಿ ವಿವರ ಅಪ್‌ಡೇಟ್ ಆಗಿಲ್ಲ.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-16',
    text: 'Fees payment maadi 3 dina aaythu aadre receipt barthilla accounts office nalli.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-17',
    text: 'Scholarship verification college end inda approve agtilla last date mugiyutte.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-18',
    text: 'Bonafide certificate beku bank loan ge registrar office nalli delay madthare.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-19',
    text: 'Placement drive registration link work agtilla internship NOC certificate beku.',
    category: 'Placement and Administration',
  },
  {
    id: 'tr-adm-20',
    text: 'Double fee deduct aagide online chalan nalli accounts refund process madbeku.',
    category: 'Placement and Administration',
  },
];
