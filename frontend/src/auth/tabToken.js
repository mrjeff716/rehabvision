// =============================================================================
// tabToken.js — the login token, kept per browser tab.
// The token is saved in localStorage (shared by every tab) so a reload stays
// logged in. But each open tab keeps using the account it loaded with: before,
// logging in as a patient in another tab silently switched a physio's tab to
// that account, and its uploads failed with "Only physio accounts can do this".
// =============================================================================

export function tabToken(storage, key) {
  let token = null
  try { token = storage?.getItem(key) ?? null } catch { /* storage blocked */ }
  return {
    get: () => token,
    set(value) {
      token = value ?? null
      try {
        if (token == null) storage?.removeItem(key)
        else storage?.setItem(key, token)
      } catch { /* storage blocked: this tab still works */ }
    },
    // A 'storage' event from another tab: logging out of this same account
    // there logs this tab out too. Another account's login is ignored.
    onStorage(e) {
      // (key null = all site storage was cleared)
      if (e.key === null || (e.key === key && e.newValue == null && e.oldValue === token)) token = null
    },
  }
}
