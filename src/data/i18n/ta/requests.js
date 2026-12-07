// Tamil for the person-to-person request screens (request form, Find blood, Request blood, dashboard). Keys are the exact English text.
export default {
  // Request dialog (src/components/RequestDonorDialog.jsx)
  'Ask {name} for blood': '{name} அவர்களிடம் இரத்தம் கேளுங்கள்',
  'Ask {count} donors for blood': '{count} கொடையாளர்களிடம் இரத்தம் கேளுங்கள்',
  'To: {names}': 'பெறுநர்: {names}',
  'To: {names} and {count} more': 'பெறுநர்: {names} மற்றும் இன்னும் {count} பேர்', // new
  'Requests sent to {count} donors. You will get an alert as each one answers.': '{count} கொடையாளர்களுக்குக் கோரிக்கை அனுப்பப்பட்டது. ஒவ்வொருவரும் பதில் அளிக்கும்போது உங்களுக்கு அறிவிப்பு வரும்.', // new
  'Sending {done} of {total}…': '{total} இல் {done} அனுப்பப்படுகிறது…', // new
  'Donate only at a licensed blood bank or hospital. Never pay or accept money for blood.': 'உரிமம் பெற்ற இரத்த வங்கியிலோ மருத்துவமனையிலோ மட்டுமே தானம் செய்யுங்கள். இரத்தத்துக்குப் பணம் கொடுக்கவோ வாங்கவோ கூடாது.',
  'Request sent to {name}. You will get an alert when they answer.': '{name} அவர்களுக்குக் கோரிக்கை அனுப்பப்பட்டது. அவர் பதிலளித்ததும் உங்களுக்கு அறிவிப்பு வரும்.',
  'Open alerts': 'அறிவிப்புகளைத் திற',
  'Done': 'முடிந்தது',
  'Blood group needed': 'தேவையான இரத்த வகை',
  'Choose': 'தேர்ந்தெடுங்கள்',
  'Units (1–10)': 'யூனிட்கள் (1–10)',
  'Hospital or blood bank name': 'மருத்துவமனை அல்லது இரத்த வங்கியின் பெயர்',
  'Date needed': 'தேவைப்படும் தேதி',
  'Time (India)': 'நேரம் (இந்திய நேரம்)',
  'Message (optional)': 'செய்தி (விருப்பம்)',
  'For example, the patient’s ward or the best time to reach you. No medical records.': 'எ.கா. நோயாளியின் வார்டு, உங்களை அழைக்க ஏற்ற நேரம். மருத்துவப் பதிவுகள் வேண்டாம்.',
  '{count} of {limit} characters': '{count} / {limit} எழுத்துகள்',
  'Not sent to {name}: {reason}': '{name} அவர்களுக்கு அனுப்பப்படவில்லை: {reason}',
  'Sending…': 'அனுப்பப்படுகிறது…',
  'Send request': 'கோரிக்கை அனுப்பு',
  'Send {count} requests': '{count} கோரிக்கைகளை அனுப்பு',
  // Form errors (kept in English in state, translated when shown)
  'Choose the blood group needed.': 'தேவையான இரத்த வகையைத் தேர்ந்தெடுங்கள்.',
  'Choose 1 to 10 units.': '1 முதல் 10 யூனிட்கள் வரை தேர்ந்தெடுங்கள்.',
  'Choose the city of the hospital.': 'மருத்துவமனை உள்ள நகரத்தைத் தேர்ந்தெடுங்கள்.',
  'Enter the city of the hospital (2 to 80 characters).': 'மருத்துவமனை உள்ள நகரத்தை உள்ளிடுங்கள் (2 முதல் 80 எழுத்துகள்).',
  'Other city / type manually': 'வேறு நகரம் / நீங்களே தட்டச்சு செய்யுங்கள்',
  'Choose the date.': 'தேதியைத் தேர்ந்தெடுங்கள்.',
  'Please fix the {count} highlighted fields.': 'குறிக்கப்பட்ட {count} புலங்களைச் சரிசெய்யுங்கள்.',
  'Please fix the highlighted field: {error}': 'குறிக்கப்பட்ட புலத்தைச் சரிசெய்யுங்கள்: {error}',
  'The request could not be sent. Try again.': 'கோரிக்கையை அனுப்ப முடியவில்லை. மீண்டும் முயலுங்கள்.',
  // Messages from send_donation_request in the database
  'Complete your profile before sending a request': 'கோரிக்கை அனுப்பும் முன் உங்கள் சுயவிவரத்தை நிறைவு செய்யுங்கள்',
  'Choose another donor': 'வேறு கொடையாளரைத் தேர்ந்தெடுங்கள்',
  'This donor is not available right now. Try another donor.': 'இந்தக் கொடையாளர் இப்போது கிடைக்கவில்லை. வேறு கொடையாளரை முயலுங்கள்.',
  'You have blocked this person. Unblock them in Settings to send a request.': "நீங்கள் இவரைத் தடுத்துள்ளீர்கள். கோரிக்கை அனுப்ப அமைப்புகளில் தடையை நீக்குங்கள்.",
  'Choose a valid blood group': 'சரியான இரத்த வகையைத் தேர்ந்தெடுங்கள்',
  'Units must be between 1 and 10': 'யூனிட்கள் 1 முதல் 10 வரை இருக்க வேண்டும்',
  'Enter the hospital or blood bank where the donation will happen': 'தானம் நடக்கும் மருத்துவமனை அல்லது இரத்த வங்கியை உள்ளிடுங்கள்',
  'Enter the city': 'நகரத்தை உள்ளிடுங்கள்',
  'Choose a time in the next 30 days': 'அடுத்த 30 நாட்களுக்குள் ஒரு நேரத்தைத் தேர்ந்தெடுங்கள்',
  'That time has already passed. Choose a later time.': 'அந்த நேரம் ஏற்கெனவே கடந்துவிட்டது. பிந்தைய நேரத்தைத் தேர்ந்தெடுங்கள்.', // new
  'Keep the message under 500 characters': 'செய்தியை 500 எழுத்துகளுக்குள் வைத்திருங்கள்',
  'You already have an open request with this donor': 'இந்தக் கொடையாளரிடம் ஏற்கனவே ஒரு கோரிக்கை நடப்பில் உள்ளது',
  'Too many requests are waiting for an answer. Wait for a reply or cancel one.': 'பதிலுக்காகக் காத்திருக்கும் கோரிக்கைகள் அதிகம். பதிலுக்குக் காத்திருங்கள் அல்லது ஒன்றை ரத்து செய்யுங்கள்.',
  'Too many requests today. Try again tomorrow, or contact a blood bank directly.': 'இன்று அதிகமான கோரிக்கைகள். நாளை முயலுங்கள், அல்லது இரத்த வங்கியை நேரடியாகத் தொடர்புகொள்ளுங்கள்.',

  // Find blood and donor entry
  "Choose the patient's blood group to see compatible donors. Donors are listed only if they chose to be, and their contact details stay private until they accept your request.": 'இரத்த வகையைத் தேர்ந்தெடுங்கள். விரும்பியவர்கள் மட்டுமே பட்டியலில்; அவர் ஏற்கும் வரை தொடர்பு விவரங்கள் தனிப்பட்டவை.',
  'Request {name}': '{name} — கோரிக்கை',
  'Requested': 'கோரப்பட்டது',
  'You already have an open request with this donor.': 'இந்தக் கொடையாளரிடம் ஏற்கனவே ஒரு கோரிக்கை நடப்பில் உள்ளது.',
  'Try another city or clear the filters. For urgent needs, contact a nearby blood bank directly.': 'வேறு நகரத்தை முயலுங்கள் அல்லது வடிகட்டிகளை நீக்குங்கள். அவசரத் தேவைக்கு அருகிலுள்ள இரத்த வங்கியை நேரடியாகத் தொடர்புகொள்ளுங்கள்.',
  'Ask this donor for help': 'இந்தக் கொடையாளரிடம் உதவி கேளுங்கள்',
  'Send a short request. If the donor accepts, you both see each other’s contact details and can chat. Until then, no phone number, address or email is shared.': 'சுருக்கமான கோரிக்கை அனுப்புங்கள். கொடையாளர் ஏற்றால், இருவரும் தொடர்பு விவரங்களைப் பார்த்து உரையாடலாம். அதுவரை எண், முகவரி, மின்னஞ்சல் எதுவும் பகிரப்படாது.',

  // Request blood (src/pages/RequestBloodPage.jsx)
  'Choose the blood group, then ask as many compatible donors as you need. Each donor decides whether to accept.': 'இரத்த வகையைத் தேர்ந்தெடுத்து, தேவையான அளவு பொருந்தும் கொடையாளர்களிடம் நேரடியாகக் கேளுங்கள். ஏற்பதா என்பதை ஒவ்வொருவரும் முடிவு செய்வார்.', // new
  'Who needs blood': 'யாருக்கு இரத்தம் தேவை',
  'City where blood is needed': 'இரத்தம் தேவைப்படும் நகரம்',
  'Donors in this city are listed first.': 'இந்த நகரக் கொடையாளர்கள் முதலில் காட்டப்படுவார்கள்.',
  'Choose donors': 'கொடையாளர்களைத் தேர்ந்தெடுங்கள்', // new
  'Choose all ({count})': 'அனைவரையும் தேர்ந்தெடு ({count})', // new
  'Clear choice': 'தேர்வை நீக்கு', // new
  'Choose the blood group first.': 'முதலில் இரத்த வகையைத் தேர்ந்தெடுங்கள்.',
  'No available donors can give to this blood group right now.': 'இந்த இரத்த வகைக்குத் தரக்கூடிய கொடையாளர்கள் இப்போது யாரும் இல்லை.',
  'Contact a nearby blood bank directly. They keep their own stock and donor lists.': 'அருகிலுள்ள இரத்த வங்கியை நேரடியாகத் தொடர்புகொள்ளுங்கள். அவர்களிடம் சொந்த இருப்பும் கொடையாளர் பட்டியலும் உண்டு.',
  'Compatible donors who are available. Contact details stay private until a donor accepts.': 'கிடைக்கும், பொருந்தும் கொடையாளர்கள். கொடையாளர் ஏற்கும் வரை தொடர்பு விவரங்கள் தனிப்பட்டவை.',
  'Donors to ask': 'கேட்க வேண்டிய கொடையாளர்கள்',
  'Already asked': 'ஏற்கனவே கேட்டுள்ளீர்கள்',
  'Send the request': 'கோரிக்கையை அனுப்புங்கள்',
  '{count} chosen. Up to {max} requests can wait for an answer at once.': '{count} தேர்ந்தெடுக்கப்பட்டது. ஒரே நேரத்தில் {max} கோரிக்கைகள் வரை பதிலுக்காகக் காத்திருக்கலாம்.', // new
  '{count} chosen': '{count} தேர்ந்தெடுக்கப்பட்டது', // new
  'Request selected donors': 'தேர்ந்தெடுத்தவர்களிடம் கேளுங்கள்',
  'Each donor you choose gets an alert.': 'நீங்கள் தேர்ந்தெடுக்கும் ஒவ்வொருவருக்கும் அறிவிப்பு செல்லும்.',
  'If a donor accepts, you both see contact details and can chat.': 'கொடையாளர் ஏற்றால், இருவரும் தொடர்பு விவரங்களைப் பார்த்து உரையாடலாம்.',
  'See requests you sent': 'நீங்கள் அனுப்பிய கோரிக்கைகளைப் பாருங்கள்',

  // Dashboard
  'Ask donors directly': 'கொடையாளர்களிடம் நேரடியாகக் கேளுங்கள்',
  'Requests I sent': 'நான் அனுப்பிய கோரிக்கைகள்',
  'You have not asked anyone yet.': 'நீங்கள் இன்னும் யாரிடமும் கேட்கவில்லை.',
  'Requests for me': 'எனக்கு வந்த கோரிக்கைகள்',
  'No one has asked you yet. Requests from people who need your blood group appear here.': 'இன்னும் யாரும் உங்களிடம் கேட்கவில்லை. உங்கள் இரத்த வகை தேவைப்படுவோரின் கோரிக்கைகள் இங்கே தோன்றும்.',
  'People who need blood can find you in the directory.': 'இரத்தம் தேவைப்படுவோர் உங்களைப் பட்டியலில் காணலாம்.',
  '{waiting} waiting · {total} total': 'காத்திருப்பவை {waiting} · மொத்தம் {total}',
  'Needed by {date}': 'தேவைப்படும் நேரம்: {date}',
  'Answer {name}': '{name} — பதிலளி',
  'Answer': 'பதிலளி',
  'Open conversation with {name}': '{name} உடன் உரையாடலைத் திற',
  'Open conversation': 'உரையாடலைத் திற',
}

