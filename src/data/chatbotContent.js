/**
 * Content for B Connect Assist.
 * Everything here is answered in the browser: none of it costs an API call.
 * Text is stored in English (the translation key) and translated with t() at
 * render, so switching language re-renders earlier messages too. The Tamil is
 * in src/data/i18n/ta/assistant.js, where every string here is listed in INDIRECT.
 * Voice: a calm volunteer. Short plain sentences, "you", no hype, little bold.
 */

// Labels for every action a row or a pill can run (src/lib/chatIntents.js).
// Server answers may only name the ids in src/data/chatbotSuggestions.js.
export const ACTION_LABELS = {
  eligibility: 'Am I eligible to donate?',
  donation_gap: 'How often can I donate?',
  blood_group: 'Blood groups and compatibility',
  preparation: 'How do I get ready to donate?',
  how_to_use: 'How does B Connect work?',
  find_donors: 'Find donors',
  request_status: 'Check my requests',
  blood_banks: 'Nearby blood banks',
  emergency_request: 'Request blood',
  open_request_blood: 'Open Request blood',
  open_dashboard: 'Open Dashboard',
  open_profile: 'Open my profile',
  open_settings: 'Open Settings',
  open_alerts: 'Open my alerts',
  sign_in: 'Sign in or create an account',
  complete_profile: 'Finish my profile',
  guide_find: 'How do I find donors?',
  guide_choose_donor: 'How do I choose a donor?',
  guide_request: 'How do I send a request?',
  guide_after_accept: 'What happens after a donor accepts?',
  guide_availability: 'How do I hide myself from search?',
  guide_language: 'How do I change the language?',
  guide_delete: 'How do I delete my data?',
  guide_two_step: 'How do I turn on two-step verification?',
  more: 'More options',
}

// The page each navigation action opens, and its name in "Opening {page}.".
export const NAV_TARGETS = {
  find_donors: { path: '/find-blood', page: 'Find blood' },
  open_request_blood: { path: '/request-blood', page: 'Request blood' },
  open_dashboard: { path: '/dashboard', page: 'Dashboard' },
  open_profile: { path: '/profile', page: 'Profile' },
  open_settings: { path: '/settings', page: 'Settings' },
  open_alerts: { path: '/notifications', page: 'Notifications' },
  sign_in: { path: '/login', page: 'Sign in' },
  complete_profile: { path: '/complete-profile', page: 'Complete your profile' },
}

export const WELCOME_NAMED = "Hi {name}, I'm B Connect Assist. How can I help today?"
export const WELCOME_TEXT = "Hi, I'm B Connect Assist. Ask me anything about giving or finding blood."
export const MENU_PROMPT = 'What would you like to do?'

// One line under the greeting, chosen from what is going on right now.
export const CONTEXT_HINTS = {
  profile_incomplete: 'Your profile isn’t finished yet. Once it is, you can find donors and send requests.',
  unread_alerts: 'You have new alerts waiting.',
  open_requests: 'Some of your requests are still waiting for an answer.',
  find_blood: 'Choose the patient’s blood group and city to see donors who can help.',
  profile: 'Your availability switch is on this page.',
  settings: 'Language, two-step verification and your data are all in Settings.',
}

// Fixed answers. `go` adds a "Take me there" button for that page. The
// donation gap matches src/components/BloodGuide.jsx: 3 months (men), 4 months (women).
export const LOCAL_ANSWERS = {
  donation_gap: {
    text: 'Leave at least 3 months (men) or 4 months (women) between whole-blood donations. The blood bank will confirm the right gap for you.',
    suggestions: ['eligibility', 'preparation'],
  },
  blood_group: {
    text: 'There are 8 main groups: O+, O-, A+, A-, B+, B-, AB+ and AB-. O- can give red cells to anyone, and AB+ can receive from anyone. If you don’t know your group, any blood bank or lab can test it.',
    suggestions: ['find_donors', 'eligibility'],
  },
  preparation: {
    text: 'Sleep well, eat a light meal and drink plenty of water before you go, and take a photo ID. Skip alcohol for 24 hours. Afterwards, rest for 10–15 minutes and avoid heavy lifting that day.',
    suggestions: ['eligibility', 'blood_banks'],
  },
  how_to_use: {
    text: 'You find donors whose blood group matches and send your request straight to them. If a donor accepts, you both see each other’s contact details and can chat. The donation itself happens at a blood bank or hospital.',
    suggestions: ['guide_request', 'guide_after_accept'],
  },
  guide_find: {
    text: 'Open Find blood and choose the patient’s blood group and city. You’ll see donors who can give to that group. Their phone numbers stay hidden until they accept a request.',
    suggestions: ['guide_choose_donor', 'guide_request'],
    go: '/find-blood',
  },
  guide_choose_donor: {
    text: 'Start with donors in or near the patient’s city. You can ask as many donors as you need, and you’ll see each answer on your dashboard.',
    suggestions: ['guide_request', 'guide_after_accept'],
  },
  guide_request: {
    text: 'On Request blood, pick the matching donors you want to ask, add the hospital, the units needed and when, then send. Each donor can accept or decline.',
    suggestions: ['guide_after_accept', 'request_status'],
    go: '/request-blood',
  },
  guide_after_accept: {
    text: 'Once a donor accepts, you both see each other’s name, phone and email, and you can chat. An address is shown only if that person chose to share it.',
    suggestions: ['request_status'],
    go: '/notifications',
  },
  guide_availability: {
    text: 'On your profile, tap the availability switch to hide yourself. While you’re hidden, nobody can send you a request. You can list yourself again any time.',
    suggestions: ['donation_gap'],
    go: '/profile',
  },
  guide_language: {
    text: 'Use the language button at the top of the page or in this chat, or choose it in Settings. Your choice is saved on this device.',
    suggestions: [],
    go: '/settings',
  },
  guide_delete: {
    text: 'In Settings, under your data, you can download a copy or delete your account. Deleting waits until none of your requests are still open.',
    suggestions: ['guide_two_step'],
    go: '/settings',
  },
  guide_two_step: {
    text: 'In Settings, turn on two-step verification and scan the code with an authenticator app, such as Google Authenticator. After that, each log-in asks for a 6-digit code.',
    suggestions: ['guide_delete'],
    go: '/settings',
  },
}

