import { useState } from 'react'
import { api, getSessionToken, setSession } from '../../services/api'
import { errorText } from '../../utils/chat'

const stages = [
  ['primary_1', 'الصف الأول الابتدائي', 'Grade 1'],
  ['primary_2', 'الصف الثاني الابتدائي', 'Grade 2'],
  ['primary_3', 'الصف الثالث الابتدائي', 'Grade 3'],
  ['primary_4', 'الصف الرابع الابتدائي', 'Grade 4'],
  ['primary_5', 'الصف الخامس الابتدائي', 'Grade 5'],
  ['primary_6', 'الصف السادس الابتدائي', 'Grade 6'],
  ['preparatory_1', 'الصف الأول الإعدادي', 'Grade 7'],
  ['preparatory_2', 'الصف الثاني الإعدادي', 'Grade 8'],
  ['preparatory_3', 'الصف الثالث الإعدادي', 'Grade 9'],
  ['secondary_1', 'الصف الأول الثانوي', 'Grade 10'],
  ['secondary_2', 'الصف الثاني الثانوي', 'Grade 11'],
  ['secondary_3', 'الصف الثالث الثانوي', 'Grade 12'],
  ['university', 'الجامعة', 'University'],
]

export default function EducationStageSetup({ language, onComplete }) {
  const [stage, setStage] = useState('primary_1')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const arabic = language === 'ar'

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.patch('/api/users/me/education-stage', { stage })
      setSession(getSessionToken(), data.user)
      onComplete(data.user)
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="education-stage-setup" dir={arabic ? 'rtl' : 'ltr'}>
      <form className="education-stage-card" onSubmit={submit}>
        <img src="/a_tech_chat_logo.png" alt="A_TECH_CHAT" />
        <h1>{arabic ? 'اختر مرحلتك التعليمية' : 'Choose your education stage'}</h1>
        <p>{arabic
          ? 'نستخدم المرحلة لعرض زملائك والمصادر التعليمية المناسبة فقط.'
          : 'Your stage helps us show only your classmates and relevant learning resources.'}</p>
        <label>
          {arabic ? 'المرحلة التعليمية' : 'Education stage'}
          <select value={stage} onChange={(event) => setStage(event.target.value)}>
            {stages.map(([value, arabicLabel, englishLabel]) => (
              <option key={value} value={value}>{arabic ? arabicLabel : englishLabel}</option>
            ))}
          </select>
        </label>
        {error && <div className="error-message" role="alert">{error}</div>}
        <button className="primary-button" disabled={busy}>
          {busy ? (arabic ? 'جارٍ الحفظ…' : 'Saving…') : (arabic ? 'متابعة' : 'Continue')}
        </button>
      </form>
    </main>
  )
}
