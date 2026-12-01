// Reusable translation structure. Hindi and Marathi cover the worker experience, navigation and sign-in;
// any key without a translation falls back to English (stated in the Profile screen).
import type { Lang } from './types';
import { useSession } from './store';

const en = {
  today: 'Today', tasks: 'Tasks', locations: 'Locations', activity: 'Activity', profile: 'Profile',
  overview: 'Overview', requests: 'Requests', teams: 'Teams', areas: 'Areas', performance: 'Performance', issues: 'Issues',
  infrastructure: 'Infrastructure', simulator: 'Simulator', users: 'Users', settings: 'Settings',
  hello: 'Hello', priorities: "Today's collection priorities", nextTask: 'Next task', viewTask: 'View task',
  assigned: 'Assigned', urgent: 'Urgent', completedToday: 'Completed today', upcoming: 'Upcoming', active: 'Active', completed: 'Completed',
  noTasks: 'No tasks right now', noTasksBody: 'New collection tasks assigned to you will appear here.',
  bins: 'bins', binsAtThreshold: 'bins at collection threshold', requestGenerated: 'Request generated', target: 'Target',
  acknowledge: 'Acknowledge task', start: 'Start collection', continue: 'Continue collection', review: 'Review completion',
  reason: 'Reason for collection', assignedBins: 'Assigned bins', taskId: 'Task ID', notes: 'Notes',
  checklist: 'Collection checklist', recorded: 'recorded', of: 'of',
  collected: 'Collected', partially: 'Partly collected', unable: 'Unable to collect', notRequired: 'Not required',
  chooseReason: 'Choose a reason', r_access: 'Access blocked', r_capacity: 'Vehicle full', r_damaged: 'Bin damaged', r_unsafe: 'Unsafe conditions', r_delay: 'Operational delay', r_other: 'Other',
  nextArea: 'Next: surrounding area', areaQuestion: 'What is the condition of the surrounding collection area?',
  c_clean: 'Clean', c_scattered: 'Scattered waste present', c_cleaned: 'Cleaning completed', c_needs_cleaning: 'Additional cleaning required',
  addNote: 'Add a note (optional)', addPhoto: 'Add photo (optional)', photoRequired: 'Photo required',
  summary: 'Check and confirm', binsCollected: 'Bins collected', followUp: 'Bins needing follow-up', surroundings: 'Surrounding area', recordedAt: 'Recorded time',
  confirmOutcome: 'Confirm collection outcome', collectionRecorded: 'Collection recorded', partlyRecorded: 'Collection recorded — follow-up needed',
  backToToday: 'Back to Today', reportIssue: 'Report an issue', submit: 'Submit report', issueSent: 'Issue reported',
  i_bin_damage: 'Bin damage', i_access: 'Access obstruction', i_sensor_problem: 'Sensor problem', i_surrounding_waste: 'Surrounding waste', i_vehicle: 'Vehicle or collection constraint', i_other: 'Other',
  whichLocation: 'Which location?', whichBin: 'Which bin? (optional)', whatProblem: 'What is the problem?', description: 'Description',
  blocked: 'Blocked', markBlocked: 'Cannot continue? Mark blocked', fillLevel: 'Estimated fill level', lastCollection: 'Last collection',
  unknown: 'Status unknown', low: 'Low fill', medium: 'Medium fill', high: 'Collection needed', critical: 'Critical fill',
  st_new: 'New request', st_assigned: 'Assigned', st_acknowledged: 'Acknowledged', st_in_progress: 'In progress', st_completed: 'Completed', st_partial: 'Partially completed', st_blocked: 'Blocked', st_cancelled: 'Cancelled',
  pr_normal: 'Normal', pr_high: 'High priority', pr_urgent: 'Urgent',
  src_scheduled: 'Scheduled', src_demand: 'Demand-triggered', src_urgent: 'Urgent bin', src_timed: 'Waiting-time safeguard', src_manual: 'Manual request',
  overdue: 'Response overdue', ackOverdue: 'Acknowledgement delayed',
  language: 'Language', signOut: 'Sign out', switchAccount: 'Switch demo account', role: 'Role', area: 'Assigned area', contractor: 'Contractor',
  help: 'Help', notifications: 'Notifications', markAllRead: 'Mark all as read', myHistory: 'My service history',
  signIn: 'Sign in', userId: 'User ID or work email', password: 'Password', show: 'Show', hide: 'Hide', exploreDemo: 'Explore demo accounts',
  roleWorker: 'Collection Worker', roleContractor: 'Contractor', roleOfficial: 'Municipal Official', roleAdmin: 'Administrator',
  tagline: 'Monitor. Respond. Coordinate.', subtitle: 'Responsive neighbourhood waste collection.', getStarted: 'Continue',
  list: 'List', map: 'Map', all: 'All', back: 'Back', cancel: 'Cancel', save: 'Save', sortUrgency: 'Urgency', sortSchedule: 'Schedule',
  ago: 'ago', minShort: 'min', reported: 'Reported', device: 'Device', offline: 'Offline',
};
export type TKey = keyof typeof en;