// English texts this area passes to t() through a variable, not a literal.
export const INDIRECT = [
  // RequestDonorDialog field errors and summary
  'Choose the blood group needed.', 'Choose 1 to 10 units.', 'Choose the city of the hospital.', 'Choose the date.',
  'Enter the city of the hospital (2 to 80 characters).',
  'Please fix the {count} highlighted fields.', 'Please fix the highlighted field: {error}',
  // friendlyError() fallback and send_donation_request messages passed on by it
  'The request could not be sent. Try again.',
  'Sign in first', 'Enter your two-step verification code first',
  'Complete your profile before sending a request', 'Choose another donor',
  'This donor is not available right now. Try another donor.', 'You have blocked this person. Unblock them in Settings to send a request.',
  'Choose a valid blood group', 'Units must be between 1 and 10',
  'Enter the hospital or blood bank where the donation will happen', 'Enter the city',
  'Choose a time in the next 30 days', 'That time has already passed. Choose a later time.', 'Keep the message under 500 characters',
  'You already have an open request with this donor',
  'Too many requests are waiting for an answer. Wait for a reply or cancel one.',
  'Too many requests today. Try again tomorrow, or contact a blood bank directly.',
  // Dashboard status chips and counterpart() fallback names (translated in chat.js)
  'Waiting', 'Accepted', 'Declined', 'Closed', 'Donor', 'B Connect member',
]
