import { useEffect, useRef, useState } from 'react'
import { Bot, Paperclip, Send, Sparkles, X } from 'lucide-react'
import { api } from '../../services/api'
import { errorText, smoothScrollToBottom } from '../../utils/chat'
import { uiTextPair } from '../../constants/i18n'

export default function HelpChatbot({ language }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(null)
  const inputRef = useRef(null)
  const fileInputRef = useRef(null)
  const messagesEndRef = useRef(null)
  const isArabic = language === 'ar'
  const t = (arabic, english) => uiTextPair(arabic, english, language)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const frame = requestAnimationFrame(() => {
      smoothScrollToBottom(messagesEndRef.current?.parentElement)
    })
    return () => cancelAnimationFrame(frame)
  }, [messages, open])

  async function sendMessage(event) {
    event.preventDefault()
    const text = draft.trim()
    const attachedFile = file
    if ((!text && !attachedFile) || sending) return

    const messageId = Date.now()
    setMessages((current) => [...current, {
      id: messageId,
      role: 'user',
      text: text || t('حلل الملف المرفق.', 'Analyze the attached file.'),
      fileName: attachedFile?.name,
    }])
    setDraft('')
    if (inputRef.current) {
      inputRef.current.style.height = '42px'
      inputRef.current.style.overflowY = 'hidden'
    }
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setSending(true)
    setUploadProgress(attachedFile ? 0 : null)
    try {
      const form = new FormData()
      form.append('question', text || t('حلل الملف المرفق وأخبرني بأهم ما يحتويه.', 'Analyze the attached file and tell me its key contents.'))
      form.append('mode', 'explain')
      if (attachedFile) form.append('file', attachedFile)
      const { data } = await api.post('/api/tutor', form, {
        timeout: 0,
        onUploadProgress: (event) => {
          if (event.total) setUploadProgress(Math.round((event.loaded / event.total) * 100))
        },
      })
      setMessages((current) => [...current, {
        id: `${messageId}-reply`,
        role: 'assistant',
        text: data.answer,
      }])
    } catch (error) {
      setMessages((current) => [...current, {
        id: `${messageId}-error`,
        role: 'error',
        text: errorText(error),
        file: attachedFile,
      }])
    } finally {
      setSending(false)
      setUploadProgress(null)
    }
  }

  function resizeDraft(event) {
    const textarea = event.currentTarget
    setDraft(textarea.value)
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 96)}px`
    textarea.style.overflowY = textarea.scrollHeight > 96 ? 'auto' : 'hidden'
  }

  return (
    <div className="help-chatbot" dir={isArabic ? 'rtl' : 'ltr'}>
      {open && (
        <section className="help-chatbot-panel" role="dialog" aria-label={t('مساعد المنصة', 'Platform assistant')}>
          <header className="help-chatbot-header">
            <div className="help-chatbot-mark"><Bot size={21} /></div>
            <div className="help-chatbot-heading">
              <strong>{t('مساعد المنصة', 'Platform assistant')}</strong>
              <small>{t('اسأل عن المنصة أو أي موضوع', 'Ask about the platform or anything')}</small>
            </div>
            <button
              type="button"
              className="help-chatbot-close"
              aria-label={t('إغلاق المساعد', 'Close assistant')}
              onClick={() => setOpen(false)}
            >
              <X size={19} />
            </button>
          </header>
          <div className="help-chatbot-messages" aria-live="polite">
            {!messages.length && (
              <div className="help-chatbot-welcome">
                <Sparkles size={20} />
                <p>{t('أهلًا! أقدر أساعدك في استخدام المنصة أو أجاوبك عن أي موضوع.', 'Hi! I can help you use the platform or answer questions about any topic.')}</p>
              </div>
            )}
            {messages.map((message) => (
              <article className={`help-chatbot-message ${message.role}`} key={message.id}>
                <p>{message.text}</p>
                {message.fileName && <small className="tutor-attachment-label"><Paperclip size={13} /> {message.fileName}</small>}
              </article>
            ))}
            {sending && (
              <div className="help-chatbot-typing">
                {uploadProgress === null
                  ? t('يحلل المحتوى ويكتب…', 'Analyzing and writing…')
                  : `${t('جارٍ رفع الملف', 'Uploading file')} · ${uploadProgress}%`}
                {uploadProgress !== null && <progress max="100" value={uploadProgress} />}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
          <form className="help-chatbot-composer" onSubmit={sendMessage}>
            <input
              ref={fileInputRef}
              className="ai-file-input"
              type="file"
              accept="image/*,video/*,audio/*,application/pdf,text/plain,.doc,.docx,.csv,.json"
              onChange={(event) => {
                const nextFile = event.target.files?.[0]
                if (nextFile && nextFile.size > 1024 * 1024 * 1024) {
                  setMessages((current) => [...current, {
                    id: `file-error-${Date.now()}`,
                    role: 'error',
                    text: t('الحد الأقصى لحجم الملف هو 1 جيجابايت', 'Maximum file size is 1 GB'),
                  }])
                  event.target.value = ''
                  return
                }
                setFile(nextFile || null)
              }}
            />
            {file && (
              <div className="help-chatbot-selected-file">
                <span>{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</span>
                <button type="button" aria-label={t('إزالة الملف', 'Remove file')} onClick={() => { setFile(null); if (fileInputRef.current) fileInputRef.current.value = '' }}>
                  <X size={13} />
                </button>
              </div>
            )}
            <div className="help-chatbot-composer-row">
              <button type="button" className="help-chatbot-attach" disabled={sending} title={t('إرفاق ملف حتى 1 جيجابايت', 'Attach a file up to 1 GB')} onClick={() => fileInputRef.current?.click()}>
                <Paperclip size={17} />
              </button>
              <textarea
                ref={inputRef}
                value={draft}
                maxLength={3000}
                rows={1}
                onChange={resizeDraft}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }
                }}
                placeholder={t('اكتب رسالتك…', 'Type your message…')}
                aria-label={t('رسالتك للمساعد', 'Your message to the assistant')}
              />
              <button type="submit" className="help-chatbot-send" disabled={sending || (!draft.trim() && !file)} aria-label={t('إرسال', 'Send')}>
                <Send size={17} />
              </button>
            </div>
          </form>
        </section>
      )}
      <button
        type="button"
        className={`help-chatbot-toggle ${open ? 'is-open' : ''}`}
        aria-label={open ? t('إغلاق المساعد', 'Close assistant') : t('فتح مساعد المنصة', 'Open platform assistant')}
        aria-expanded={open}
        title={open ? t('إغلاق المساعد', 'Close assistant') : t('مساعدة', 'Help')}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <X size={22} /> : <Bot size={24} />}
      </button>
    </div>
  )
}
