import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Eye, EyeOff, Moon, Sun } from 'lucide-react'
import { api, connectSocket, setSession } from '../../services/api'
import {
  getUiTranslationRevision,
  LANGUAGE_CODES,
  languageLabel,
  normalizeLanguageCode,
  subscribeUiTranslations,
  textDirection,
  uiText,
  uiTextPair,
} from '../../constants/i18n'
import { loadUiTranslations } from '../../services/translation'
import { errorText } from '../../utils/chat'

const TEACHER_STAGE_GROUPS = [
  {
    id: 'primary',
    ar: 'المرحلة الابتدائية',
    en: 'Primary',
    stages: [
      ['primary_1', 'الأول الابتدائي', 'Grade 1'],
      ['primary_2', 'الثاني الابتدائي', 'Grade 2'],
      ['primary_3', 'الثالث الابتدائي', 'Grade 3'],
      ['primary_4', 'الرابع الابتدائي', 'Grade 4'],
      ['primary_5', 'الخامس الابتدائي', 'Grade 5'],
      ['primary_6', 'السادس الابتدائي', 'Grade 6'],
    ],
  },
  {
    id: 'preparatory',
    ar: 'المرحلة الإعدادية',
    en: 'Preparatory',
    stages: [
      ['preparatory_1', 'الأول الإعدادي', 'Grade 7'],
      ['preparatory_2', 'الثاني الإعدادي', 'Grade 8'],
      ['preparatory_3', 'الثالث الإعدادي', 'Grade 9'],
    ],
  },
  {
    id: 'secondary',
    ar: 'المرحلة الثانوية',
    en: 'Secondary',
    stages: [
      ['secondary_1', 'الأول الثانوي', 'Grade 10'],
      ['secondary_2', 'الثاني الثانوي', 'Grade 11'],
      ['secondary_3', 'الثالث الثانوي', 'Grade 12'],
    ],
  },
]

const TEACHER_TRACKS = [
  { value: 'azhar', ar: 'الأزهر', en: 'Azhar' },
  { value: 'general', ar: 'عام', en: 'General' },
  { value: 'baccalaureate', ar: 'بكالوريا', en: 'Baccalaureate' },
]

const TEACHER_SUBJECTS = [
  { id: 'arabic', value: 'اللغة العربية', ar: 'اللغة العربية', en: 'Arabic', stages: ['primary', 'preparatory', 'secondary'] },
  { id: 'basic_math', value: 'الرياضيات', ar: 'الرياضيات', en: 'Mathematics', stages: ['primary', 'preparatory'] },
  { id: 'secondary_math', value: 'الرياضيات (بحتة/تطبيقية)', ar: 'الرياضيات (بحتة/تطبيقية)', en: 'Pure/Applied Mathematics', stages: ['secondary'] },
  { id: 'science', value: 'العلوم', ar: 'العلوم', en: 'Science', stages: ['primary', 'preparatory'] },
  { id: 'social_studies', value: 'الدراسات الاجتماعية', ar: 'الدراسات الاجتماعية', en: 'Social Studies', stages: ['primary', 'preparatory'] },
  { id: 'english', value: 'اللغة الإنجليزية', ar: 'اللغة الإنجليزية', en: 'English', stages: ['primary', 'preparatory', 'secondary'] },
  { id: 'religious_education', value: 'التربية الدينية', ar: 'التربية الدينية', en: 'Religious Education', stages: ['primary', 'preparatory'] },
  { id: 'information_technology', value: 'تكنولوجيا المعلومات', ar: 'تكنولوجيا المعلومات', en: 'Information Technology', stages: ['primary'] },
  { id: 'computer', value: 'الحاسب الآلي', ar: 'الحاسب الآلي', en: 'Computer Science', stages: ['preparatory'] },
  { id: 'preparatory_azhar_religious', value: 'مواد شرعية (أزهر)', ar: 'مواد شرعية (أزهر)', en: 'Islamic Studies (Azhar)', stages: ['preparatory'], tracks: ['azhar'] },
  { id: 'physics', value: 'الفيزياء', ar: 'الفيزياء', en: 'Physics', stages: ['secondary'] },
  { id: 'chemistry', value: 'الكيمياء', ar: 'الكيمياء', en: 'Chemistry', stages: ['secondary'] },
  { id: 'biology', value: 'الأحياء', ar: 'الأحياء', en: 'Biology', stages: ['secondary'] },
  { id: 'history', value: 'التاريخ', ar: 'التاريخ', en: 'History', stages: ['secondary'] },
  { id: 'geography', value: 'الجغرافيا', ar: 'الجغرافيا', en: 'Geography', stages: ['secondary'] },
  { id: 'philosophy', value: 'الفلسفة والمنطق', ar: 'الفلسفة والمنطق', en: 'Philosophy and Logic', stages: ['secondary'] },
  { id: 'tafsir', value: 'تفسير', ar: 'التفسير (أزهر)', en: 'Tafsir (Azhar)', stages: ['secondary'], tracks: ['azhar'] },
  { id: 'hadith', value: 'حديث', ar: 'الحديث (أزهر)', en: 'Hadith (Azhar)', stages: ['secondary'], tracks: ['azhar'] },
  { id: 'fiqh', value: 'فقه', ar: 'الفقه (أزهر)', en: 'Fiqh (Azhar)', stages: ['secondary'], tracks: ['azhar'] },
  { id: 'tawhid', value: 'توحيد', ar: 'التوحيد (أزهر)', en: 'Tawhid (Azhar)', stages: ['secondary'], tracks: ['azhar'] },
  { id: 'nahw', value: 'نحو', ar: 'النحو (أزهر)', en: 'Arabic Grammar (Azhar)', stages: ['secondary'], tracks: ['azhar'] },
  { id: 'sarf', value: 'صرف', ar: 'الصرف (أزهر)', en: 'Arabic Morphology (Azhar)', stages: ['secondary'], tracks: ['azhar'] },
  { id: 'balagha', value: 'بلاغة', ar: 'البلاغة (أزهر)', en: 'Rhetoric (Azhar)', stages: ['secondary'], tracks: ['azhar'] },
  { id: 'adab', value: 'أدب', ar: 'الأدب (أزهر)', en: 'Literature (Azhar)', stages: ['secondary'], tracks: ['azhar'] },
]