const hi: Partial<Record<TKey, string>> = {
  today: 'आज', tasks: 'काम', locations: 'स्थान', activity: 'गतिविधि', profile: 'प्रोफ़ाइल',
  hello: 'नमस्ते', priorities: 'आज की संग्रह प्राथमिकताएँ', nextTask: 'अगला काम', viewTask: 'काम देखें',
  assigned: 'सौंपे गए', urgent: 'तुरंत', completedToday: 'आज पूरे', upcoming: 'आने वाले', active: 'चालू', completed: 'पूरे',
  noTasks: 'अभी कोई काम नहीं', noTasksBody: 'आपको सौंपे गए नए संग्रह काम यहाँ दिखेंगे।',
  bins: 'डिब्बे', binsAtThreshold: 'डिब्बे संग्रह सीमा पर', requestGenerated: 'अनुरोध बना', target: 'लक्ष्य समय',
  acknowledge: 'काम स्वीकार करें', start: 'संग्रह शुरू करें', continue: 'संग्रह जारी रखें', review: 'पूरा काम जाँचें',
  reason: 'संग्रह का कारण', assignedBins: 'सौंपे गए डिब्बे', taskId: 'काम आईडी', notes: 'टिप्पणी',
  checklist: 'संग्रह सूची', recorded: 'दर्ज', of: 'में से',
  collected: 'उठा लिया', partially: 'कुछ उठाया', unable: 'नहीं उठा सके', notRequired: 'ज़रूरत नहीं',
  chooseReason: 'कारण चुनें', r_access: 'रास्ता बंद', r_capacity: 'गाड़ी भरी', r_damaged: 'डिब्बा टूटा', r_unsafe: 'असुरक्षित स्थिति', r_delay: 'काम में देरी', r_other: 'अन्य',
  nextArea: 'आगे: आसपास की जगह', areaQuestion: 'संग्रह स्थान के आसपास की स्थिति कैसी है?',
  c_clean: 'साफ़', c_scattered: 'कचरा बिखरा है', c_cleaned: 'सफ़ाई कर दी', c_needs_cleaning: 'और सफ़ाई चाहिए',
  addNote: 'टिप्पणी जोड़ें (वैकल्पिक)', addPhoto: 'फ़ोटो जोड़ें (वैकल्पिक)', photoRequired: 'फ़ोटो ज़रूरी',
  summary: 'जाँचें और पुष्टि करें', binsCollected: 'उठाए गए डिब्बे', followUp: 'दोबारा देखने वाले डिब्बे', surroundings: 'आसपास की जगह', recordedAt: 'दर्ज समय',
  confirmOutcome: 'संग्रह की पुष्टि करें', collectionRecorded: 'संग्रह दर्ज हुआ', partlyRecorded: 'संग्रह दर्ज — आगे काम बाकी',
  backToToday: 'आज पर वापस', reportIssue: 'समस्या बताएँ', submit: 'भेजें', issueSent: 'समस्या दर्ज हुई',
  i_bin_damage: 'डिब्बा टूटा', i_access: 'रास्ता रुका', i_sensor_problem: 'सेंसर समस्या', i_surrounding_waste: 'आसपास कचरा', i_vehicle: 'गाड़ी या संग्रह की दिक्कत', i_other: 'अन्य',
  whichLocation: 'कौन सा स्थान?', whichBin: 'कौन सा डिब्बा? (वैकल्पिक)', whatProblem: 'क्या समस्या है?', description: 'विवरण',
  blocked: 'रुका हुआ', markBlocked: 'आगे नहीं बढ़ सकते? रुका बताएँ', fillLevel: 'अनुमानित भराव', lastCollection: 'पिछला संग्रह',
  unknown: 'स्थिति अज्ञात', low: 'कम भरा', medium: 'आधा भरा', high: 'संग्रह ज़रूरी', critical: 'बहुत ज़्यादा भरा',
  st_new: 'नया अनुरोध', st_assigned: 'सौंपा गया', st_acknowledged: 'स्वीकार', st_in_progress: 'चल रहा है', st_completed: 'पूरा', st_partial: 'आंशिक पूरा', st_blocked: 'रुका हुआ', st_cancelled: 'रद्द',
  pr_normal: 'सामान्य', pr_high: 'ऊँची प्राथमिकता', pr_urgent: 'तुरंत',
  src_scheduled: 'नियमित', src_demand: 'माँग पर', src_urgent: 'तुरंत डिब्बा', src_timed: 'इंतज़ार सीमा', src_manual: 'हाथ से अनुरोध',
  overdue: 'जवाब में देरी', ackOverdue: 'स्वीकार में देरी',
  language: 'भाषा', signOut: 'साइन आउट', switchAccount: 'डेमो खाता बदलें', role: 'भूमिका', area: 'सौंपा गया क्षेत्र', contractor: 'ठेकेदार',
  help: 'मदद', notifications: 'सूचनाएँ', markAllRead: 'सब पढ़ा हुआ करें', myHistory: 'मेरा काम का इतिहास',
  signIn: 'साइन इन', userId: 'यूज़र आईडी या ईमेल', password: 'पासवर्ड', show: 'दिखाएँ', hide: 'छिपाएँ', exploreDemo: 'डेमो खाते देखें',
  roleWorker: 'संग्रह कर्मचारी', roleContractor: 'ठेकेदार', roleOfficial: 'नगर अधिकारी', roleAdmin: 'प्रशासक',
  tagline: 'निगरानी। जवाब। तालमेल।', subtitle: 'मोहल्ले के कचरा संग्रह के लिए उत्तरदायी व्यवस्था।', getStarted: 'आगे बढ़ें',
  list: 'सूची', map: 'नक्शा', all: 'सभी', back: 'वापस', cancel: 'रद्द करें', save: 'सहेजें', sortUrgency: 'ज़रूरत', sortSchedule: 'समय',
  ago: 'पहले', minShort: 'मिनट', reported: 'दर्ज', device: 'उपकरण', offline: 'बंद',
};

