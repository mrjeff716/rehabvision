// CopyButton.jsx — copies text and says whether it worked (on screen and to
// screen readers). `failed`: what to say when the browser refuses.

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useSite } from '../../i18n/site'

export default function CopyButton({ text, label, done, failed, className = 'btn-secondary' }) {
  const s = useSite().share
  const [state, setState] = useState('') // '' | 'done' | 'failed'
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState('done')
      setTimeout(() => setState(''), 2500)
    } catch {
      setState('failed')
    }
  }
  return (
    <>
      <button type="button" className={`${className} whitespace-normal`} onClick={copy}>
        {state === 'done' ? <Check aria-hidden /> : <Copy aria-hidden />} {state === 'done' ? (done ?? s.copiedShort) : label}
      </button>
      <span role="status" className={state === 'failed' ? 'basis-full text-sm font-semibold text-danger' : 'sr-only'}>
        {state === 'failed' ? (failed ?? s.copyFailedShort) : state === 'done' ? (done ?? s.copiedShort) : ''}
      </span>
    </>
  )
}
