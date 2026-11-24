// Tamil for the page frame (header, menus, footer, mobile bar), tab titles
// and words used on many screens. Keys are the exact English text.
export default {
  // Header and menus
  'Skip to main content': 'முதன்மை உள்ளடக்கத்துக்குச் செல்லவும்',
  'Select city': 'நகரத்தைத் தேர்ந்தெடுக்கவும்',
  'Your city': 'உங்கள் நகரம்',
  'Detect my city': 'என் நகரத்தைக் கண்டறி',
  'Request blood': "இரத்தம் தேவை",
  'Notifications': 'அறிவிப்புகள்',
  'Notifications, {count} unread': 'அறிவிப்புகள், படிக்காதவை {count}',
  'Account menu': 'கணக்கு மெனு',
  'Your account': 'உங்கள் கணக்கு',
  'Profile & availability': 'சுயவிவரம் & கிடைக்கும் நிலை',
  'Settings': 'அமைப்புகள்',
  'Help & safety': 'உதவி & பாதுகாப்பு',
  'Log out': 'வெளியேறு',
  'Sign in': 'உள்நுழை',
  'Main': 'முதன்மை',
  'Home': 'முகப்பு',
  'Find blood': 'இரத்தம் தேடுங்கள்',
  'Dashboard': 'முகப்புப் பலகை',
  'Request': 'கோரிக்கை',
  'Account': 'கணக்கு',
  "Medical emergency? Don't wait for this site.": 'மருத்துவ அவசரமா? இந்தத் தளத்துக்காகக் காத்திருக்க வேண்டாம்.',
  'Emergency': 'அவசரம்',
  'Ambulance': 'ஆம்புலன்ஸ்',
  'Privacy': 'தனியுரிமை',
  'Terms': 'விதிமுறைகள்',
  'Mobile': 'மொபைல்',

  // Browser-tab titles (src/lib/routeTitles.js)
  'Find blood donors, fast': 'இரத்தக் கொடையாளர்களை விரைவாகக் கண்டறியுங்கள்',
  'Create account': 'கணக்கு உருவாக்கு',
  'Forgot password': 'கடவுச்சொல் மறந்துவிட்டது',
  'Reset password': 'கடவுச்சொல்லை மீட்டமை',
  'Profile and availability': 'சுயவிவரம் மற்றும் கிடைக்கும் நிலை',
  'Settings and help': 'அமைப்புகள் மற்றும் உதவி',
  'Coordinator': 'ஒருங்கிணைப்பாளர்',
  'Privacy and data use': 'தனியுரிமை மற்றும் தரவுப் பயன்பாடு',
  'Pilot terms': 'முன்னோட்ட விதிமுறைகள்',
  'Emergency and eligibility guidance': 'அவசர நிலை மற்றும் தகுதி வழிகாட்டல்',
  'Partner application': 'கூட்டாளர் விண்ணப்பம்',
  'Request details': 'கோரிக்கை விவரங்கள்',
  'Donor entry': 'கொடையாளர் பதிவு',
  'Page not found': 'பக்கம் கிடைக்கவில்லை',

  // Start-up, loading and crash screens
  'Connect. Donate. Save Lives.': 'இணையுங்கள். தானம் செய்யுங்கள். உயிர் காப்போம்.',
  'Preparing your emergency coordination dashboard…': 'உங்கள் அவசர ஒருங்கிணைப்புப் பலகை தயாராகிறது…',
  'Loading B Connect…': 'B Connect ஏற்றப்படுகிறது…',
  'Something went wrong on this page': 'இந்தப் பக்கத்தில் ஏதோ தவறு நடந்தது',
  'Your details are safe. Try again, or go back to the home page. In a medical emergency, call 112 or 108 now.': 'உங்கள் விவரங்கள் பாதுகாப்பாக உள்ளன. மீண்டும் முயலுங்கள், அல்லது முகப்புப் பக்கத்துக்குச் செல்லுங்கள். மருத்துவ அவசரத்தில் இப்போதே 112 அல்லது 108 ஐ அழையுங்கள்.',
  'Try again': 'மீண்டும் முயலுங்கள்',
  'Go to home page': 'முகப்புப் பக்கத்துக்குச் செல்',

  // Shared words and messages (src/lib/utils.js friendlyError and others)
  'Something went wrong. Please try again.': 'ஏதோ தவறு நடந்தது. மீண்டும் முயலுங்கள்.',
  'You appear to be offline. Check your connection and try again.': 'நீங்கள் இணைய இணைப்பில் இல்லை எனத் தெரிகிறது. இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள்.',
  'You do not have permission to do that. Sign in again and retry.': 'அதைச் செய்ய உங்களுக்கு அனுமதி இல்லை. மீண்டும் உள்நுழைந்து முயலுங்கள்.',
  'This was already submitted. Refresh to see it.': 'இது ஏற்கனவே சமர்ப்பிக்கப்பட்டது. பார்க்கப் பக்கத்தைப் புதுப்பியுங்கள்.',
  'Cancel': 'ரத்து செய்',
  'Back': 'பின்செல்',
  'Retry': 'மீண்டும் முயல்',
  'Close': 'மூடு',
  'Loading…': 'ஏற்றப்படுகிறது…',
}

// English texts that reach t() through a variable (labels kept in arrays,
// messages returned by src/lib) instead of a literal t('…') call. The
// translation checker cannot see those calls, so they are listed here.
export const INDIRECT = [
  // PageShell navigation arrays
  'Home', 'Find blood', 'Dashboard', 'Request', 'Account',
  // Browser-tab titles (src/lib/routeTitles.js)
  'Find blood donors, fast', 'Sign in', 'Create account', 'Forgot password', 'Reset password', 'Notifications',
  'Profile and availability', 'Settings and help', 'Coordinator', 'Privacy and data use', 'Pilot terms',
  'Emergency and eligibility guidance', 'Partner application', 'Request details', 'Donor entry', 'Page not found',
  'Request blood', 'Help & safety',
  // friendlyError() in src/lib/utils.js
  'Something went wrong. Please try again.', 'You appear to be offline. Check your connection and try again.',
  'You do not have permission to do that. Sign in again and retry.', 'This was already submitted. Refresh to see it.',
  // Common words, kept for the screens that pass them through variables
  'Cancel', 'Back', 'Retry', 'Close', 'Loading…',
]
