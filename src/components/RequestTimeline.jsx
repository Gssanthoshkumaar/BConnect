import { statusLabel } from '../lib/pilotWorkflow.js'

const stages = ['DRAFT', 'REVIEWED', 'MATCHED', 'CONFIRMED', 'FULFILLED']

export default function RequestTimeline({ status }) {
  if (status === 'CANCELLED') {
    return <p className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">{statusLabel('CANCELLED')}</p>
  }
  // Legacy "OPEN" requests predate the pilot workflow and sit at the first stage.
  const currentIndex = stages.indexOf(status === 'OPEN' ? 'DRAFT' : status)
  return (
    <ol className="grid gap-2 sm:grid-cols-5" aria-label={`Request status: ${statusLabel(status)}`}>
      {stages.map((stage, index) => {
        const complete = currentIndex >= index
        return (
          <li key={stage} aria-current={currentIndex === index ? 'step' : undefined} className={`rounded-xl px-3 py-2 text-xs font-semibold ${complete ? 'bg-red-700 text-white' : 'bg-slate-100 text-slate-600'}`}>
            {statusLabel(stage)}
          </li>
        )
      })}
    </ol>
  )
}
