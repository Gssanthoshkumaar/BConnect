import { describe, expect, it } from 'vitest'
import { documentTitle, titleFor } from './routeTitles.js'

describe('page titles', () => {
  it('gives every page its own browser-tab title', () => {
    expect(documentTitle('/find-blood')).toBe('Find blood · B Connect')
    expect(titleFor('/messages/abc')).toBe('Conversation')
    expect(titleFor('/donor/abc')).toBe('Donor entry')
    expect(titleFor('/no-such-page')).toBe('Page not found')
  })
})