function stageGroupFor(stage) {
  return TEACHER_STAGE_GROUPS.find((group) => group.stages.some(([value]) => value === stage))?.id
}

function subjectAvailable(subject, stages, tracks) {
  return subject.stages.some((group) => stages.some((stage) => stageGroupFor(stage) === group)) &&
    (!subject.tracks || subject.tracks.some((track) => tracks.includes(track)))
}

export default function AuthScreen({ onAuthenticated }) {
  const [language, setLanguage] = useState(() => {
    const savedLanguage = localStorage.getItem('chatLanguage')
    const selectedLanguage = normalizeLanguageCode(savedLanguage || navigator.language)
    if (!savedLanguage) localStorage.setItem('chatLanguage', selectedLanguage)
    return selectedLanguage
  })
  const translationRevision = useSyncExternalStore(
    subscribeUiTranslations,
    getUiTranslationRevision,
    getUiTranslationRevision,
  )
  const googleButton = useRef(null)
  const googleInitialized = useRef(false)
  const onAuthenticatedRef = useRef(onAuthenticated)
  const [dark, setDark] = useState(() => localStorage.getItem('chatTheme') !== 'light')
  const [contact, setContact] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [accountType, setAccountType] = useState('student')
  const [educationStage, setEducationStage] = useState('primary_1')
  const [educationTrack, setEducationTrack] = useState('general')
  const [phoneCountryCode, setPhoneCountryCode] = useState('+20')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [parentPhoneNumber, setParentPhoneNumber] = useState('')
  const [dataConsent, setDataConsent] = useState(false)
  const [parentConsent, setParentConsent] = useState(false)
  const [offeringStages, setOfferingStages] = useState([])
  const [offeringTracks, setOfferingTracks] = useState([])
  const [offeringSubjectIds, setOfferingSubjectIds] = useState([])
  const [googleCredential, setGoogleCredential] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [mode, setMode] = useState('login')
  const [busy, setBusy] = useState(false)
  const [resendSeconds, setResendSeconds] = useState(0)
  const [error, setError] = useState('')
  const [translationNotice, setTranslationNotice] = useState('')
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
  const t = (arabic, english) => uiTextPair(arabic, english, language)
  const languageOptions = LANGUAGE_CODES.includes(language) ? LANGUAGE_CODES : [...LANGUAGE_CODES, language]

  useEffect(() => {
    onAuthenticatedRef.current = onAuthenticated
  }, [onAuthenticated])

  useEffect(() => {
    if (resendSeconds <= 0) return undefined
    const timer = window.setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [resendSeconds])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = textDirection(language)
    let active = true
    loadUiTranslations(language).then(() => {
      if (active) setTranslationNotice('')
    }).catch(() => {
      if (active) setTranslationNotice(language === 'ar'
        ? 'تعذرت ترجمة بعض عناصر الواجهة؛ ستظهر بالإنجليزية.'
        : 'Some interface text could not be translated and will be shown in English.')
    })
    return () => { active = false }
  }, [language, translationRevision])

  useEffect(() => {
    if (mode !== 'login' || !googleClientId || !googleButton.current) return undefined
    let cancelled = false
    const renderGoogleButton = () => {
      if (cancelled || !googleButton.current || !window.google?.accounts?.id) return
      if (!googleInitialized.current) {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async ({ credential }) => {
            setBusy(true)
            setError('')
            try {
              const { data } = await api.post('/api/auth/google', { credential })
              if (data.needsProfileSetup) {
                setGoogleCredential(credential)
                setContact(data.email)
                setName(data.name)
                setMode('google-setup')
                return
              }
              if (data.approvalPending) {
                setError(data.message)
                return
              }
              setSession(data.token, data.user)
              connectSocket(data.token)
              onAuthenticatedRef.current(data.user)
            } catch (reason) {
              setError(errorText(reason))
            } finally {
              setBusy(false)
            }
          },
        })
        googleInitialized.current = true
      }
      googleButton.current.replaceChildren()
      window.google.accounts.id.renderButton(googleButton.current, {
        type: 'standard',
        theme: dark ? 'filled_black' : 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: Math.min(340, googleButton.current.clientWidth || 340),
        locale: language,
      })
    }

    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]')
    if (window.google?.accounts?.id) {
      renderGoogleButton()
    } else if (existingScript) {
      existingScript.addEventListener('load', renderGoogleButton, { once: true })
    } else {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.onload = renderGoogleButton
      script.onerror = () => {
        if (!cancelled) setError('تعذر تحميل تسجيل الدخول من Google.')
      }
      document.head.appendChild(script)
    }
    return () => { cancelled = true }
  }, [dark, googleClientId, language, mode])

  async function submit(event) {
    event.preventDefault()
    if (['register', 'google-setup'].includes(mode) && accountType === 'teacher' &&
        (!offeringStages.length || !offeringTracks.length ||
          !offeringSubjectIds.length || offeringSubjectIds.length > 2 ||
          !buildTeacherOfferings().length)) {
      setError(t(
        'حدد مرحلة ومسارًا ومادة واحدة على الأقل قبل المتابعة.',
        'Select at least one stage, track and subject before continuing.',
      ))
      return
    }
    setBusy(true)
    setError('')
    try {
      if (mode === 'register') {
        const { data } = await api.post('/api/auth/register', registrationPayload())
        const developmentNotice = data.whatsappDelivery?.developmentMode
          ? t('رمز واتساب التجريبي مطبوع في طرفية الخادم.', 'Development OTP was printed in the server terminal.')
          : ''
        setError(`${data.message || ''}${developmentNotice ? ` · ${developmentNotice}` : ''}`)
        setCode('')
        setResendSeconds(30)
        setMode('verify')
      } else if (mode === 'google-setup') {
        const { data } = await api.post('/api/auth/google', {
          credential: googleCredential,
          ...registrationPayload(),
        })
        if (data.approvalPending) {
          setMode('login')
          setError(data.message)
        } else if (data.phoneVerificationRequired) {
          setMode('verify-phone')
          setResendSeconds(30)
          const developmentNotice = data.developmentMode
            ? t('رمز واتساب التجريبي مطبوع في طرفية الخادم.', 'Development OTP was printed in the server terminal.')
            : ''
          setError(`${data.message || t('أدخل رمز واتساب المرسل إلى هاتفك.', 'Enter the WhatsApp code sent to your phone.')}${developmentNotice ? ` · ${developmentNotice}` : ''}`)
        } else {
          setSession(data.token, data.user)
          connectSocket(data.token)
          onAuthenticated(data.user)
        }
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
        if (data.phoneVerificationRequired) {
          setMode('verify-phone')
          setCode('')
          setResendSeconds(30)
          setError(t('تم تأكيد البريد. أدخل رمز واتساب المرسل إلى هاتفك.', 'Email verified. Enter the WhatsApp code sent to your phone.'))
        } else if (data.approvalPending) {
          setMode('login')
          setError(data.message)
        } else {
          setSession(data.token, data.user)
          connectSocket(data.token)
          onAuthenticated(data.user)
        }
      } else if (mode === 'verify-phone') {
        const { data } = await api.post('/api/auth/whatsapp-otp/verify', { email: contact, code })
        if (data.approvalPending) {
          setMode('login')
          setError(data.message)
        } else {
          setSession(data.token, data.user)
          connectSocket(data.token)
          onAuthenticated(data.user)
        }
      } else {
        const loginIdentity = contact.startsWith('+') ? { phone: contact } : { email: contact }
        const { data } = await api.post('/api/auth/login', { ...loginIdentity, password })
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
      if (mode === 'verify-phone') {
        const { data } = await api.post('/api/auth/whatsapp-otp/request', { email: contact })
        setResendSeconds(30)
        setError(data.developmentMode
          ? t('رمز واتساب التجريبي الجديد مطبوع في طرفية الخادم.', 'The new development OTP was printed in the server terminal.')
          : t('تم إرسال رمز واتساب جديد.', 'A new WhatsApp code was sent.'))
      } else {
        await api.post('/api/auth/otp/request', { email: contact })
        setResendSeconds(30)
        setError(t('تم إرسال رمز تحقق جديد إلى بريدك.', 'A new verification code was sent to your email.'))
      }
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
      setResendSeconds(30)
      setMode('verify')
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      setBusy(false)
    }
  }

  function toggleTheme() {
    setDark((current) => {
      const next = !current
      localStorage.setItem('chatTheme', next ? 'dark' : 'light')
      return next
    })
  }

  function changeLanguage(event) {
    const nextLanguage = normalizeLanguageCode(event.target.value)
    localStorage.setItem('chatLanguage', nextLanguage)
    setLanguage(nextLanguage)
  }

  function toggleOfferingStage(stage) {
    const nextStages = offeringStages.includes(stage)
      ? offeringStages.filter((value) => value !== stage)
      : [...offeringStages, stage]
    setOfferingStages(nextStages)
    setOfferingSubjectIds((current) => current.filter((id) => {
      const subject = TEACHER_SUBJECTS.find((item) => item.id === id)
      return subject && subjectAvailable(subject, nextStages, offeringTracks)
    }))
  }

  function toggleOfferingTrack(track) {
    const nextTracks = offeringTracks.includes(track)
      ? offeringTracks.filter((value) => value !== track)
      : [...offeringTracks, track]
    setOfferingTracks(nextTracks)
    setOfferingSubjectIds((current) => current.filter((id) => {
      const subject = TEACHER_SUBJECTS.find((item) => item.id === id)
      return subject && subjectAvailable(subject, offeringStages, nextTracks)
    }))
  }

  function toggleOfferingSubject(id) {
    if (offeringSubjectIds.includes(id)) {
      setOfferingSubjectIds((current) => current.filter((value) => value !== id))
      setError('')
      return
    }
    if (offeringSubjectIds.length >= 2) {
      setError(t('الحد الأقصى مادتان لكل مدرس', 'Maximum two subjects per teacher'))
      return
    }
    setOfferingSubjectIds((current) => current.length < 2 ? [...current, id] : current)
    setError('')
  }

  function buildTeacherOfferings() {
    const selectedSubjects = TEACHER_SUBJECTS.filter((subject) =>
      offeringSubjectIds.includes(subject.id),
    )
    return offeringStages.flatMap((stage) => offeringTracks.flatMap((track) =>
      selectedSubjects
        .filter((subject) => subjectAvailable(subject, [stage], [track]))
        .map((subject) => ({ stage, track, subject: subject.value })),
    ))
  }

  function registrationPayload() {
    return {
      name, email: contact, password, accountType, phoneCountryCode, phoneNumber,
      parentPhoneCountryCode: phoneCountryCode,
      parentPhoneNumber: accountType === 'student' ? parentPhoneNumber : undefined,
      educationStage: accountType === 'student' ? educationStage : undefined,
      educationTrack: accountType === 'student' ? educationTrack : undefined,
      dataConsent: accountType === 'student' ? dataConsent : undefined,
      parentConsent: accountType === 'student' ? parentConsent : undefined,
      offerings: accountType === 'teacher' ? buildTeacherOfferings() : undefined,
    }
  }

  return (
    <main className={`auth-page ${dark ? 'dark' : 'light'}`} dir={textDirection(language)}>
      <div className="auth-controls">
        <button type="button" className="auth-theme-toggle" onClick={toggleTheme} aria-pressed={dark}>
          {dark ? <Sun size={16} /> : <Moon size={16} />}
          {dark ? t('الوضع الفاتح', 'Light mode') : t('الوضع الداكن', 'Dark mode')}
        </button>
        <select className="auth-language-select" aria-label={t('اختر اللغة', 'Choose language')} value={language} onChange={changeLanguage}>
          {languageOptions.map((code) => <option key={code} value={code}>{languageLabel(code)}</option>)}
        </select>
      </div>
      {translationNotice && <small className="auth-translation-notice" role="status">{translationNotice}</small>}
      <div className="auth-floats" aria-hidden="true">
        <span className="auth-float auth-float-one">📚</span>
        <span className="auth-float auth-float-two">✏️</span>
        <span className="auth-float auth-float-three">∑</span>
        <span className="auth-float auth-float-four">🧪</span>
        <span className="auth-float auth-float-five">◈</span>
        <span className="auth-float auth-float-six">📐</span>
      </div>
      <div className="auth-brand">
        <img src="/a_tech_chat_logo.png" alt="A_TECH_CHAT" />
      </div>
      <form className="auth-card" onSubmit={submit}>
        <h1>{
          mode === 'verify' || mode === 'verify-phone'
            ? mode === 'verify-phone'
              ? t('تحقق من رقم واتساب', 'Verify your WhatsApp number')
              : t('أكد بريدك الإلكتروني', 'Verify your email')
            : mode === 'register'
              ? t('إنشاء حساب', 'Create an account')
              : mode === 'google-setup'
                ? t('إعداد حساب Google الجديد', 'Set up your new Google account')
              : mode === 'forgot-request'
                ? t('نسيت كلمة المرور', 'Forgot password')
                : mode === 'forgot-confirm'
                  ? t('إعادة تعيين كلمة المرور', 'Reset your password')
                  : t('تسجيل الدخول إلى A_TECH_CHAT', 'Sign in to A_TECH_CHAT')
        }</h1>
        <p>{mode === 'verify' || mode === 'verify-phone'
          ? mode === 'verify-phone'
            ? `${t('أدخل رمز واتساب المرسل إلى', 'Enter the WhatsApp code sent to')} ${phoneNumber || t('رقمك المسجل', 'your registered number')}`
            : `${t('أدخل الرمز الذي وصلك على', 'Enter the code sent to')} ${contact}`
          : mode === 'forgot-confirm'
            ? `${t('أدخل رمز إعادة التعيين وكلمة المرور الجديدة للبريد', 'Enter the reset code and new password for')} ${contact}`
            : mode === 'forgot-request'
              ? t('سنرسل رمزًا لإعادة تعيين كلمة المرور إلى بريدك.', 'We will send a password reset code to your email.')
              : mode === 'google-setup'
                ? t('اختر نوع الحساب والمرحلة التعليمية قبل المتابعة.', 'Choose an account type and education stage before continuing.')
                : t('الدخول محمي بكلمة مرور وتأكيد البريد الإلكتروني.', 'Sign-in is protected by a password and email verification.')}</p>
        {mode === 'forgot-confirm' ? (
          <>
            <label>
              {t('البريد الإلكتروني', 'Email address')}
              <input required type="email" value={contact} readOnly dir="ltr" />
            </label>
            <label>
              {t('رمز إعادة التعيين', 'Reset code')}
              <input autoFocus required maxLength={6} inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="••••••" dir="ltr" className="otp-input" />
            </label>
            <label>
              <span className="auth-label-row"><span>{t('كلمة المرور الجديدة', 'New password')}</span></span>
              <span className="password-field">
                <input required minLength={10} type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder={t('10 أحرف على الأقل', 'At least 10 characters')} dir="ltr" />
                <button className="password-visibility" type="button" aria-label={passwordVisible ? t('إخفاء كلمة المرور', 'Hide password') : t('إظهار كلمة المرور', 'Show password')} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>
                  {passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
          </>
        ) : mode === 'forgot-request' ? (
          <label>
            {t('البريد الإلكتروني', 'Email address')}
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
        ) : mode !== 'verify' && mode !== 'verify-phone' ? (
          <>
            {(mode === 'register' || mode === 'google-setup') && (
              <label>
                {t('الاسم', 'Name')}
                <input required minLength={2} maxLength={50} readOnly={mode === 'google-setup'} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('اسمك', 'Your name')} />
              </label>
            )}
            <label>
              {t('البريد الإلكتروني', 'Email address')}
              <input
                autoFocus
                required
                type={mode === 'login' ? 'text' : 'email'}
                autoComplete={mode === 'login' ? 'username' : 'email'}
                readOnly={mode === 'google-setup'}
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                placeholder="name@example.com"
                dir="ltr"
              />
            </label>
            {(mode === 'register' || mode === 'google-setup') && (
              <>
                <label>
                  {t('نوع الحساب', 'Account type')}
                  <select value={accountType} onChange={(event) => setAccountType(event.target.value)}>
                    <option value="student">{t('طالب', 'Student')}</option>
                    <option value="teacher">{t('معلم (يتطلب موافقة الإدارة)', 'Teacher (admin approval required)')}</option>
                  </select>
                </label>
                {accountType === 'student' && (
                  <>
                  <label>
                    {t('المرحلة التعليمية', 'Education stage')}
                    <select value={educationStage} onChange={(event) => setEducationStage(event.target.value)}>
                      {[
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
                      ].map(([value, arabic, english]) => (
                        <option key={value} value={value}>{t(arabic, english)}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t('المسار التعليمي', 'Education track')}
                    <select value={educationTrack} onChange={(event) => setEducationTrack(event.target.value)}>
                      <option value="azhar">{t('الأزهر الشريف', 'Azhar')}</option>
                      <option value="general">{t('تعليم عام', 'General')}</option>
                      <option value="baccalaureate">{t('البكالوريا', 'Baccalaureate')}</option>
                    </select>
                  </label>
                  </>
                )}
                <label>
                  {t('رقم الهاتف مع رمز الدولة', 'Phone number and country code')}
                  <span className="auth-phone-field">
                    <select aria-label={t('رمز الدولة', 'Country code')} value={phoneCountryCode} onChange={(event) => setPhoneCountryCode(event.target.value)}>
                      <option value="+20">مصر +20</option>
                      <option value="+966">السعودية +966</option>
                      <option value="+971">الإمارات +971</option>
                      <option value="+1">+1</option>
                      <option value="+44">+44</option>
                    </select>
                    <input required inputMode="tel" autoComplete="tel-national" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder="10xxxxxxxx" dir="ltr" />
                  </span>
                  {phoneCountryCode === '+20' && (
                    <small className="auth-field-hint">
                      {t('يمكن كتابة رقم مصر بصفر البداية أو بدونه؛ سنطبّعه تلقائياً مع +20.', 'Egyptian numbers can include or omit the leading zero; it is normalized with +20 automatically.')}
                    </small>
                  )}
                </label>
                {accountType === 'student' && (
                  <>
                    <label>
                      {t('رقم هاتف ولي الأمر', 'Parent/guardian phone')}
                      <input required inputMode="tel" autoComplete="tel-national" value={parentPhoneNumber} onChange={(event) => setParentPhoneNumber(event.target.value)} placeholder="10xxxxxxxx" dir="ltr" />
                    </label>
                    <label className="auth-consent">
                      <input type="checkbox" checked={dataConsent} onChange={(event) => setDataConsent(event.target.checked)} required />
                      {t('أوافق على استخدام بياناتي لتشغيل المنصة.', 'I consent to using my data to operate the platform.')}
                    </label>
                    <label className="auth-consent">
                      <input type="checkbox" checked={parentConsent} onChange={(event) => setParentConsent(event.target.checked)} required />
                      {t('أؤكد موافقة ولي أمري على التسجيل والتواصل عبر واتساب.', 'I confirm my guardian consents to registration and WhatsApp contact.')}
                    </label>
                  </>
                )}
                {accountType === 'teacher' && (
                  <fieldset className="auth-offerings">
                    <legend>{t('المراحل والمسارات والمواد التي تدرّسها', 'Stages, tracks and subjects you teach')}</legend>
                    <section className="auth-offering-section">
                      <h3>{t('المراحل والصفوف', 'Stages and grades')}</h3>
                      <div className="auth-stage-groups">
                        {TEACHER_STAGE_GROUPS.map((group) => (
                          <section className="auth-stage-group" key={group.id}>
                            <strong>{t(group.ar, group.en)}</strong>
                            <div className="auth-checkbox-grid">
                              {group.stages.map(([value, arabic, english]) => (
                                <label className="auth-checkbox-option" key={value}>
                                  <input
                                    type="checkbox"
                                    checked={offeringStages.includes(value)}
                                    onChange={() => toggleOfferingStage(value)}
                                  />
                                  <span>{t(arabic, english)}</span>
                                </label>
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    </section>
                    <section className="auth-offering-section">
                      <h3>{t('المسارات التعليمية', 'Education tracks')}</h3>
                      <div className="auth-checkbox-grid auth-track-grid">
                        {TEACHER_TRACKS.map((track) => (
                          <label className="auth-checkbox-option" key={track.value}>
                            <input
                              type="checkbox"
                              checked={offeringTracks.includes(track.value)}
                              onChange={() => toggleOfferingTrack(track.value)}
                            />
                            <span>{t(track.ar, track.en)}</span>
                          </label>
                        ))}
                      </div>
                    </section>
                    <section className="auth-offering-section">
                      <div className="auth-subject-heading">
                        <h3>{t('المواد التي تدرّسها (حتى مادتين)', 'Subjects you teach (up to two)')}</h3>
                        <small>{offeringSubjectIds.length}/2</small>
                      </div>
                      {!offeringStages.length || !offeringTracks.length ? (
                        <p className="auth-offering-hint">
                          {t('حدد مرحلة ومسارًا لعرض المواد المناسبة.', 'Choose a stage and track to see matching subjects.')}
                        </p>
                      ) : (
                        <div className="auth-checkbox-grid auth-subject-grid">
                          {TEACHER_SUBJECTS.filter((subject) =>
                            subjectAvailable(subject, offeringStages, offeringTracks),
                          ).map((subject) => {
                            const checked = offeringSubjectIds.includes(subject.id)
                            return (
                              <label className="auth-checkbox-option" key={subject.id}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!checked && offeringSubjectIds.length >= 2}
                                  onChange={() => toggleOfferingSubject(subject.id)}
                                />
                                <span>{t(subject.ar, subject.en)}</span>
                              </label>
                            )
                          })}
                        </div>
                      )}
                      {offeringSubjectIds.length >= 2 && (
                        <p className="auth-subject-limit" role="status">
                          {t('الحد الأقصى مادتان لكل مدرس', 'Maximum two subjects per teacher')}
                        </p>
                      )}
                    </section>
                  </fieldset>
                )}
              </>
            )}
            {mode !== 'google-setup' && (
              <div className="auth-field">
                <div className="auth-label-row">
                  <label htmlFor="auth-password">{t('كلمة المرور', 'Password')}</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      className="auth-link forgot-link"
                      onClick={() => { setError(''); setMode('forgot-request') }}
                    >
                      {t('نسيت كلمة المرور؟', 'Forgot password?')}
                    </button>
                  )}
                </div>
                <span className="password-field">
                  <input
                    id="auth-password"
                    required
                    minLength={mode === 'register' ? 10 : 1}
                    type={passwordVisible ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={mode === 'register' ? t('10 أحرف على الأقل', 'At least 10 characters') : t('كلمة المرور', 'Password')}
                    dir="ltr"
                  />
                  <button className="password-visibility" type="button" aria-label={passwordVisible ? t('إخفاء كلمة المرور', 'Hide password') : t('إظهار كلمة المرور', 'Show password')} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>
                    {passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </div>
            )}
          </>
        ) : (
          <label>
            {mode === 'verify-phone'
              ? t('رمز واتساب المكوّن من 6 أرقام', '6-digit WhatsApp code')
              : t('رمز التحقق', 'Verification code')}
            <input
              autoFocus
              required
              maxLength={6}
              pattern="[0-9]{6}"
              autoComplete="one-time-code"
              inputMode="numeric"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              placeholder="••••••"
              dir="ltr"
              className="otp-input"
            />
          </label>
        )}
        {error && <div className="error-message">{uiText(error, language)}</div>}
        <button className="primary-button auth-submit" disabled={busy}>
          {busy
            ? <span className="spinner" />
            :             mode === 'verify' || mode === 'verify-phone'
              ? mode === 'verify-phone'
                ? t('تأكيد واتساب والدخول', 'Verify WhatsApp and sign in')
                : t('تأكيد البريد والمتابعة', 'Verify email and continue')
              : mode === 'register'
                ? t('إنشاء الحساب وإرسال الرمز', 'Create account and send code')
                : mode === 'google-setup'
                  ? t('إنشاء الحساب باستخدام Google', 'Create account with Google')
                : mode === 'forgot-request'
                  ? t('إرسال رمز إعادة التعيين', 'Send reset code')
                  : mode === 'forgot-confirm'
                    ? t('تغيير كلمة المرور', 'Change password')
                    : t('تسجيل الدخول', 'Sign in')}
        </button>
        {mode === 'login' && (
          <>
            <div className="auth-divider"><span>{t('أو', 'or')}</span></div>
            <div className="google-login">
              {googleClientId
                ? <div ref={googleButton} className="google-login-button" />
                : (
                  <>
                    <button type="button" className="google-login-unavailable" disabled>
                      <span className="google-g" aria-hidden="true">G</span>
                      {t('المتابعة باستخدام Google', 'Continue with Google')}
                    </button>
                    <small>{t('يتطلب تفعيل Google ضبط VITE_GOOGLE_CLIENT_ID في web_app/.env', 'Google sign-in requires VITE_GOOGLE_CLIENT_ID in web_app/.env')}</small>
                  </>
                )}
            </div>
          </>
        )}
        {(mode === 'verify' || mode === 'verify-phone') && (
          <>
            <button type="button" className="text-button" disabled={busy || resendSeconds > 0} onClick={resendCode}>
              {mode === 'verify-phone'
                ? t('إعادة إرسال رمز واتساب', 'Resend WhatsApp code')
                : t('إعادة إرسال رمز التحقق', 'Resend verification code')}
            </button>
            {resendSeconds > 0 && (
              <small className="auth-resend-timer" role="status">
                {t('يمكنك طلب رمز جديد بعد', 'You can request a new code in')} {resendSeconds} {t('ثانية', 'seconds')}
              </small>
            )}
            <button type="button" className="auth-link text-button" onClick={() => { setCode(''); setMode('register') }}>{t('العودة للتسجيل', 'Back to registration')}</button>
          </>
        )}
        {mode === 'forgot-request' || mode === 'forgot-confirm' ? (
          <button type="button" className="auth-link text-button" onClick={() => { setError(''); setCode(''); setNewPassword(''); setMode('login') }}>{t('العودة لتسجيل الدخول', 'Back to sign in')}</button>
        ) : mode === 'google-setup' ? (
          <button type="button" className="auth-link text-button" onClick={() => { setError(''); setGoogleCredential(''); setMode('login') }}>
            {t('العودة لتسجيل الدخول', 'Back to sign in')}
          </button>
        ) : mode !== 'verify' && mode !== 'verify-phone' && (
          <button type="button" className="auth-link text-button" onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login') }}>
            {mode === 'login' ? t('إنشاء حساب جديد', 'Create a new account') : t('لديك حساب؟ تسجيل الدخول', 'Already have an account? Sign in')}
          </button>
        )}
        {mode === 'login' && (
          <>
            <button type="button" className="auth-link text-button" disabled={busy} onClick={switchToVerification}>{t('لم تؤكد بريدك؟ أرسل رمز التحقق', 'Did not verify your email? Send a code')}</button>
          </>
        )}
      </form>
    </main>
  )
}
