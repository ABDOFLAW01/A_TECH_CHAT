import { useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { api, connectSocket, setSession } from '../../services/api'
import { errorText } from '../../utils/chat'

export default function AuthScreen({ dark, onAuthenticated }) {
  const [contact, setContact] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [mode, setMode] = useState('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'register') {
        await api.post('/api/auth/register', { name, email: contact, password })
        setMode('verify')
      } else if (mode === 'forgot-request') {
        await api.post('/api/auth/password-reset/request', { email: contact })
        setMode('forgot-confirm')
        setError('إذا كان البريد مسجلًا ومؤكدًا، فستصلك تعليمات إعادة تعيين كلمة المرور.')
      } else if (mode === 'forgot-confirm') {
        await api.post('/api/auth/password-reset/confirm', {
          email: contact,
          code,
          newPassword,
        })
        setPassword('')
        setCode('')
        setNewPassword('')
        setMode('login')
        setError('تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.')
      } else if (mode === 'verify') {
        const { data } = await api.post('/api/auth/otp/verify', { email: contact, code })
        setSession(data.token, data.user)
        connectSocket(data.token)
        onAuthenticated(data.user)
      } else {
        const { data } = await api.post('/api/auth/login', { email: contact, password })
        setSession(data.token, data.user)
        connectSocket(data.token)
        onAuthenticated(data.user)
      }
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  async function resendCode() {
    setBusy(true)
    setError('')
    try {
      await api.post('/api/auth/otp/request', { email: contact })
      setError('تم إرسال رمز تحقق جديد إلى بريدك.')
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  async function switchToVerification() {
    setBusy(true)
    setError('')
    try {
      await api.post('/api/auth/otp/request', { email: contact })
      setMode('verify')
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={`auth-page ${dark ? 'dark' : ''}`} dir="rtl">
      <div className="auth-brand">
        <img src="/a_tech_chat_logo.png" alt="A_TECH_CHAT" />
        <span>A_TECH_CHAT</span>
      </div>
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-mark"><MessageCircle size={30} /></div>
        <h1>{
          mode === 'verify'
            ? 'أكد بريدك الإلكتروني'
            : mode === 'register'
              ? 'إنشاء حساب'
              : mode === 'forgot-request'
                ? 'نسيت كلمة المرور'
                : mode === 'forgot-confirm'
                  ? 'إعادة تعيين كلمة المرور'
                  : 'تسجيل الدخول'
        }</h1>
        <p>{mode === 'verify'
          ? `أدخل الرمز الذي وصلك على ${contact}`
          : mode === 'forgot-confirm'
            ? `أدخل رمز إعادة التعيين وكلمة المرور الجديدة للبريد ${contact}`
            : mode === 'forgot-request'
              ? 'سنرسل رمزًا لإعادة تعيين كلمة المرور إلى بريدك.'
              : 'الدخول محمي بكلمة مرور وتأكيد البريد الإلكتروني.'}</p>
        {mode === 'forgot-confirm' ? (
          <>
            <label>
              البريد الإلكتروني
              <input required type="email" value={contact} readOnly dir="ltr" />
            </label>
            <label>
              رمز إعادة التعيين
              <input autoFocus required maxLength={6} inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="••••••" dir="ltr" className="otp-input" />
            </label>
            <label>
              كلمة المرور الجديدة
              <input required minLength={10} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="10 أحرف على الأقل" dir="ltr" />
            </label>
          </>
        ) : mode === 'forgot-request' ? (
          <label>
            البريد الإلكتروني
            <input
              autoFocus
              required
              type="email"
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              placeholder="name@example.com"
              dir="ltr"
            />
          </label>
        ) : mode !== 'verify' ? (
          <>
            {mode === 'register' && (
              <label>
                الاسم
                <input required minLength={2} maxLength={50} value={name} onChange={(event) => setName(event.target.value)} placeholder="اسمك" />
              </label>
            )}
            <label>
              البريد الإلكتروني
              <input
                autoFocus
                required
                type="email"
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                placeholder="name@example.com"
                dir="ltr"
              />
            </label>
            <label>
              كلمة المرور
              <input
                required
                minLength={mode === 'register' ? 10 : 1}
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={mode === 'register' ? '10 أحرف على الأقل' : 'كلمة المرور'}
                dir="ltr"
              />
            </label>
          </>
        ) : (
          <label>
            رمز التحقق
            <input
              autoFocus
              required
              maxLength={6}
              inputMode="numeric"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              placeholder="••••••"
              dir="ltr"
              className="otp-input"
            />
          </label>
        )}
        {error && <div className="error-message">{error}</div>}
        <button className="primary-button auth-submit" disabled={busy}>
          {busy
            ? <span className="spinner" />
            : mode === 'verify'
              ? 'تأكيد البريد والدخول'
              : mode === 'register'
                ? 'إنشاء الحساب وإرسال الرمز'
                : mode === 'forgot-request'
                  ? 'إرسال رمز إعادة التعيين'
                  : mode === 'forgot-confirm'
                    ? 'تغيير كلمة المرور'
                    : 'تسجيل الدخول'}
        </button>
        {mode === 'verify' && (
          <>
            <button type="button" className="text-button" disabled={busy} onClick={resendCode}>إعادة إرسال رمز التحقق</button>
            <button type="button" className="text-button" onClick={() => setMode('register')}>العودة للتسجيل</button>
          </>
        )}
        {mode === 'forgot-request' || mode === 'forgot-confirm' ? (
          <button type="button" className="text-button" onClick={() => { setError(''); setCode(''); setNewPassword(''); setMode('login') }}>العودة لتسجيل الدخول</button>
        ) : mode !== 'verify' && (
          <button type="button" className="text-button" onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login') }}>
            {mode === 'login' ? 'إنشاء حساب جديد' : 'لديك حساب؟ تسجيل الدخول'}
          </button>
        )}
        {mode === 'login' && (
          <>
            <button type="button" className="text-button" disabled={busy} onClick={switchToVerification}>لم تؤكد بريدك؟ أرسل رمز التحقق</button>
            <button type="button" className="text-button" disabled={busy} onClick={() => { setError(''); setMode('forgot-request') }}>نسيت كلمة المرور؟</button>
          </>
        )}
      </form>
      <p className="auth-footnote">سيصلك رمز التحقق عبر بريدك الحقيقي بعد إعداد SMTP على السيرفر.</p>
    </main>
  )
}
