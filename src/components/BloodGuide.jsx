import { useT } from '../lib/i18n.js'
import { BLOOD_GROUPS, compatibleDonorGroups } from '../lib/utils'

// English keys; translated at render so a language switch updates them.
const eligibility = [
  ['Age', '18 to 65 years'],
  ['Weight', 'At least 45 kg'],
  ['Haemoglobin', 'At least 12.5 g/dL'],
  ['Gap between donations', '3 months (men), 4 months (women)'],
]

// Reference information shown on the Help & safety page.
export default function BloodGuide() {
  const t = useT()
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <section aria-labelledby="compat-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <h2 id="compat-heading" className="text-lg font-bold text-slate-900">{t('Who can give red cells to whom')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('The hospital always cross-matches before a transfusion.')}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[300px] text-left text-sm">
            <caption className="sr-only">{t('Compatible donor blood groups for each patient blood group')}</caption>
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th scope="col" className="py-2 pr-4 font-semibold">{t('Patient')}</th>
                <th scope="col" className="py-2 font-semibold">{t('Can receive from')}</th>
              </tr>
            </thead>
            <tbody>
              {BLOOD_GROUPS.map((group) => (
                <tr key={group} className="border-b border-slate-100 last:border-0">
                  <th scope="row" className="py-2.5 pr-4">
                    <span className="inline-flex h-8 w-12 items-center justify-center rounded-md bg-red-50 font-bold text-red-700">{group}</span>
                  </th>
                  <td className="py-2.5">
                    <span className="flex flex-wrap gap-1.5">
                      {compatibleDonorGroups(group).map((donor) => (
                        <span key={donor} className="rounded-md border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">{donor}</span>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="eligibility-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <h2 id="eligibility-heading" className="text-lg font-bold text-slate-900">{t('Can I donate?')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('General guidance for whole-blood donation in India (NBTC). The blood bank confirms on the day.')}</p>
        <dl className="mt-4 divide-y divide-slate-100">
          {eligibility.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 py-3 text-sm">
              <dt className="text-slate-600">{t(label)}</dt>
              <dd className="text-right font-semibold text-slate-900">{t(value)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
