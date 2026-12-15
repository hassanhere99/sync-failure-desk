import type { FormEvent } from 'react'
import type { NewFailure } from '../domain/types'

interface Props {
  saving: boolean
  onSubmit: (input: NewFailure) => Promise<boolean>
}

export function LogFailureForm({ saving, onSubmit }: Props) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const text = (name: string) => String(data.get(name) ?? '').trim()
    await onSubmit({
      recordRef: text('recordRef'),
      sourceSystem: text('sourceSystem'),
      targetSystem: text('targetSystem'),
      httpStatus: text('httpStatus') ? Number(text('httpStatus')) : null,
      message: text('message'),
    })
  }

  // The pattern stops values that are only spaces, which `required` accepts.
  const notBlank = { required: true, pattern: '.*\\S.*' }

  return (
    <form className="log-form" onSubmit={submit}>
      <label>Record<input name="recordRef" maxLength={100} {...notBlank} /></label>
      <label>Source system<input name="sourceSystem" maxLength={100} {...notBlank} /></label>
      <label>Target system<input name="targetSystem" maxLength={100} {...notBlank} /></label>
      <label>HTTP status (if any)<input name="httpStatus" type="number" min={100} max={599} /></label>
      <label className="wide">Error message<input name="message" maxLength={2000} {...notBlank} /></label>
      <button disabled={saving}>Save failure</button>
    </form>
  )
}
