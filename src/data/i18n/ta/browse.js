// Tamil for the browse screens. Keys are the exact English text.
export default {
  // Home page
  // The heading is split around the red word; Tamil puts the verb last.
  'Find blood donors,': "இரத்தக் கொடையாளர்கள்,",
  'fast': "உடனே",
  "Choose the patient's blood group to find compatible donors and ask them directly.": "நோயாளியின் இரத்த வகையைத் தேர்ந்தெடுத்து, பொருந்தும் கொடையாளர்களிடம் நேரடியாகக் கேளுங்கள்.",
  "Patient's blood group": 'நோயாளியின் இரத்த வகை',
  'Can receive from': 'பெறக்கூடிய வகைகள்',
  'City': 'நகரம்',
  'City (optional)': 'நகரம் (விருப்பத்தேர்வு)',
  'Find donors': 'கொடையாளர் தேடல்',
  'Choose the patient’s blood group.': 'நோயாளியின் இரத்த வகையைத் தேர்ந்தெடுங்கள்.',
  'Use my current city': 'என் தற்போதைய நகரத்தைப் பயன்படுத்து',
  'Get started': 'தொடங்குங்கள்',
  'Ask a compatible donor directly.': 'பொருந்தும் கொடையாளரிடம் நேரடியாகக் கேளுங்கள்.',
  'Donor availability': 'கொடையாளர் கிடைக்கும் நிலை',
  'Become a donor': 'கொடையாளராகுங்கள்',
  'Choose whether people can send you requests.': 'உங்களுக்குக் கோரிக்கை அனுப்பலாமா என்பதைத் தேர்ந்தெடுங்கள்.',
  'Register in a few minutes.': 'சில நிமிடங்களில் பதிவு செய்யுங்கள்.',
  'How it works': 'இது எப்படிச் செயல்படுகிறது',
  'Find a donor': 'கொடையாளரைத் தேடுங்கள்',
  'Send a request': 'கோரிக்கை அனுப்புங்கள்',
  'Connect': 'இணையுங்கள்',
  'Search by blood group and city.': 'இரத்த வகை, நகரம் மூலம் தேடுங்கள்.',
  'The donor gets an alert and can accept or decline.': 'கொடையாளருக்கு அறிவிப்பு வரும்; அவர் ஏற்கலாம் அல்லது மறுக்கலாம்.',
  'After they accept, you can call or chat and meet at a blood bank.': 'அவர் ஏற்றதும் அழைக்கலாம் அல்லது அரட்டையடிக்கலாம்; இரத்த வங்கியில் சந்திக்கலாம்.',
  'Who can donate, and blood compatibility': 'யார் தானம் செய்யலாம், இரத்தப் பொருத்தம்',

  // Quote carousel chrome (the quotes themselves are already bilingual)
  'carousel': 'மாறும் வாசகங்கள்',
  'Words on giving blood': 'இரத்த தானம் பற்றிய வாசகங்கள்',
  'Choose a quote': 'ஒரு வாசகத்தைத் தேர்ந்தெடுங்கள்',
  'Quote {number} of {total}': 'வாசகம் {number} / {total}',

  // Dashboard
  'Welcome back': 'மீண்டும் வருக',
  'Hello, {name}': 'வணக்கம், {name}',
  'Hello': 'வணக்கம்',
  'New blood request': 'புதிய இரத்தக் கோரிக்கை',
  'Quick actions': 'விரைவுச் செயல்கள்',
  'Search by blood group': 'இரத்த வகை மூலம் தேடுங்கள்',
  'Alerts': 'அறிவிப்புகள்',
  '{count} unread': 'படிக்காதவை {count}',
  'All caught up': 'புதிதாக எதுவும் இல்லை',
  'Profile': 'சுயவிவரம்',
  'Listed as donor': 'கொடையாளராகப் பட்டியலில் உள்ளீர்கள்',
  'Not listed as donor': 'கொடையாளராகப் பட்டியலில் இல்லை',
  'Loading your requests…': 'உங்கள் கோரிக்கைகள் ஏற்றப்படுகின்றன…',
  'Check your connection and try again.': 'இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள்.',
  '{count} unit': '{count} யூனிட்',
  '{count} units': '{count} யூனிட்கள்',
  'Donor status': 'கொடையாளர் நிலை',
  'Listed as available': 'கிடைப்பவராகப் பட்டியலில் உள்ளீர்கள்',
  'Not listed': 'பட்டியலில் இல்லை',
  'You are hidden from the directory.': 'நீங்கள் பட்டியலில் மறைக்கப்பட்டுள்ளீர்கள்.',
  'Manage availability': 'கிடைக்கும் நிலையை நிர்வகி',
  'List me as a donor': 'என்னைக் கொடையாளராகப் பட்டியலிடு',
  'Urgent medical help?': "அவசர உதவியா?",
  'B Connect is not an emergency service.': "இது அவசர சேவை அல்ல.",
  'Call': 'அழையுங்கள்:',
  'or': 'அல்லது',
  ', or go to the nearest hospital.': " அல்லது மருத்துவமனைக்குச் செல்லுங்கள்.",
  // Urgency levels as stored on a request (shown on request cards)
  'CRITICAL': 'உயிர் ஆபத்து',
  'HIGH': 'அதிக அவசரம்',
  'MEDIUM': 'மிதமான அவசரம்',
  'LOW': 'குறைந்த அவசரம்',

  // Request status (src/lib/pilotWorkflow.js statusLabel)
  'Awaiting coordinator review': 'ஒருங்கிணைப்பாளர் பரிசீலனைக்குக் காத்திருக்கிறது',
  'Reviewed by the partner': 'கூட்டாளரால் பரிசீலிக்கப்பட்டது',
  'Donor match under confirmation': 'கொடையாளர் பொருத்தம் உறுதிசெய்யப்படுகிறது',
  'Match confirmed': 'பொருத்தம் உறுதிசெய்யப்பட்டது',
  'Donation fulfilled': 'தானம் நிறைவேற்றப்பட்டது',
  'Request cancelled': 'கோரிக்கை ரத்து செய்யப்பட்டது',
  'Status unavailable': 'நிலை தெரியவில்லை',

  // List errors (src/lib/useAppData.js)
  'The donor directory could not be loaded.': 'கொடையாளர் பட்டியலை ஏற்ற முடியவில்லை.',
  'Your requests could not be loaded.': 'உங்கள் கோரிக்கைகளை ஏற்ற முடியவில்லை.',
  'Notifications could not be loaded.': 'அறிவிப்புகளை ஏற்ற முடியவில்லை.',

  // Find blood
  'Search': 'தேடல்',
  'Any': 'எதுவும்',
  'can help': 'பேர் உதவலாம்',
  'donor': 'கொடையாளர்',
  'donors': 'கொடையாளர்கள்',
  'An {group} patient can receive from': '{group} நோயாளி பெறக்கூடிய வகைகள்',
  'A {group} patient can receive from': '{group} நோயாளி பெறக்கூடிய வகைகள்',
  'Any city': 'எந்த நகரமும்',
  'Use my city ({city})': 'என் நகரத்தைப் பயன்படுத்து ({city})',
  'Clear all filters': 'எல்லா வடிகட்டிகளையும் நீக்கு',
  'This does not mean there are no donors. Check your connection and retry.': 'கொடையாளர்கள் இல்லை என்று இதற்குப் பொருள் இல்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள்.',
  'Loading the donor directory…': 'கொடையாளர் பட்டியல் ஏற்றப்படுகிறது…',
  'Donors who can give to an {group} patient': '{group} நோயாளிக்குக் கொடுக்கக்கூடிய கொடையாளர்கள்',
  'Donors who can give to a {group} patient': '{group} நோயாளிக்குக் கொடுக்கக்கூடிய கொடையாளர்கள்',
  'All available donors': 'கிடைக்கும் அனைத்துக் கொடையாளர்களும்',
  'City not shared': 'நகரம் பகிரப்படவில்லை',
  'Available': 'கிடைக்கிறார்',
  'Unavailable': 'கிடைக்கவில்லை',
  'View entry': 'பதிவைப் பார்',
  'Show more ({count} left)': 'மேலும் காட்டு (இன்னும் {count})',
  'No available donors match these filters.': 'இந்த வடிகட்டிகளுக்குப் பொருந்தும் கொடையாளர்கள் யாரும் இல்லை.',
  'Clear filters': 'வடிகட்டிகளை நீக்கு',
  'Donation suitability is always confirmed by the hospital or blood bank, not by this directory.': 'தானம் செய்யத் தகுதியானவரா என்பதை எப்போதும் மருத்துவமனை அல்லது இரத்த வங்கியே உறுதிசெய்யும், இந்தப் பட்டியல் அல்ல.',

  // Donor entry
  'The donor directory could not be loaded': 'கொடையாளர் பட்டியலை ஏற்ற முடியவில்லை',
  'This does not mean the donor is gone. Check your connection and retry.': 'கொடையாளர் நீக்கப்பட்டார் என்று இதற்குப் பொருள் இல்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள்.',
  'Loading donor entry…': 'கொடையாளர் பதிவு ஏற்றப்படுகிறது…',
  'Donor not found': 'கொடையாளர் கிடைக்கவில்லை',
  'This donor may no longer be listed as available.': 'இந்தக் கொடையாளர் இப்போது கிடைப்பவராகப் பட்டியலில் இல்லாமல் இருக்கலாம்.',
  'Back to Find blood': 'இரத்தம் தேடலுக்குத் திரும்பு',
  'Donor directory entry': 'கொடையாளர் பட்டியல் பதிவு',
  'Availability': 'கிடைக்கும் நிலை',
  'Not yet reviewed': 'இன்னும் பரிசீலிக்கப்படவில்லை',
  'Can donate red cells to': 'இவர்களுக்கு இரத்தச் சிவப்பணுக்களைத் தரலாம்',

  // Notifications
  '{count} unread.': 'படிக்காதவை {count}.',
  'You’re all caught up.': 'புதிதாக எதுவும் இல்லை.',
  'Refresh': 'புதுப்பி',
  'Live updates are unavailable right now. Use Refresh to check for new alerts.': 'நேரலைப் புதுப்பிப்புகள் இப்போது கிடைக்கவில்லை. புதிய அறிவிப்புகளைப் பார்க்க “புதுப்பி” பொத்தானைப் பயன்படுத்துங்கள்.',
  'Could not update notifications.': 'அறிவிப்புகளைப் புதுப்பிக்க முடியவில்லை.',
  'Please try again.': 'மீண்டும் முயலுங்கள்.',
  'Loading notifications…': 'அறிவிப்புகள் ஏற்றப்படுகின்றன…',
  'You have no notifications right now.': 'இப்போது உங்களுக்கு அறிவிப்புகள் எதுவும் இல்லை.',
  // Relative times (src/lib/utils.js formatRelativeTime)
  'Recently': 'சமீபத்தில்',
  'Just now': 'இப்போதுதான்',
  '{count} min ago': '{count} நிமிடம் முன்',
  '{count} h ago': '{count} மணி நேரம் முன்',
  '{count} d ago': '{count} நாள் முன்',

  // Page not found
  "This page doesn't exist": 'இந்தப் பக்கம் இல்லை',
  'Check the address, or head back to continue using B Connect.': 'முகவரியைச் சரிபார்க்கவும், அல்லது B Connect-ஐத் தொடர்ந்து பயன்படுத்தத் திரும்பிச் செல்லுங்கள்.',
  'Go home': 'முகப்புக்குச் செல்',
  'Go to dashboard': 'முகப்புப் பலகைக்குச் செல்',

  // Blood guide (Help & safety page)
  'Who can give red cells to whom': 'யார் யாருக்கு இரத்தச் சிவப்பணுக்களைத் தரலாம்',
  'The hospital always cross-matches before a transfusion.': 'இரத்தம் ஏற்றும் முன் மருத்துவமனை எப்போதும் குறுக்குப் பொருத்தப் பரிசோதனை செய்யும்.',
  'Compatible donor blood groups for each patient blood group': 'ஒவ்வொரு நோயாளி இரத்த வகைக்கும் பொருந்தக்கூடிய கொடையாளர் இரத்த வகைகள்',
  'Patient': 'நோயாளி',
  'Can I donate?': 'நான் தானம் செய்யலாமா?',
  'General guidance for whole-blood donation in India (NBTC). The blood bank confirms on the day.': 'இந்தியாவில் முழு இரத்த தானத்துக்கான பொது வழிகாட்டல் (NBTC). தானம் செய்யும் நாளில் இரத்த வங்கி உறுதிசெய்யும்.',
  'Age': 'வயது',
  '18 to 65 years': '18 முதல் 65 வயது வரை',
  'Weight': 'எடை',
  'At least 45 kg': 'குறைந்தது 45 கிலோ',
  'Haemoglobin': 'ஹீமோகுளோபின்',
  'At least 12.5 g/dL': 'குறைந்தது 12.5 g/dL',
  'Gap between donations': 'இரண்டு தானங்களுக்கு இடையிலான இடைவெளி',
  '3 months (men), 4 months (women)': '3 மாதங்கள் (ஆண்கள்), 4 மாதங்கள் (பெண்கள்)',

  // Connection banner and toast
  'You are offline. Do not rely on B Connect for urgent coordination until your connection returns.': 'நீங்கள் இணைய இணைப்பில் இல்லை. இணைப்பு திரும்பும் வரை அவசர ஒருங்கிணைப்புக்கு B Connect-ஐ நம்ப வேண்டாம்.',
  'Low-data mode detected. Images and non-essential activity are kept minimal.': 'குறைந்த டேட்டா பயன்முறை கண்டறியப்பட்டது. படங்களும் அவசியமில்லாத செயல்பாடுகளும் குறைவாக வைக்கப்படுகின்றன.',
  'Dismiss message': 'செய்தியை மூடு',
}

