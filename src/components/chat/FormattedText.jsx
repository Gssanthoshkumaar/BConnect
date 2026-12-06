// The small piece of Markdown the assistant uses: **bold**, *italic*, line
// breaks and "* " / "- " bullets. Any other asterisk is dropped rather than
// shown, and nothing is ever rendered as HTML.
const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g

function renderInline(line, keyPrefix) {
  return line.split(INLINE).map((part, i) => {
    const key = `${keyPrefix}-${i}`
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return <strong key={key} className="font-semibold">{part.slice(2, -2)}</strong>
    }
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) {
      return <em key={key}>{part.slice(1, -1)}</em>
    }
    return part ? <span key={key}>{part.replace(/\*/g, '')}</span> : null
  })
}

export default function FormattedText({ text }) {
  const lines = String(text || '').split('\n')
  return (
    <span>
      {lines.map((rawLine, i) => {
        const line = rawLine.replace(/^(\s*)[*-]\s+/, '$1• ')
        return (
          <span key={i}>
            {renderInline(line, i)}
            {i < lines.length - 1 && <br />}
          </span>
        )
      })}
    </span>
  )
}
