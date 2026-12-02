'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { contact } from '@/content/site'

const ENDPOINT = (process.env.NEXT_PUBLIC_ENQUIRY_ENDPOINT || 'https://leads.fxopspro.com/api/v1/ingest').trim()
const FORM_KEY = (process.env.NEXT_PUBLIC_LEADS_FORM_KEY || 'frm_live_yCtVWN4m_rIDLdfOCfuihJcZcNjYY-t3').trim()
const FORM_NAME = 'enquiry'
const TIMEOUT_MS = 15000
const MAX = { name: 100, company: 120, email: 254, phone: 24, message: 4000 } as const
const NAME_RE = /^[\p{L}][\p{L}\s'’.-]*$/u
const COMPANY_RE = /^[\p{L}\p{N}][\p{L}\p{N}\s&.,'’()\/-]*$/u
const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,24}$/
const PHONE_RE = /^\+?[\d\s().-]{7,24}$/
const CONTROL_RE = /[\p{C}]/u
const MSG_CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
const URL_RE = /(?:https?:\/\/|www\.)/i
const REPEAT_RE = /(.)\1{4,}/u

const f = contact.form
type Field = 'name' | 'company' | 'email' | 'phone' | 'interest' | 'message' | 'consent'
type Errors = Partial<Record<Field, string>>
type Status = 'idle' | 'sending' | 'sent' | 'failed' | 'offline'
interface SubmittedEnquiry {
  name: string
  email: string
  interest: string
}

const isValidEmail = (v: string) => {
  if (v.length > MAX.email || CONTROL_RE.test(v) || !EMAIL_RE.test(v)) return false
  const local = v.slice(0, v.indexOf('@'))
  return local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..')
}

const isValidPhone = (v: string) => {
  if (!PHONE_RE.test(v)) return false
  const digits = v.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15 && !/^(\d)\1+$/.test(digits)
}

const validate = (d: FormData): Errors => {
  const s = (k: Field) => String(d.get(k) ?? '').trim()
  const e: Errors = {}

  const name = s('name')
  if (!name) e.name = f.errors.required
  else if (name.length > MAX.name) e.name = f.errors.long
  else if (
    name.length < 2 ||
    CONTROL_RE.test(name) ||
    !NAME_RE.test(name) ||
    (name.match(/\p{L}/gu)?.length ?? 0) < 2 ||
    REPEAT_RE.test(name)
  ) {
    e.name = f.errors.name
  }

  const company = s('company')
  if (company) {
    if (company.length > MAX.company) e.company = f.errors.long
    else if (
      company.length < 2 ||
      CONTROL_RE.test(company) ||
      URL_RE.test(company) ||
      !COMPANY_RE.test(company) ||
      (company.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 2
    ) {
      e.company = f.errors.company
    }
  }

  const email = s('email')
  if (!email) e.email = f.errors.required
  else if (!isValidEmail(email)) e.email = f.errors.email

  const phone = s('phone')
  if (phone && !isValidPhone(phone)) e.phone = f.errors.phone

  const interest = s('interest')
  if (!interest || !(f.interests as readonly string[]).includes(interest)) e.interest = f.errors.required

  const message = s('message')
  if (!message) e.message = f.errors.required
  else if (message.length > MAX.message) e.message = f.errors.long
  else if (message.length < 10) e.message = f.errors.messageMin
  else if (MSG_CONTROL_RE.test(message) || (message.match(/\p{L}/gu)?.length ?? 0) < 3) {
    e.message = f.errors.messageInvalid
  }

  if (!d.get('consent')) e.consent = f.errors.consent
  return e
}

const input =
  'mt-2 min-h-12 w-full rounded-xl border border-stone-50/15 bg-graphite-950 px-4 py-3 text-[16px] leading-snug text-fg outline-none transition-colors placeholder:text-muted hover:border-stone-50/30 focus-visible:border-accent aria-invalid:border-[#ff8a80]'

export function ContactForm() {
  const uid = useId()
  const [errors, setErrors] = useState<Errors>({})
  const [status, setStatus] = useState<Status>('idle')
  const [submitted, setSubmitted] = useState<SubmittedEnquiry | null>(null)
  const doneHeadingRef = useRef<HTMLHeadingElement>(null)
  const id = (k: Field) => `${uid}-${k}`

  useEffect(() => {
    if (status === 'sent' && submitted) {
      doneHeadingRef.current?.focus()
    }
  }, [status, submitted])

  const onBlur = (k: Field, form: HTMLFormElement | null) => {
    if (!form) return
    const e = validate(new FormData(form))
    setErrors((p) => ({ ...p, [k]: e[k] }))
  }

  const onChange = (k: Field, form: HTMLFormElement | null) => {
    if (!form || !errors[k]) return
    const e = validate(new FormData(form))
    setErrors((p) => ({ ...p, [k]: e[k] }))
  }

  const resetForm = () => {
    setSubmitted(null)
    setErrors({})
    setStatus('idle')
  }

  const onSubmit = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    if (status === 'sending') return
    const form = ev.currentTarget
    const data = new FormData(form)
    const e = validate(data)
    setErrors(e)
    const bad = Object.keys(e)[0] as Field | undefined
    if (bad) return form.querySelector<HTMLElement>(`#${CSS.escape(id(bad))}`)?.focus()

    const summary: SubmittedEnquiry = {
      name: String(data.get('name') ?? '').trim(),
      email: String(data.get('email') ?? '').trim(),
      interest: String(data.get('interest') ?? '').trim(),
    }

    if (String(data.get('_hp') ?? '').trim()) {
      form.reset()
      setSubmitted(summary)
      setStatus('sent')
      return
    }
    if (!ENDPOINT || !FORM_KEY) return setStatus('offline')

    setStatus('sending')
    try {
      const fields = Object.fromEntries(
        [...data]
          .filter(([k]) => k !== '_hp' && k !== '_form_key' && k !== '_form_name')
          .map(([k, v]): [string, string] => [k, String(v).trim()])
          .filter(([, v]) => v.length > 0),
      )
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Form-Key': FORM_KEY,
        },
        body: JSON.stringify({ _form_name: FORM_NAME, ...fields }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!res.ok) throw new Error(String(res.status))
      const payload = (await res.json().catch(() => null)) as { ok?: boolean } | null
      if (payload?.ok === false) throw new Error('rejected')
      form.reset()
      setSubmitted(summary)
      setStatus('sent')
    } catch {
      setStatus('failed')
    }
  }

  const err = (k: Field) =>
    errors[k] ? (
      <p id={`${id(k)}-err`} className="label mt-2 text-[#ff8a80]">
        {errors[k]}
      </p>
    ) : null

  const a11y = (k: Field) => ({
    id: id(k),
    name: k,
    'aria-invalid': !!errors[k] || undefined,
    'aria-describedby': errors[k] ? `${id(k)}-err` : undefined,
  })

  const text = (k: 'name' | 'company' | 'email' | 'phone', type: string, auto: string, req = false) => (
    <div className="col-span-12 md:col-span-6">
      <label htmlFor={id(k)} className="label text-muted">
        {f.fields[k]}
        {req && <span aria-hidden="true"> *</span>}
      </label>
      <input
        {...a11y(k)}
        type={type}
        inputMode={type === 'email' ? 'email' : type === 'tel' ? 'tel' : undefined}
        autoComplete={auto}
        minLength={k === 'name' || k === 'company' ? 2 : undefined}
        maxLength={MAX[k]}
        required={req}
        className={input}
        onBlur={(e) => onBlur(k, e.currentTarget.form)}
        onChange={(e) => onChange(k, e.currentTarget.form)}
      />
      {err(k)}
    </div>
  )

  if (status === 'sent' && submitted) {
    return (
      <div role="status" className="flex flex-col items-start py-4">
        <span className="grid size-12 place-items-center rounded-2xl border border-teal-500/35 bg-teal-500/12 text-accent">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </span>
        <h3 ref={doneHeadingRef} tabIndex={-1} className="display h-md mt-5 scroll-mt-28 text-fg outline-none">
          {f.confirmed.title}
        </h3>
        <p className="mt-3 max-w-[48ch] text-[15px] leading-relaxed text-muted">
          {f.confirmed.thanks} <strong className="font-medium text-fg">{submitted.name}</strong>.{' '}
          {f.confirmed.received} <strong className="font-medium text-fg">{submitted.interest}</strong>{' '}
          {f.confirmed.replyTo} <span className="font-mono text-fg">{submitted.email}</span>.
        </p>
        <dl className="mt-6 grid w-full gap-4 rounded-xl border border-stone-50/10 bg-graphite-950/75 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="label text-muted">{f.confirmed.interestLabel}</dt>
            <dd className="mt-1 font-medium text-fg">{submitted.interest}</dd>
          </div>
          <div>
            <dt className="label text-muted">{f.confirmed.emailLabel}</dt>
            <dd className="mt-1 break-all font-mono text-fg">{submitted.email}</dd>
          </div>
        </dl>
        <button type="button" onClick={resetForm} className="btn-outline label mt-7 min-h-12 w-full justify-center sm:w-auto">
          {f.confirmed.again}
        </button>
      </div>
    )
  }

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      aria-labelledby={`${uid}-title`}
      className="grid-12 relative gap-y-8"
    >
      <h3 id={`${uid}-title`} className="label col-span-12 text-accent">
        {f.title}
      </h3>
      {text('name', 'text', 'name', true)}
      {text('company', 'text', 'organization')}
      {text('email', 'email', 'email', true)}
      {text('phone', 'tel', 'tel')}

      <div className="col-span-12">
        <label htmlFor={id('interest')} className="label text-muted">
          {f.fields.interest}
          <span aria-hidden="true"> *</span>
        </label>
        <select
          {...a11y('interest')}
          required
          defaultValue=""
          className={`${input} appearance-none [&>option]:bg-graphite-950`}
          onBlur={(e) => onBlur('interest', e.currentTarget.form)}
          onChange={(e) => onChange('interest', e.currentTarget.form)}
        >
          <option value="" disabled>
            {f.choose}
          </option>
          {f.interests.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        {err('interest')}
      </div>

      <div className="col-span-12">
        <label htmlFor={id('message')} className="label text-muted">
          {f.fields.message}
          <span aria-hidden="true"> *</span>
        </label>
        <textarea
          {...a11y('message')}
          required
          rows={5}
          minLength={10}
          maxLength={MAX.message}
          className={`${input} resize-y`}
          onBlur={(e) => onBlur('message', e.currentTarget.form)}
          onChange={(e) => onChange('message', e.currentTarget.form)}
        />
        {err('message')}
      </div>

      <div className="absolute -left-[9999px]" aria-hidden="true">
        <input type="text" name="_hp" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="col-span-12">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-muted">
          <input
            {...a11y('consent')}
            type="checkbox"
            value="yes"
            required
            className="mt-1 size-5 shrink-0 accent-teal-500"
            onChange={(e) => onBlur('consent', e.currentTarget.form)}
          />
          <span className="text-[15px] leading-snug">{f.fields.consent}</span>
        </label>
        {err('consent')}
      </div>

      {(status === 'failed' || status === 'offline') && (
        <p role="alert" className="col-span-12 rounded-xl border border-[#ff8a80]/35 bg-[#ff8a80]/10 px-4 py-3 text-sm text-fg">
          {status === 'failed' ? f.failed : f.offline}
        </p>
      )}

      <div className="col-span-12 flex flex-wrap items-center gap-4 sm:gap-6">
        <button
          type="submit"
          disabled={status === 'sending'}
          className="btn-outline label min-h-12 w-full justify-center disabled:opacity-50 sm:w-auto"
        >
          {status === 'sending' ? f.sending : f.submit}
        </button>
      </div>
    </form>
  )
}
