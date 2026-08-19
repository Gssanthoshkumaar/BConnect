import { statusLabel } from '../lib/pilotWorkflow.js'

const stages = ['DRAFT', 'REVIEWED', 'MATCHED', 'CONFIRMED', 'FULFILLED']

export default function RequestTimeline({ status }) {
  const currentIndex = stages.indexOf(status)
  return (
    <ol className="grid gap-2 sm:grid-cols-5" aria-label={`Request status: ${statusLabel(status)}`}>
      {stages.map((stage, index) => {
        const complete = currentIndex >= index
        return <li key={stage} className={`rounded-xl px-3 py-2 text-xs font-semibold ${complete ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{statusLabel(stage)}</li>
      })}
    </ol>
  )
}