// English texts this area passes to t() through a variable, not a literal.
export const INDIRECT = [
  // HomePage: error kept in state, and the "How it works" steps array
  'Choose the patient’s blood group.',
  'Find a donor', 'Send a request', 'Connect',
  'Search by blood group and city.', 'The donor gets an alert and can accept or decline.',
  'After they accept, you can call or chat and meet at a blood bank.',
  // request.emergency_level values
  'CRITICAL', 'HIGH', 'MEDIUM', 'LOW',
  // statusLabel() in src/lib/pilotWorkflow.js
  'Awaiting coordinator review', 'Reviewed by the partner', 'Donor match under confirmation', 'Match confirmed',
  'Donation fulfilled', 'Request cancelled', 'Status unavailable',
  // dataStatus.*.error in src/lib/useAppData.js
  'The donor directory could not be loaded.', 'Your requests could not be loaded.', 'Notifications could not be loaded.',
  // donor.availability values
  'Unavailable',
  // friendlyError() fallback on the notifications page
  'Please try again.',
  // formatRelativeTime() in src/lib/utils.js
  'Just now',
  // BloodGuide eligibility table
  'Age', '18 to 65 years', 'Weight', 'At least 45 kg', 'Haemoglobin', 'At least 12.5 g/dL',
  'Gap between donations', '3 months (men), 4 months (women)',
]
