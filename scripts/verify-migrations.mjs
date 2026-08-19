import { readFile } from 'node:fs/promises'

const migrations = [
  {
    file: 'supabase/migrations/20260814163946_bconnect_security_baseline.sql',
    required: ['enable row level security', 'donor_directory'],
  },
  {
    file: 'supabase/migrations/20260814172516_pilot_coordination.sql',
    required: [
      'pilot_organizations',
      'coordinator_memberships',
      'request_consents',
      'match_approvals',
      'request_audit_log',
      'enable row level security',
    ],
  },
]

for (const migration of migrations) {
  const contents = (await readFile(migration.file, 'utf8')).toLowerCase()
  const missing = migration.required.filter((term) => !contents.includes(term))
  if (missing.length) {
    throw new Error(`${migration.file} is missing required safeguards: ${missing.join(', ')}`)
  }
  console.log(`verified ${migration.file}`)
}
