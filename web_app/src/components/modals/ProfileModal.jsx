import { useEffect, useRef, useState } from 'react'
import {
  AlignLeft, BadgeCheck, Camera, CircleDot, Copy, Hash,
  ImagePlus, LockKeyhole, Mail, MapPin, Moon, Save, Shield, Sun, UserRound, X,
} from 'lucide-react'
import Avatar from '../common/Avatar'
import { api } from '../../services/api'
import { ACCENT_CHOICES, roleLevel, uiText } from '../../constants/i18n'
import { errorText, resolveAssetUrl } from '../../utils/chat'

export default function ProfileModal({ user, dark, language, onClose, onSaved, notify, onPreview }) {
  const [name, setName] = useState(user.name || '')
  const [about, setAbout] = useState(user.about || '')
  const [location, setLocation] = useState(user.location || '')
  const [theme, setTheme] = useState(user.theme || (dark ? 'dark' : 'light'))
  const [accentColor, setAccentColor] = useState(user.accentColor || '#128c7e')
  const [avatarPreview, setAvatarPreview] = useState(user.avatarUrl || '')
  const [coverPreview, setCoverPreview] = useState(user.coverUrl || '')
  const [avatarFile, setAvatarFile] = useState(null)
  const [coverFile, setCoverFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const previewUrls = useRef({ avatar: '', cover: '' })
  const dirty = name !== user.name || about !== (user.about || '') ||
    location !== (user.location || '') || theme !== user.theme ||
    accentColor !== (user.accentColor || '#128c7e') || Boolean(avatarFile) || Boolean(coverFile)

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
      notify(errorText(error))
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
      notify(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(String(user.id))
      notify(uiText('تم نسخ معرّف العضو', language))
    } catch {
      notify(language === 'en' ? 'Could not copy the ID in this browser' : 'تعذر نسخ المعرّف من هذا المتصفح')
    }
  }

  return (
    <div className="modal-backdrop profile-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="profile-modal" dir={language === 'en' ? 'ltr' : 'rtl'} aria-label={uiText('الملف الشخصي', language)}>
        <header className="profile-modal-header">
          <button type="button" className="icon-button profile-close" aria-label={language === 'en' ? 'Close' : 'إغلاق'} onClick={onClose}><X size={20} /></button>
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
