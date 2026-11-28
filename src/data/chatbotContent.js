/**
 * Bilingual (English + Tamil) guided content & dynamic suggestions
 * for the B Connect Smart AI Blood Assistant.
 */

export const QUICK_ACTIONS = [
  {
    id: 'eligibility',
    en: 'Am I eligible to donate?',
    ta: 'நான் இரத்த தானம் செய்ய தகுதியானவரா?',
    descEn: 'Quick educational screening',
    descTa: 'பொதுவான தகுதி வழிகாட்டி',
  },
  {
    id: 'guide',
    en: 'How to use B Connect?',
    ta: 'B Connect பயன்படுத்துவது எப்படி?',
    descEn: 'Step-by-step app guide',
    descTa: 'செயலி வழிகாட்டல்',
  },
  {
    id: 'emergency',
    en: 'Emergency blood request',
    ta: 'அவசர இரத்தக் கோரிக்கை',
    descEn: 'Urgent donor matching',
    descTa: 'அவசர தானியர் தேடல்',
  },
  {
    id: 'bloodbanks',
    en: 'Nearby blood banks',
    ta: 'அருகிலுள்ள இரத்த வங்கிகள்',
    descEn: 'Verified centres & directions',
    descTa: 'சரிபார்க்கப்பட்ட மையங்கள்',
  },
]

export const HOW_TO_TOPICS = {
  summary: {
    titleEn: 'App summary',
    titleTa: 'செயலி சுருக்கம்',
    bodyEn:
      'B Connect is a free, private blood donation coordination platform. It connects patients directly with compatible, opted-in blood donors without exposing private contact details until a donor accepts.',
    bodyTa:
      'B Connect என்பது இலவச, பாதுகாப்பான இரத்த தான ஒருங்கிணைப்பு தளமாகும். தானியர் ஏற்றுக்கொள்ளும் வரை தனிப்பட்ட தொடர்பு விவரங்களை வெளியிடாமல் நோயாளிகளைத் தகுதியான தானியர்களுடன் இணைக்கிறது.',
    route: '/',
    ctaEn: 'Go to Home',
    ctaTa: 'முகப்புக்குச் செல்',
  },
  register: {
    titleEn: 'Donor registration guide',
    titleTa: 'தானியர் பதிவு வழிகாட்டி',
    bodyEn:
      '1) Tap Sign in → Sign up (or Continue with Google). 2) Enter your name, phone (+91…), date of birth (18+), blood group, and city. 3) Turn Availability ON in your Profile to appear in donor search.',
    bodyTa:
      '1) Sign in → Sign up (அல்லது Google) தேர்ந்தெடுக்கவும். 2) பெயர், தொலைபேசி (+91…), பிறந்த தேதி (18+), இரத்த வகை, நகரம் ஆகியவற்றை உள்ளிடவும். 3) சுயவிவரத்தில் Availability-ஐ ON செய்யவும்.',
    route: '/register',
    ctaEn: 'Register as donor',
    ctaTa: 'தானியராகப் பதிவு செய்',
  },
  request: {
    titleEn: 'Blood request guide',
    titleTa: 'இரத்தக் கோரிக்கை வழிகாட்டி',
    bodyEn:
      'Open "Request blood", pick the patient’s blood group and city, select up to 3 compatible donors, enter hospital name, units, and deadline, then submit. Or use "Emergency blood request" right here.',
    bodyTa:
      '"Request blood" பக்கத்தில் நோயாளியின் இரத்த வகை மற்றும் நகரத்தைத் தேர்ந்தெடுத்து, 3 தானியர்கள் வரை தேர்வு செய்து, மருத்துவமனை, யூனிட்கள் மற்றும் நேரத்தை உள்ளிட்டு அனுப்பலாம்.',
    route: '/request-blood',
    ctaEn: 'Open Request blood',
    ctaTa: 'இரத்தக் கோரிக்கை பக்கம்',
  },
  search: {
    titleEn: 'Donor search guide',
    titleTa: 'தானியர் தேடல் வழிகாட்டி',
    bodyEn:
      'Go to "Find blood" to filter opted-in donors by patient blood group and city. Compatible donor groups (e.g., O- for all groups) are matched automatically.',
    bodyTa:
      '"Find blood" பக்கத்தில் நோயாளியின் இரத்த வகை மற்றும் நகரத்தின் அடிப்படையில் தானியர்களைத் தேடலாம். பொருத்தமான இரத்த வகைகள் தானாகவே காட்டப்படும்.',
    route: '/find-blood',
    ctaEn: 'Open Find blood',
    ctaTa: 'தானியர் தேடல் பக்கம்',
  },
  tracking: {
    titleEn: 'Request tracking guide',
    titleTa: 'கோரிக்கை கண்காணிப்பு வழிகாட்டி',
    bodyEn:
      'Visit Dashboard or Notifications to see live status (Waiting, Accepted, Declined, Closed) via real-time updates. Once accepted, you can view contact details and chat directly.',
    bodyTa:
      'Dashboard அல்லது Notifications பக்கத்தில் உங்கள் கோரிக்கையின் நேரடி நிலையை (Waiting, Accepted, Declined, Closed) பார்க்கலாம். ஏற்றுக்கொண்ட பிறகு தொடர்பு விவரம் மற்றும் அரட்டை திறக்கும்.',
    route: '/dashboard',
    ctaEn: 'Open Dashboard',
    ctaTa: 'டாஷ்போர்டு திற',
  },
}

export const DYNAMIC_SUGGESTIONS = {
  welcome: {
    en: ['How often can I donate?', 'What is my blood group?', 'Blood donation preparation'],
    ta: ['எத்தனை நாட்களுக்கு ஒருமுறை தானம் செய்யலாம்?', 'என் இரத்த வகை என்ன?', 'இரத்த தானத்திற்கு முன் தயாரிப்பு'],
  },
  eligibility: {
    en: ['How often can I donate?', 'Blood donation preparation', 'How to use B Connect?'],
    ta: ['எத்தனை நாட்களுக்கு ஒருமுறை தானம் செய்யலாம்?', 'இரத்த தானத்திற்கு முன் தயாரிப்பு', 'B Connect பயன்படுத்துவது எப்படி?'],
  },
  guide: {
    en: ['Find nearby donors', 'Emergency blood request', 'Check my request status'],
    ta: ['அருகிலுள்ள தானியர்களைக் காண்க', 'அவசர இரத்தக் கோரிக்கை', 'என் கோரிக்கை நிலையைப் பார்'],
  },
  emergency: {
    en: ['Check my request status', 'Nearby blood banks', 'Find nearby donors'],
    ta: ['என் கோரிக்கை நிலையைப் பார்', 'அருகிலுள்ள இரத்த வங்கிகள்', 'அருகிலுள்ள தானியர்களைக் காண்க'],
  },
  bloodbanks: {
    en: ['Emergency blood request', 'Find nearby donors', 'Contact a blood bank'],
    ta: ['அவசர இரத்தக் கோரிக்கை', 'அருகிலுள்ள தானியர்களைக் காண்க', 'இரத்த வங்கியைத் தொடர்பு கொள்'],
  },
}
