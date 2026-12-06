// The alert titles the database writes are English sentences with names in
// them, so a live alert's toast is rebuilt from its kind and translated here,
// the same way the notifications list builds its preview line.
export function alertToastText(t, note) {
  if (!note) return ''
  switch (note.kind) {
    case 'REQUEST':
      return t('Someone asked you for blood. Open your alerts to answer.')
    case 'ACCEPTED':
      return t('A donor accepted your request. Open your alerts to see their contact details.')
    case 'DECLINED':
      return t('A donor cannot help right now. Try another donor.')
    case 'MESSAGE':
      // For messages the title is the sender's name and the body is their text.
      return t('New message from {name}: {text}', { name: note.title || t('B Connect member'), text: note.body || '' })
    default:
      return note.title ? t(note.title) : t('You have a new alert.')
  }
}
