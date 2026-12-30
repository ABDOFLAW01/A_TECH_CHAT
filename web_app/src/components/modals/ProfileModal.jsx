import { useEffect, useRef, useState } from 'react'
import {
  AlignLeft, BadgeCheck, Camera, CircleDot, Copy, Hash,
  ImagePlus, LockKeyhole, Mail, MapPin, Moon, Save, Shield, Smartphone, Sun, UserRound, X,
} from 'lucide-react'
import Avatar from '../common/Avatar'
import { api } from '../../services/api'
import { ACCENT_CHOICES, roleLevel, uiText, uiTextPair, textDirection } from '../../constants/i18n'
import { errorText, resolveAssetUrl } from '../../utils/chat'

export default function ProfileModal({ user, dark, fontSize, language, onClose, onSaved, onUserUpdated, onFontSizeChange, notify, onPreview }) {
  const [name, setName] = useState(user.name || '')
  const [about, setAbout] = useState(user.about || '')
  const [location, setLocation] = useState(user.location || '')
  const [theme, setTheme] = useState(user.theme || (dark ? 'dark' : 'light'))
  const [accentColor, setAccentColor] = useState(user.accentColor || '#7791f4')
  const [avatarPreview, setAvatarPreview] = useState(user.avatarUrl || '')
  const [coverPreview, setCoverPreview] = useState(user.coverUrl || '')
  const [avatarFile, setAvatarFile] = useState(null)
  const [coverFile, setCoverFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const [phoneCountryCode, setPhoneCountryCode] = useState('+20')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [pendingPhone, setPendingPhone] = useState('')
  const [phoneMessage, setPhoneMessage] = useState('')
  const previewUrls = useRef({ avatar: '', cover: '' })
  const dirty = name !== user.name || about !== (user.about || '') ||
    location !== (user.location || '') || theme !== user.theme ||
    accentColor !== (user.accentColor || '#7791f4') || Boolean(avatarFile) || Boolean(coverFile)

  useEffect(() => () => {
    Object.values(previewUrls.current).forEach((url) => {
      if (url) URL.revokeObjectURL(url)
    })
  }, [])

  function chooseImage(kind, event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      notify(uiText('اختر صورة صالحة لا يتجاوز حجمها 10 ميجابايت', language))
      return
    }
    if (previewUrls.current[kind]) URL.revokeObjectURL(previewUrls.current[kind])
    const previewUrl = URL.createObjectURL(file)
    previewUrls.current[kind] = previewUrl
    if (kind === 'avatar') {
      setAvatarFile(file)
      setAvatarPreview(previewUrl)
    } else {
      setCoverFile(file)
      setCoverPreview(previewUrl)
    }
  }

  async function saveProfile(event) {
    event.preventDefault()
    if (!dirty || busy) return
    setBusy(true)
    const form = new FormData()
    form.append('name', name)
    form.append('about', about)
    form.append('location', location)
    form.append('theme', theme)
    form.append('accentColor', accentColor)
    if (avatarFile) form.append('avatar', avatarFile)
    if (coverFile) form.append('cover', coverFile)
    try {
      const { data } = await api.post('/api/users/me/profile', form)
      onSaved(data.user)
    } catch (error) {
      notify(uiText(errorText(error), language))
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await api.patch('/api/users/me/password', passwords)
      setPasswords({ currentPassword: '', newPassword: '' })
      notify(uiText('تم تغيير كلمة المرور', language))
    } catch (error) {
      notify(uiText(errorText(error), language))
    } finally {
      setBusy(false)
    }
  }

  async function requestPhoneVerification() {
    setBusy(true)
    setPhoneMessage('')
    try {
      const { data } = await api.post('/api/auth/whatsapp-otp/link/request', {
        countryCode: phoneCountryCode,
        phoneNumber,
      })
      setPendingPhone(data.phone)
      setPhoneCode('')
      setPhoneMessage(data.developmentMode
        ? uiTextPair('رمز التطوير مطبوع في طرفية الخادم.', 'Development OTP was printed in the server terminal.', language)
        : data.deliveryPending
          ? uiTextPair('تعذر التسليم تلقائيًا؛ أُضيف الطلب إلى قائمة مراجعة الإدارة.', 'Automatic delivery failed; the request was queued for admin review.', language)
          : uiTextPair('أُرسل رمز التحقق إلى واتساب.', 'The verification code was sent to WhatsApp.', language))
    } catch (error) {
      setPhoneMessage(uiText(errorText(error), language))
    } finally {
      setBusy(false)
    }
  }

  async function verifyLinkedPhone(event) {
    event.preventDefault()
    setBusy(true)
    setPhoneMessage('')
    try {
      const { data } = await api.post('/api/auth/whatsapp-otp/link/verify', {
        phone: pendingPhone,
        code: phoneCode,
      })
      onUserUpdated(data.user)
      setPendingPhone('')
      setPhoneNumber('')
      setPhoneCode('')
      setPhoneMessage(uiTextPair('تم توثيق رقم واتساب وربطه بالحساب.', 'WhatsApp number verified and linked to your account.', language))
    } catch (error) {
      setPhoneMessage(uiText(errorText(error), language))
    } finally {
      setBusy(false)
    }
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(String(user.id))
      notify(uiText('تم نسخ معرّف العضو', language))
    } catch {
      notify(uiTextPair('تعذر نسخ المعرّف من هذا المتصفح', 'Could not copy the ID in this browser', language))
    }
  }

  return (
    <div className="modal-backdrop profile-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="profile-modal" dir={textDirection(language)} aria-label={uiText('الملف الشخصي', language)}>
        <header className="profile-modal-header">
          <button type="button" className="icon-button profile-close" aria-label={uiTextPair('إغلاق', 'Close', language)} onClick={onClose}><X size={20} /></button>
          <h2>{uiText('الملف الشخصي', language)}</h2>
          <button type="submit" form="profile-form" className="primary-button profile-save" disabled={!dirty || busy}>
            {busy ? <span className="spinner" /> : <Save size={16} />}
            {uiText(busy ? 'جارٍ الحفظ…' : 'حفظ', language)}
          </button>
        </header>
        <div className="profile-scroll">
          <form id="profile-form" className="profile-form" onSubmit={saveProfile}>
            <div className="profile-cover">
              {coverPreview && <img className="profile-cover-image" src={resolveAssetUrl(coverPreview)} alt="غلاف الملف الشخصي" />}
              <label className="profile-cover-edit">
                <ImagePlus size={16} /><span>{uiText('تعديل الغلاف', language)}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => chooseImage('cover', event)} />
              </label>
            </div>
            <div className="profile-identity">
              <div className="profile-avatar-wrap">
                <Avatar name={name} avatarUrl={avatarPreview} onPreview={(url) => url && onPreview(url)} />
                <label className="profile-avatar-edit" title={uiText('تعديل الصورة الشخصية', language)}>
                  <Camera size={15} />
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => chooseImage('avatar', event)} />
                </label>
              </div>
              <div className="profile-status-bubble"><CircleDot size={14} /><span>{about.trim() || uiText('أضف نبذة قصيرة عنك', language)}</span></div>
            </div>
            <div className="profile-fields">
              <label className="profile-field">
                <span className="profile-field-label"><UserRound size={17} /> {uiText('الاسم الظاهر', language)}</span>
                <input required minLength={2} maxLength={50} value={name} onChange={(event) => setName(event.target.value)} placeholder={uiText('اسمك', language)} />
              </label>
              <div className="profile-field">
                <span className="profile-field-label"><Hash size={17} /> {uiText('معرّف المستخدم', language)}</span>
                <div className="profile-readonly">
                  <input readOnly value={user.id} dir="ltr" aria-label="معرّف المستخدم" />
                  <button type="button" className="secondary-button" onClick={copyId}><Copy size={15} /> {uiText('نسخ', language)}</button>
                </div>
              </div>
              <div className="profile-field">
                <span className="profile-field-label"><Shield size={17} /> {uiText('الرتبة الحالية', language)}</span>
                <div className="profile-role">
                  <span>{uiText(user.roleLabel || 'عضو', language)}</span>
                  <small>{uiText('المستوى', language)} {user.roleLevel ?? roleLevel(user.role)}{user.roleFrozen ? ` · ${uiText('مجمّدة', language)}` : ''}</small>
                </div>
              </div>
              <label className="profile-field">
                <span className="profile-field-label"><AlignLeft size={17} /> {uiText('الوصف / النبذة', language)}</span>
                <textarea maxLength={160} value={about} onChange={(event) => setAbout(event.target.value)} placeholder={uiText('اكتب نبذة قصيرة عنك', language)} />
                <small className="profile-count">{about.length}/160</small>
              </label>
              <div className="profile-field">
                <span className="profile-field-label"><Mail size={17} /> {uiText('البريد الإلكتروني', language)}</span>
                <div className="profile-readonly profile-email">
                  <input readOnly value={user.email} dir="ltr" aria-label="البريد الإلكتروني" />
                  <span className={user.emailVerified ? 'email-verified' : 'email-unverified'}>
                    <BadgeCheck size={17} /> {uiText(user.emailVerified ? 'موثّق' : 'غير موثّق', language)}
                  </span>
                </div>
              </div>
              <div className="profile-field profile-whatsapp">
                <span className="profile-field-label"><Smartphone size={17} /> {uiText('رقم واتساب', language)}</span>
                <small className={user.phoneVerified ? 'email-verified' : 'email-unverified'}>
                  {uiText(user.phoneVerified ? 'موثّق' : 'غير موثّق', language)}
                </small>
                <div className="profile-phone-inputs">
                  <select aria-label={uiTextPair('رمز الدولة', 'Country code', language)} value={phoneCountryCode} onChange={(event) => setPhoneCountryCode(event.target.value)} disabled={busy || Boolean(pendingPhone)}>
                    <option value="+20">مصر +20</option>
                    <option value="+966">السعودية +966</option>
                    <option value="+971">الإمارات +971</option>
                    <option value="+1">+1</option>
                    <option value="+44">+44</option>
                  </select>
                  <input inputMode="tel" autoComplete="tel-national" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder={uiTextPair('رقم الهاتف', 'Phone number', language)} dir="ltr" disabled={busy || Boolean(pendingPhone)} />
                </div>
                {!pendingPhone ? (
                  <button type="button" className="secondary-button" onClick={requestPhoneVerification} disabled={busy || !phoneNumber.trim()}>
                    {uiTextPair('إرسال رمز واتساب', 'Send WhatsApp code', language)}
                  </button>
                ) : (
                  <form className="profile-phone-verify" onSubmit={verifyLinkedPhone}>
                    <input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={phoneCode} onChange={(event) => setPhoneCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder={uiTextPair('رمز التحقق من 6 أرقام', '6-digit verification code', language)} dir="ltr" />
                    <button type="submit" className="secondary-button" disabled={busy || phoneCode.length !== 6}>
                      {uiTextPair('تأكيد وربط الرقم', 'Verify and link number', language)}
                    </button>
                    <button type="button" className="secondary-button" onClick={requestPhoneVerification} disabled={busy}>
                      {uiTextPair('إعادة إرسال الرمز', 'Resend code', language)}
                    </button>
                  </form>
                )}
                {phoneMessage && <small className="profile-phone-message" role="status">{phoneMessage}</small>}
              </div>
              <label className="profile-field">
                <span className="profile-field-label"><MapPin size={17} /> {uiText('الموقع أو ملاحظات', language)}</span>
                <input maxLength={120} value={location} onChange={(event) => setLocation(event.target.value)} placeholder={uiText('اختياري', language)} />
              </label>
              <div className="profile-appearance">
                <span className="profile-field-label"><Sun size={17} /> {uiText('المظهر', language)}</span>
                <div className="theme-selector">
                  <button type="button" className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}><Sun size={17} /> {uiText('فاتح', language)}</button>
                  <button type="button" className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}><Moon size={17} /> {uiText('داكن', language)}</button>
                </div>
                <div className="font-size-setting">
                  <span>{uiText('حجم الخط', language)}</span>
                  <div>
                    <button type="button" aria-label={uiText('تصغير الخط', language)} disabled={fontSize <= 14} onClick={() => onFontSizeChange(Math.max(14, fontSize - 1))}>A−</button>
                    <button type="button" onClick={() => onFontSizeChange(16)}>{uiText('افتراضي', language)}</button>
                    <button type="button" aria-label={uiText('تكبير الخط', language)} disabled={fontSize >= 20} onClick={() => onFontSizeChange(Math.min(20, fontSize + 1))}>A+</button>
                  </div>
                </div>
                <div className="settings-label">{uiText('لون الواجهة', language)}</div>
                <div className="color-palette">
                  {ACCENT_CHOICES.map((color) => (
                    <button key={color} type="button" aria-label={`اختيار اللون ${color}`} className={accentColor.toLowerCase() === color ? 'selected' : ''} style={{ backgroundColor: color }} onClick={() => setAccentColor(color)} />
                  ))}
                  <label className="custom-color" title={uiText('لون مخصص', language)}><input type="color" value={accentColor} onChange={(event) => setAccentColor(event.target.value)} /></label>
                </div>
              </div>
            </div>
          </form>
          <details className="profile-password">
            <summary><LockKeyhole size={16} /> {uiText('تغيير كلمة المرور', language)}</summary>
            <form className="password-form" onSubmit={changePassword}>
              <input required type="password" autoComplete="current-password" minLength={10} placeholder={uiText('كلمة المرور الحالية', language)} value={passwords.currentPassword} onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })} />
              <input required type="password" autoComplete="new-password" minLength={10} placeholder={uiText('كلمة المرور الجديدة (10 أحرف على الأقل)', language)} value={passwords.newPassword} onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })} />
              <button className="secondary-button" disabled={busy}>{uiText('تحديث كلمة المرور', language)}</button>
            </form>
          </details>
        </div>
      </section>
    </div>
  )
}