const mr: Partial<Record<TKey, string>> = {
  today: 'आज', tasks: 'कामे', locations: 'ठिकाणे', activity: 'घडामोडी', profile: 'प्रोफाइल',
  hello: 'नमस्कार', priorities: 'आजच्या संकलनाचे प्राधान्य', nextTask: 'पुढचे काम', viewTask: 'काम पहा',
  assigned: 'सोपवलेली', urgent: 'तातडीची', completedToday: 'आज पूर्ण', upcoming: 'येणारी', active: 'चालू', completed: 'पूर्ण',
  noTasks: 'आत्ता कोणतेही काम नाही', noTasksBody: 'तुम्हाला सोपवलेली नवीन संकलन कामे इथे दिसतील.',
  bins: 'डबे', binsAtThreshold: 'डबे संकलन मर्यादेवर', requestGenerated: 'विनंती तयार', target: 'लक्ष्य वेळ',
  acknowledge: 'काम स्वीकारा', start: 'संकलन सुरू करा', continue: 'संकलन पुढे करा', review: 'पूर्ण काम तपासा',
  reason: 'संकलनाचे कारण', assignedBins: 'सोपवलेले डबे', taskId: 'काम आयडी', notes: 'टीप',
  checklist: 'संकलन यादी', recorded: 'नोंदवले', of: 'पैकी',
  collected: 'उचलला', partially: 'थोडा उचलला', unable: 'उचलता आला नाही', notRequired: 'गरज नाही',
  chooseReason: 'कारण निवडा', r_access: 'रस्ता बंद', r_capacity: 'गाडी भरली', r_damaged: 'डबा तुटलेला', r_unsafe: 'असुरक्षित परिस्थिती', r_delay: 'कामात उशीर', r_other: 'इतर',
  nextArea: 'पुढे: आजूबाजूची जागा', areaQuestion: 'संकलन ठिकाणाच्या आजूबाजूची स्थिती कशी आहे?',
  c_clean: 'स्वच्छ', c_scattered: 'कचरा पसरलेला', c_cleaned: 'सफाई केली', c_needs_cleaning: 'आणखी सफाई हवी',
  addNote: 'टीप जोडा (ऐच्छिक)', addPhoto: 'फोटो जोडा (ऐच्छिक)', photoRequired: 'फोटो आवश्यक',
  summary: 'तपासा आणि खात्री करा', binsCollected: 'उचललेले डबे', followUp: 'पुन्हा पाहायचे डबे', surroundings: 'आजूबाजूची जागा', recordedAt: 'नोंदीची वेळ',
  confirmOutcome: 'संकलनाची खात्री करा', collectionRecorded: 'संकलन नोंदवले', partlyRecorded: 'संकलन नोंदवले — पुढील काम बाकी',
  backToToday: 'आज वर परत', reportIssue: 'समस्या कळवा', submit: 'पाठवा', issueSent: 'समस्या नोंदवली',
  i_bin_damage: 'डबा तुटलेला', i_access: 'रस्ता अडवलेला', i_sensor_problem: 'सेन्सर समस्या', i_surrounding_waste: 'आजूबाजूला कचरा', i_vehicle: 'गाडी किंवा संकलनाची अडचण', i_other: 'इतर',
  whichLocation: 'कोणते ठिकाण?', whichBin: 'कोणता डबा? (ऐच्छिक)', whatProblem: 'काय समस्या आहे?', description: 'वर्णन',
  blocked: 'अडलेले', markBlocked: 'पुढे जाता येत नाही? अडलेले म्हणून नोंदवा', fillLevel: 'अंदाजे भराव', lastCollection: 'मागील संकलन',
  unknown: 'स्थिती अज्ञात', low: 'कमी भरलेला', medium: 'अर्धा भरलेला', high: 'संकलन आवश्यक', critical: 'खूप भरलेला',
  st_new: 'नवीन विनंती', st_assigned: 'सोपवले', st_acknowledged: 'स्वीकारले', st_in_progress: 'सुरू आहे', st_completed: 'पूर्ण', st_partial: 'अंशतः पूर्ण', st_blocked: 'अडलेले', st_cancelled: 'रद्द',
  pr_normal: 'सामान्य', pr_high: 'उच्च प्राधान्य', pr_urgent: 'तातडीचे',
  src_scheduled: 'नियमित', src_demand: 'मागणीनुसार', src_urgent: 'तातडीचा डबा', src_timed: 'प्रतीक्षा मर्यादा', src_manual: 'हाताने विनंती',
  overdue: 'प्रतिसादाला उशीर', ackOverdue: 'स्वीकारायला उशीर',
  language: 'भाषा', signOut: 'साइन आउट', switchAccount: 'डेमो खाते बदला', role: 'भूमिका', area: 'सोपवलेला भाग', contractor: 'कंत्राटदार',
  help: 'मदत', notifications: 'सूचना', markAllRead: 'सर्व वाचले म्हणून नोंदवा', myHistory: 'माझा कामाचा इतिहास',
  signIn: 'साइन इन', userId: 'युजर आयडी किंवा ईमेल', password: 'पासवर्ड', show: 'दाखवा', hide: 'लपवा', exploreDemo: 'डेमो खाती पहा',
  roleWorker: 'संकलन कर्मचारी', roleContractor: 'कंत्राटदार', roleOfficial: 'महानगरपालिका अधिकारी', roleAdmin: 'प्रशासक',
  tagline: 'निरीक्षण. प्रतिसाद. समन्वय.', subtitle: 'परिसरातील कचरा संकलनासाठी प्रतिसादक्षम व्यवस्था.', getStarted: 'पुढे चला',
  list: 'यादी', map: 'नकाशा', all: 'सर्व', back: 'मागे', cancel: 'रद्द करा', save: 'जतन करा', sortUrgency: 'तातडी', sortSchedule: 'वेळापत्रक',
  ago: 'पूर्वी', minShort: 'मि.', reported: 'नोंदवले', device: 'उपकरण', offline: 'बंद',
};

const DICTS: Record<Lang, Partial<Record<TKey, string>>> = { en, hi, mr };
export const LANG_NAMES: Record<Lang, string> = { en: 'English', hi: 'हिन्दी', mr: 'मराठी' };

export function translate(lang: Lang, k: TKey): string {
  return DICTS[lang][k] ?? en[k];
}
export function useT() {
  const { lang } = useSession();
  return (k: TKey) => translate(lang, k);
}
