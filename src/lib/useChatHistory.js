import { useCallback, useEffect, useRef, useState } from 'react'
import { safeStorage } from './utils.js'

// The assistant's conversation is kept per account, so the next person who
// signs in on a shared phone never sees it. Signed-out chats live in memory only.
const CHAT_STORAGE_PREFIX = 'bconnect_ai_chat_v3:'
const MAX_STORED_MESSAGES = 40

export const chatStorageKey = (userId) => `${CHAT_STORAGE_PREFIX}${userId}`

function load(userId) {
  if (!userId) return null
  try {
    const parsed = JSON.parse(safeStorage.get(chatStorageKey(userId)) || 'null')
    if (!Array.isArray(parsed)) return null
    const valid = parsed.filter((m) => m && typeof m === 'object' && (m.role === 'user' || m.role === 'bot'))
    return valid.length ? valid.slice(-MAX_STORED_MESSAGES) : null
  } catch {
    return null
  }
}

/**
 * Messages for one account. When `userId` changes the conversation is
 * replaced by that account's own (or a fresh one), never carried over.
 */
export function useChatHistory(userId, makeInitial) {
  const owner = userId || null
  const [store, setStore] = useState(() => ({ owner, messages: load(owner) || makeInitial() }))

  // Adjusting state while rendering (React's documented pattern) means the
  // previous account's messages are never painted for the new one.
  let current = store
  if (store.owner !== owner) {
    current = { owner, messages: load(owner) || makeInitial() }
    setStore(current)
  }

  useEffect(() => {
    if (!store.owner) return
    safeStorage.set(chatStorageKey(store.owner), JSON.stringify(store.messages.slice(-MAX_STORED_MESSAGES)))
  }, [store])

  // An answer that arrives after the account changed is dropped, not added
  // to the next person's conversation.
  const setMessages = useCallback((update) => {
    setStore((prev) => (prev.owner !== owner ? prev : {
      ...prev,
      messages: typeof update === 'function' ? update(prev.messages) : update,
    }))
  }, [owner])

  return [current.messages, setMessages]
}

/**
 * Signing out (an account id becoming null) deletes that account's stored
 * conversation, so a shared phone keeps no trace of it. Used by the launcher,
 * which is always mounted, so this also works when the panel was never opened.
 */
export function useForgetChatOnSignOut(userId) {
  const previous = useRef(userId || null)
  useEffect(() => {
    const before = previous.current
    previous.current = userId || null
    if (before && !userId) safeStorage.remove(chatStorageKey(before))
  }, [userId])
}
