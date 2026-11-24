// Tamil translations, keyed by the exact English text shown in the app.
// Downloaded only when someone chooses Tamil. Anything missing stays English.
// Have a native Tamil speaker review new entries before release.
import common, { INDIRECT as commonIndirect } from './common.js'
import auth, { INDIRECT as authIndirect } from './auth.js'
import browse, { INDIRECT as browseIndirect } from './browse.js'
import account, { INDIRECT as accountIndirect } from './account.js'

export default { ...common, ...auth, ...browse, ...account }

// Used only by scripts/check-translations.mjs.
export const INDIRECT = [...commonIndirect, ...authIndirect, ...browseIndirect, ...accountIndirect]