// The assistant's first line when a conversation or a card starts.
export const FLOW_INTROS = {
  eligibility: 'Let’s check quickly. It’s only a guide; the blood bank decides.',
  emergency: 'If a life is at risk, call 112 or 108 first.',
  bloodbanks: 'Share your location, or type a city, district or PIN code.',
  status: 'Here are the requests you sent and the latest answer from each donor.',
}

// The short questions and answers of the two conversations (src/lib/chatFlows.js).
export const FLOW_TEXT = {
  askLast: 'When did you last give blood?',
  askSex: 'Are you a man or a woman? Men can give every 3 months, women every 4.',
  askAge: 'How old are you?',
  askWeight: 'And your weight, in kg?',
  askHealth: 'In the last 6 months, have you had a fever, infection, surgery, pregnancy, a tattoo or piercing, or taken medicine?',
  askGroup: 'Which blood group does the patient need?',
  askCity: 'Which city is the patient in?',
  askHospital: 'Which hospital or blood bank?',
  askUnits: 'How many units are needed?',
  askUrgency: 'How soon is it needed?',
  notCaught: 'Sorry, I didn’t catch that.',
  tooSoonBoth: 'It’s a bit too soon. Men can give again in about {men} weeks, women in about {women} weeks.',
  tooSoonWomen: 'It’s a bit too soon. Women need 4 months between donations, so wait about {weeks} more weeks.',
  checkWithDoctor: 'Then please check with a doctor or the blood bank’s doctor first. They’ll tell you if you need to wait.',
  mayDonate: 'Good news: you may be able to donate! The blood bank does a quick health check, including haemoglobin, on the day.',
  stopped: 'Okay, stopped. Ask me anything else.',
  notSent: 'Okay, I won’t send it.',
  languageChanged: 'Okay, language changed.',
}

// Health and danger: shown as a card, whatever else the answer says.
export const SAFETY_TEXT = {
  emergency: 'This sounds like an emergency. Call 108 for an ambulance or 112 now, or go to the nearest hospital.',
  doctor: 'This is a health question, so I can’t judge the risk safely. Please talk to a doctor, or the blood bank’s doctor, before you donate.',
}

// Pills shown after a card's result.
export const FLOW_SUGGESTIONS = {
  eligibility: ['donation_gap', 'preparation'],
  emergency: ['request_status', 'blood_banks'],
}

// Reasons from evaluateDonationEligibility (src/lib/chatbotApi.js), by code.
export const ELIGIBILITY_REASONS = {
  age: 'Donors usually need to be 18 to 65 years old.',
  weight: 'Donors usually need to weigh at least 45 kg.',
  gap: 'Leave at least 3 months (men) or 4 months (women) between whole-blood donations.',
  health: 'A recent fever, infection, medicine, surgery or pregnancy, or a tattoo or piercing in the last 6 months, can mean waiting a while.',
}

export const ELIGIBILITY_DISCLAIMER =
  'This is only a guide, not a promise. The blood bank decides after its own health check, including haemoglobin.'

// Shown as the request's status in the chat, matching the Dashboard's names.
export const REQUEST_STATUS_LABELS = {
  PENDING: 'Waiting',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  CANCELLED: 'Closed',
}
