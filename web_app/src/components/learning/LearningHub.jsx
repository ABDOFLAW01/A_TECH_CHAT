import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, Bot, Check, FileText, GraduationCap, Link as LinkIcon, Paperclip, Plus, RotateCcw, Send, Sparkles, UploadCloud, X } from 'lucide-react'
import { API_URL, api, getSessionToken, socket } from '../../services/api'
import { roleLevel, uiTextPair } from '../../constants/i18n'
import { errorText, resolveAssetUrl, smoothScrollToBottom } from '../../utils/chat'
import { uploadFileInChunks } from '../../utils/uploads'
import TeacherDirectory from './TeacherDirectory'
import TeacherWorkspace from './TeacherWorkspace'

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
const MAX_RESOURCE_FILE_SIZE = 1024 * 1024 * 1024
const MAX_TUTOR_FILE_SIZE = 1024 * 1024 * 1024
const MAX_TEACHER_POST_FILE_SIZE = 1024 * 1024 * 1024

function inferResourceMetadata(filename) {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  const stageMap = [
    ['primary_1', /الصف\s*الأول\s*الابتدائي|first\s*primary|primary\s*1|grade\s*1|g1/i],
    ['primary_2', /الصف\s*الثاني\s*الابتدائي|primary\s*2|grade\s*2|g2/i],
    ['primary_3', /الصف\s*الثالث\s*الابتدائي|primary\s*3|grade\s*3|g3/i],
    ['primary_4', /الصف\s*الرابع\s*الابتدائي|primary\s*4|grade\s*4|g4/i],
    ['primary_5', /الصف\s*الخامس\s*الابتدائي|primary\s*5|grade\s*5|g5/i],
    ['primary_6', /الصف\s*السادس\s*الابتدائي|primary\s*6|grade\s*6|g6/i],
    ['preparatory_1', /الصف\s*الأول\s*الإعدادي|prep(?:aratory)?\s*1|grade\s*7|g7/i],
    ['preparatory_2', /الصف\s*الثاني\s*الإعدادي|prep(?:aratory)?\s*2|grade\s*8|g8/i],
    ['preparatory_3', /الصف\s*الثالث\s*الإعدادي|prep(?:aratory)?\s*3|grade\s*9|g9/i],
    ['secondary_1', /الصف\s*الأول\s*الثانوي|secondary\s*1|grade\s*10|g10/i],
    ['secondary_2', /الصف\s*الثاني\s*الثانوي|secondary\s*2|grade\s*11|g11/i],
    ['secondary_3', /الصف\s*الثالث\s*الثانوي|secondary\s*3|grade\s*12|g12/i],
    ['university', /جامعة|university|college/i],
  ]
  const stage = stageMap.find(([, pattern]) => pattern.test(base))?.[0]
  const subjectMatch = base.match(/(رياضيات|math(?:ematics)?|كيمياء|chemistry|فيزياء|physics|علوم|science|عربي|arabic|إنجليزي|english|لغة|history|تاريخ|geography|جغرافيا)/i)
  const subject = subjectMatch?.[0] || ''
  return {
    title: base.slice(0, 140) || 'مصدر تعليمي',
    subject: subject.slice(0, 60),
    stage,
  }
}

export default function LearningHub({ tab, user, language, notify, onAskTeacher, onOpenRoom }) {
  const [resources, setResources] = useState([])
  const [libraryView, setLibraryView] = useState('browse')
  const [highlightedResourceId, setHighlightedResourceId] = useState(null)
  const [posts, setPosts] = useState([])
  const [question, setQuestion] = useState('')
  const [lastQuestion, setLastQuestion] = useState('')
  const [answers, setAnswers] = useState([])
  const [busy, setBusy] = useState(false)
  const [tutorFile, setTutorFile] = useState(null)
  const [tutorUploadProgress, setTutorUploadProgress] = useState(null)
  const [tutorUploadId, setTutorUploadId] = useState('')
  const tutorFileInput = useRef(null)
  const tutorMessagesRef = useRef(null)
  const tutorAbortRef = useRef(null)
  const tutorStreamBuffers = useRef(new Map())
  const tutorStreamFrame = useRef(0)
  const [resourceFile, setResourceFile] = useState(null)
  const [resourcePreviewUrl, setResourcePreviewUrl] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const resourceFileInput = useRef(null)
  const [resourceDraft, setResourceDraft] = useState({
    title: '', description: '', subject: '', type: 'summary',
    stage: user.educationStage || 'primary_1', content: '', url: '',
  })
  const [postDraft, setPostDraft] = useState({ title: '', body: '' })
  const [postFile, setPostFile] = useState(null)
  const [postUploadId, setPostUploadId] = useState('')
  const [postUploadProgress, setPostUploadProgress] = useState(null)
  const postFileInput = useRef(null)
  const isArabic = language === 'ar'
  const t = (arabic, english) => uiTextPair(arabic, english, language)
  const isTeacher = user.accountType === 'teacher' && user.teacherApprovalStatus === 'approved'
  const isAdmin = roleLevel(user.role) >= 3

  const loadContent = useCallback(async () => {
    if (tab === 'library') {
      const { data } = await api.get('/api/resources')
      const nextResources = data.resources || []
      setResources(nextResources)
      return nextResources
    }
    if (tab === 'teacher-space') {
      const { data } = await api.get('/api/teacher-space/posts')
      const nextPosts = data.posts || []
      setPosts(nextPosts)
      return nextPosts
    }
    return []
  }, [tab])

  useEffect(() => {
    let active = true
    const endpoint = tab === 'library' ? '/api/resources'
      : tab === 'teacher-space' ? '/api/teacher-space/posts' : ''
    if (!endpoint) return undefined
    const load = () => {
      api.get(endpoint).then(({ data }) => {
        if (!active) return
        if (tab === 'library') setResources(data.resources || [])
        else setPosts(data.posts || [])
      }).catch((error) => {
        if (active) notify(errorText(error))
      })
    }
    load()
    window.addEventListener('learning-content-changed', load)
    socket?.on('learning_resource_changed', load)
    return () => {
      active = false
      window.removeEventListener('learning-content-changed', load)
      socket?.off('learning_resource_changed', load)
    }
  }, [tab, notify])

  useEffect(() => () => {
    if (resourcePreviewUrl) URL.revokeObjectURL(resourcePreviewUrl)
  }, [resourcePreviewUrl])

  useEffect(() => {
    if (tab !== 'library' || !highlightedResourceId ||
        !resources.some((resource) => resource.id === highlightedResourceId)) return
    document.getElementById(`learning-resource-${highlightedResourceId}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [tab, resources, highlightedResourceId])

  useEffect(() => {
    if (tab !== 'tutor') return undefined
    const frame = requestAnimationFrame(() => smoothScrollToBottom(tutorMessagesRef.current))
    return () => cancelAnimationFrame(frame)
  }, [tab, answers, busy])

  function selectResourceFile(file) {
    if (!file) return
    if (file.size > MAX_RESOURCE_FILE_SIZE) {
      notify(t('الحد الأقصى لحجم الملف هو 1 جيجابايت', 'Maximum file size is 1 GB'))
      return
    }
    setResourceFile(file)
    const inferred = inferResourceMetadata(file.name)
    setResourceDraft((current) => ({
      ...current,
      title: current.title || inferred.title,
      subject: current.subject || inferred.subject,
      stage: inferred.stage || current.stage,
    }))
  }

  function openResourcePreview() {
    if (!resourceFile) return
    if (resourcePreviewUrl) URL.revokeObjectURL(resourcePreviewUrl)
    setResourcePreviewUrl(URL.createObjectURL(resourceFile))
  }

  function removeResourceFile() {
    if (resourcePreviewUrl) URL.revokeObjectURL(resourcePreviewUrl)
    setResourcePreviewUrl('')
    setResourceFile(null)
    if (resourceFileInput.current) resourceFileInput.current.value = ''
  }

  async function addResource(event) {
    event.preventDefault()
    const formElement = event.currentTarget
    setBusy(true)
    const form = new FormData()
    Object.entries(resourceDraft).forEach(([key, value]) => form.append(key, value))
    if (resourceFile) form.append('file', resourceFile)
    try {
      const { data } = await api.post('/api/resources', form, { timeout: 0 })
      setResourceDraft((current) => ({ ...current, title: '', description: '', subject: '', content: '', url: '' }))
      removeResourceFile()
      formElement.reset()
      setLibraryView('browse')
      setHighlightedResourceId(data.id)
      window.dispatchEvent(new Event('learning-content-changed'))
      await loadContent()
      notify(t(
        data.status === 'approved' ? 'تم حفظ المصدر وإضافته إلى المكتبة' : 'تم حفظ المصدر وهو الآن قيد المراجعة',
        data.status === 'approved' ? 'Resource saved to the library' : 'Resource saved and submitted for review',
      ))
    } catch (error) {
      notify(t(errorText(error), errorText(error)))
    } finally {
      setBusy(false)
    }
  }

  async function addPost(event) {
    event.preventDefault()
    setBusy(true)
    try {
      let uploadId = postUploadId
      let attachmentId = uploadId
      if (postFile) {
        attachmentId = await uploadFileInChunks(postFile, {
          purpose: 'teacher_post',
          messageId: uploadId ? undefined : crypto.randomUUID(),
          uploadId,
          onUploadId: setPostUploadId,
          onProgress: setPostUploadProgress,
        })
        setPostUploadId(attachmentId)
      }
      await api.post('/api/teacher-space/posts', { ...postDraft, attachmentId })
      setPostDraft({ title: '', body: '' })
      setPostFile(null)
      setPostUploadId('')
      setPostUploadProgress(null)
      if (postFileInput.current) postFileInput.current.value = ''
      notify(t('تم إرسال المنشور للمراجعة', 'Post submitted for review'))
      await loadContent()
    } catch (error) {
      notify(t(errorText(error), errorText(error)))
    } finally {
      setBusy(false)
      setPostUploadProgress(null)
    }
  }

  async function choosePostFile(file) {
    if (!file) return
    if (file.size > MAX_TEACHER_POST_FILE_SIZE) {
      notify(t('الحد الأقصى لحجم المحاضرة هو 1 جيجابايت', 'Maximum lecture size is 1 GB'))
      return
    }
    if (postUploadId) {
      try {
        await api.post(`/api/uploads/${postUploadId}/abort`)
      } catch (error) {
        notify(t(errorText(error), errorText(error)))
        return
      }
    }
    setPostFile(file)
    setPostUploadId('')
  }

  async function removePostFile() {
    if (postUploadId) {
      try {
        await api.post(`/api/uploads/${postUploadId}/abort`)
      } catch (error) {
        notify(t(errorText(error), errorText(error)))
        return
      }
    }
    setPostFile(null)
    setPostUploadId('')
    setPostUploadProgress(null)
    if (postFileInput.current) postFileInput.current.value = ''
  }

  async function reviewItem(kind, item, status) {
    const endpoint = kind === 'resource'
      ? `/api/admin/resources/${item.id}/review`
      : `/api/admin/teacher-space/posts/${item.id}/review`
    try {
      await api.patch(endpoint, { status })
      await loadContent()
      notify(t(status === 'approved' ? 'تم اعتماد المحتوى' : 'تم رفض المحتوى',
        status === 'approved' ? 'Content approved' : 'Content rejected'))
    } catch (error) {
      notify(t(errorText(error), errorText(error)))
    }
  }

  async function chooseTutorFile(file) {
    if (!file) return
    if (file.size > MAX_TUTOR_FILE_SIZE) {
      notify(t('الحد الأقصى لحجم الملف هو 1 جيجابايت', 'Maximum file size is 1 GB'))
      return
    }
    if (tutorUploadId) {
      try {
        await api.post(`/api/uploads/${tutorUploadId}/abort`)
      } catch (error) {
        notify(t(errorText(error), errorText(error)))
        return
      }
    }
    setTutorFile(file)
    setTutorUploadId('')
  }

  function scheduleTutorDrain() {
    if (tutorStreamFrame.current) return
    tutorStreamFrame.current = requestAnimationFrame(() => {
      tutorStreamFrame.current = 0
      const updates = new Map()
      let pending = false
      for (const [requestId, entry] of tutorStreamBuffers.current) {
        const characters = Array.from(entry.pending)
        const batchSize = characters.length > 600 ? 120 : characters.length > 120 ? 48 : 18
        if (characters.length) {
          entry.visible += characters.slice(0, batchSize).join('')
          entry.pending = characters.slice(batchSize).join('')
        }
        const finished = entry.done && !entry.pending
        updates.set(requestId, {
          text: entry.visible,
          finished,
          ...entry.metadata,
        })
        if (finished) tutorStreamBuffers.current.delete(requestId)
        else pending = true
      }
      if (updates.size) {
        setAnswers((current) => current.map((answer) => {
          const update = updates.get(answer.requestId)
          return update ? { ...answer, ...update, streaming: !update.finished } : answer
        }))
      }
      if (pending) scheduleTutorDrain()
    })
  }

  function queueTutorChunk(requestId, chunk) {
    const entry = tutorStreamBuffers.current.get(requestId) || {
      visible: '',
      pending: '',
      done: false,
      metadata: {},
    }
    entry.pending += chunk
    tutorStreamBuffers.current.set(requestId, entry)
    scheduleTutorDrain()
  }

  function finishTutorStream(requestId, metadata = {}) {
    const entry = tutorStreamBuffers.current.get(requestId) || {
      visible: '',
      pending: '',
      done: false,
      metadata: {},
    }
    entry.done = true
    entry.metadata = metadata
    tutorStreamBuffers.current.set(requestId, entry)
    scheduleTutorDrain()
  }

  async function receiveTutorStream(payload, controller) {
    const token = getSessionToken()
    const response = await fetch(`${API_URL}/api/tutor/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}))
      const error = new Error(errorBody.message || errorBody.error || 'تعذر الاتصال بالمعلم الذكي')
      error.response = { data: errorBody }
      throw error
    }
    const reader = response.body?.getReader()
    if (!reader) throw new Error('المتصفح لا يدعم عرض الإجابة المتدفقة')
    const decoder = new TextDecoder()
    let buffer = ''
    let receivedDone = false
    const consumeEvent = (rawEvent) => {
      const lines = rawEvent.split(/\r?\n/)
      const eventName = lines.find((line) => line.startsWith('event:'))?.slice(6).trim()
      const data = lines.filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim()).join('\n')
      if (!data) return
      const eventData = JSON.parse(data)
      if (eventName === 'chunk' && eventData.requestId === payload.requestId) {
        queueTutorChunk(payload.requestId, eventData.chunk || '')
      } else if (eventName === 'done' && eventData.requestId === payload.requestId) {
        receivedDone = true
        finishTutorStream(payload.requestId, eventData)
      } else if (eventName === 'error') {
        const error = new Error(eventData.message || eventData.error || 'تعذر إكمال الإجابة')
        error.response = { data: eventData }
        throw error
      }
    }
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done })
      const events = buffer.split(/\r?\n\r?\n/)
      buffer = events.pop() || ''
      events.forEach(consumeEvent)
      if (done) break
    }
    if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError')
    if (!receivedDone) throw new Error('انقطع اتصال الإجابة قبل اكتمالها')
  }

  async function askTutor(mode = 'explain', retryQuestion = '', retryFile = null) {
    const cleanQuestion = retryQuestion || question.trim() || (mode !== 'explain' ? lastQuestion : '')
    const attachedFile = retryFile || tutorFile
    if ((!cleanQuestion && !attachedFile) || busy) return
    const controller = new AbortController()
    tutorAbortRef.current = controller
    setBusy(true)
    setTutorUploadProgress(attachedFile ? 0 : null)
    if (cleanQuestion) setLastQuestion(cleanQuestion)
    const requestId = crypto.randomUUID()
    let activeTutorUploadId = tutorUploadId
    setAnswers((current) => [...current, {
      kind: 'question',
      text: cleanQuestion || t('حلل الملف المرفق.', 'Analyze the attached file.'),
      fileName: attachedFile?.name,
    }])
    if (question.trim()) setQuestion('')
    if (!retryFile) setTutorFile(null)
    try {
      let attachmentId = tutorUploadId
      if (attachedFile) {
        attachmentId = await uploadFileInChunks(attachedFile, {
          purpose: 'tutor',
          messageId: attachmentId ? undefined : requestId,
          uploadId: attachmentId,
          onUploadId: (id) => {
            activeTutorUploadId = id
            setTutorUploadId(id)
          },
          onProgress: setTutorUploadProgress,
          signal: controller.signal,
        })
        activeTutorUploadId = attachmentId
        setTutorUploadId(attachmentId)
      }
      setTutorUploadProgress(null)
      setAnswers((current) => [...current, {
        kind: 'answer',
        text: '',
        requestId,
        streaming: true,
        fileName: attachedFile?.name,
      }])
      await receiveTutorStream({
        question: cleanQuestion || t('حلل الملف المرفق وأخبرني بأهم ما يحتويه.', 'Analyze the attached file and tell me its key contents.'),
        mode,
        requestId,
        attachmentId,
      }, controller)
      setTutorUploadId('')
    } catch (error) {
      tutorStreamBuffers.current.delete(requestId)
      if (controller.signal.aborted && activeTutorUploadId) {
        await api.post(`/api/uploads/${activeTutorUploadId}/abort`).catch(() => {})
        setTutorUploadId('')
      }
      setAnswers((current) => {
        const index = current.findIndex((answer) => answer.requestId === requestId)
        if (controller.signal.aborted && index >= 0) {
          return current.map((answer, answerIndex) => answerIndex === index
            ? {
              ...answer,
              kind: 'answer',
              text: answer.text || t('تم إيقاف التوليد.', 'Generation stopped.'),
              streaming: false,
              isStopped: true,
            }
            : answer)
        }
        if (controller.signal.aborted) {
          return [...current, {
            kind: 'answer',
            text: t('تم إيقاف التوليد.', 'Generation stopped.'),
          }]
        }
        const message = {
          kind: 'error',
          text: errorText(error),
          question: cleanQuestion,
          mode,
          file: attachedFile,
        }
        if (index < 0) return [...current, message]
        return current.map((answer, answerIndex) => answerIndex === index
          ? { ...answer, ...message, requestId: undefined, streaming: false }
          : answer)
      })
    } finally {
      setBusy(false)
      setTutorUploadProgress(null)
      tutorAbortRef.current = null
    }
  }

  return (
    <div className={`learning-hub learning-${tab}`} dir={isArabic ? 'rtl' : 'ltr'}>
      {tab === 'teachers' && (
        <TeacherDirectory user={user} language={language} notify={notify} onAskTeacher={onAskTeacher} onOpenRoom={onOpenRoom} />
      )}
      {tab === 'library' && (
        <>
          <header className="learning-heading">
            <BookOpen size={24} />
            <div><h2>{t('مكتبة المصادر', 'Learning library')}</h2><p>{t('مصادر منظمة حسب المرحلة والمادة مع حالة مراجعتها.', 'Resources organized by stage and subject with their review status.')}</p></div>
          </header>
          <nav className="learning-library-nav" aria-label={t('التنقل في المكتبة', 'Library navigation')}>
            <button type="button" className={libraryView === 'browse' ? 'selected' : ''} onClick={() => setLibraryView('browse')}>
              <BookOpen size={17} /> {t('تصفح المصادر', 'Browse resources')}
            </button>
            {(isTeacher || isAdmin) && (
              <button type="button" className={libraryView === 'add' ? 'selected' : ''} onClick={() => setLibraryView('add')}>
                <Plus size={17} /> {t('إضافة مصدر', 'Add resource')}
              </button>
            )}
          </nav>
          {libraryView === 'add' && (isTeacher || isAdmin) ? (
            <form className="learning-form" onSubmit={addResource}>
              <h3>{t('إضافة مصدر تعليمي', 'Add a learning resource')}</h3>
              <div className="learning-form-grid">
                <input required maxLength={140} placeholder={t('عنوان المصدر', 'Resource title')} value={resourceDraft.title} onChange={(event) => setResourceDraft({ ...resourceDraft, title: event.target.value })} />
                <input required maxLength={60} placeholder={t('المادة', 'Subject')} value={resourceDraft.subject} onChange={(event) => setResourceDraft({ ...resourceDraft, subject: event.target.value })} />
                <select value={resourceDraft.type} onChange={(event) => setResourceDraft({ ...resourceDraft, type: event.target.value })}>
                  <option value="summary">{t('ملخص', 'Summary')}</option>
                  <option value="link">{t('رابط', 'Link')}</option>
                  <option value="document">{t('مستند', 'Document')}</option>
                  <option value="lecture">{t('محاضرة', 'Lecture')}</option>
                </select>
                <select value={resourceDraft.stage} onChange={(event) => setResourceDraft({ ...resourceDraft, stage: event.target.value })}>
                  {stages.map(([value, arabic, english]) => <option key={value} value={value}>{t(arabic, english)}</option>)}
                </select>
              </div>
              <textarea maxLength={1000} placeholder={t('وصف مختصر', 'Short description')} value={resourceDraft.description} onChange={(event) => setResourceDraft({ ...resourceDraft, description: event.target.value })} />
              <textarea maxLength={12000} placeholder={t('محتوى المصدر أو الملخص', 'Resource or summary content')} value={resourceDraft.content} onChange={(event) => setResourceDraft({ ...resourceDraft, content: event.target.value })} />
              <div className="learning-form-grid">
                <input type="url" placeholder={t('رابط HTTPS اختياري', 'Optional HTTPS link')} value={resourceDraft.url} onChange={(event) => setResourceDraft({ ...resourceDraft, url: event.target.value })} />
                <div
                  className={`resource-dropzone ${dragActive ? 'drag-active' : ''}`}
                  onDragEnter={(event) => { event.preventDefault(); setDragActive(true) }}
                  onDragOver={(event) => event.preventDefault()}
                  onDragLeave={(event) => {
                    event.preventDefault()
                    if (!event.currentTarget.contains(event.relatedTarget)) setDragActive(false)
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    setDragActive(false)
                    selectResourceFile(event.dataTransfer.files?.[0])
                  }}
                  onClick={() => resourceFileInput.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') resourceFileInput.current?.click()
                  }}
                >
                  <input
                    ref={resourceFileInput}
                    name="resourceFile"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt"
                    hidden
                    onChange={(event) => selectResourceFile(event.target.files?.[0])}
                  />
                  {resourceFile ? (
                    <div className="resource-selected-file">
                      <div className="resource-file-icon"><FileText size={38} /><span>{resourceFile.name.split('.').pop()?.toUpperCase() || 'FILE'}</span></div>
                      <strong>{resourceFile.name}</strong>
                      <small>{(resourceFile.size / 1024 / 1024).toFixed(1)} MB</small>
                      <button type="button" onClick={(event) => { event.stopPropagation(); openResourcePreview() }}>
                        {t('معاينة الملف', 'Preview file')}
                      </button>
                    </div>
                  ) : (
                    <>
                      <UploadCloud size={42} />
                      <strong>{t('أسقط الملفات هنا', 'Drop files here')}</strong>
                      <span>{t('PDF أو DOC أو TXT — حتى 1 جيجابايت', 'PDF, DOC or TXT — up to 1 GB')}</span>
                      <button type="button" className="resource-drop-button">
                        {t('اختر ملفًا', 'Choose file')}
                      </button>
                    </>
                  )}
                </div>
              </div>
              <button className="primary-button" disabled={busy}>{t('إرسال للمراجعة', 'Submit for review')}</button>
            </form>
          ) : (
            <section className="learning-library-content">
              <div className="learning-library-list-heading">
                <h3>{t('المصادر المتاحة', 'Available resources')}</h3>
                <span>{resources.length} {t('مصدر', 'resources')}</span>
              </div>
              <div className="learning-card-grid">
                {resources.map((resource) => (
                  <article
                    className={`learning-card ${resource.id === highlightedResourceId ? 'learning-card-highlighted' : ''}`}
                    id={`learning-resource-${resource.id}`}
                    key={resource.id}
                  >
                    <div className="learning-card-icon"><FileText size={19} /></div>
                    <div className="learning-card-content">
                      <h3>{resource.title}</h3>
                      <p>{resource.description || resource.content}</p>
                      <small>{resource.subject} · {resource.creatorName} · {stages.find(([value]) => value === resource.stage)?.[isArabic ? 1 : 2]}</small>
                      <span className={`learning-status learning-status-${resource.status}`}>
                        {resource.status === 'pending' ? t('قيد المراجعة', 'Pending review')
                          : resource.status === 'rejected' ? t('مرفوض', 'Rejected')
                            : t('معتمد', 'Approved')}
                      </span>
                      {resource.url && <a href={resolveAssetUrl(resource.url)} target="_blank" rel="noreferrer"><LinkIcon size={15} /> {t('فتح المصدر', 'Open resource')}</a>}
                      {isAdmin && resource.status === 'pending' && (
                        <div className="learning-actions">
                          <button type="button" onClick={() => reviewItem('resource', resource, 'approved')}><Check size={15} /> {t('موافقة', 'Approve')}</button>
                          <button type="button" onClick={() => reviewItem('resource', resource, 'rejected')}>{t('رفض', 'Reject')}</button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
                {!resources.length && (
                  <div className="learning-library-empty">
                    <BookOpen size={30} />
                    <p>{t('لا توجد مصادر متاحة لهذه المرحلة حتى الآن.', 'No resources are available for this stage yet.')}</p>
                    {(isTeacher || isAdmin) && (
                      <button type="button" onClick={() => setLibraryView('add')}>
                        <Plus size={16} /> {t('إضافة أول مصدر', 'Add the first resource')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      {tab === 'teacher-space' && (
        <>
          <header className="learning-heading">
            <GraduationCap size={24} />
            <div><h2>{t('مساحة الأستاذ', 'Teacher space')}</h2><p>{t('نصائح ومحاضرات ينشرها المعلمون بعد مراجعة الإدارة.', 'Teacher tips and lessons reviewed by administrators.')}</p></div>
          </header>
          <TeacherWorkspace user={user} language={language} notify={notify} />
          {isTeacher && (
            <form className="learning-form" onSubmit={addPost}>
              <h3>{t('نشر نصيحة أو محاضرة', 'Share a tip or lesson')}</h3>
              <input required maxLength={140} placeholder={t('العنوان', 'Title')} value={postDraft.title} onChange={(event) => setPostDraft({ ...postDraft, title: event.target.value })} />
              <textarea required={!postFile} maxLength={8000} placeholder={t('اكتب وصفًا أو محتوى للمحاضرة', 'Write a description or lesson content')} value={postDraft.body} onChange={(event) => setPostDraft({ ...postDraft, body: event.target.value })} />
              <input
                ref={postFileInput}
                className="sr-only"
                type="file"
                accept="image/*,video/*,audio/*,application/pdf,text/plain,text/csv,application/json,application/zip,application/msword,.docx"
                onChange={(event) => choosePostFile(event.target.files?.[0])}
              />
              <div className="teacher-post-upload">
                <button type="button" className="secondary-button" disabled={busy} onClick={() => postFileInput.current?.click()}>
                  <UploadCloud size={17} /> {t('إرفاق محاضرة أو ملف', 'Attach a lesson or file')}
                </button>
                {postFile && (
                  <div className="ai-selected-file">
                    <Paperclip size={13} />
                    <span>{postFile.name} · {(postFile.size / 1024 / 1024).toFixed(1)} MB</span>
                    <button type="button" aria-label={t('إزالة الملف', 'Remove file')} disabled={busy} onClick={removePostFile}><X size={14} /></button>
                  </div>
                )}
              </div>
              {postUploadProgress !== null && <progress max="100" value={postUploadProgress} aria-label={t('تقدم رفع المحاضرة', 'Lesson upload progress')} />}
              <button className="primary-button" disabled={busy}>{busy && postFile ? t('جارٍ رفع المحاضرة…', 'Uploading lesson…') : t('إرسال للمراجعة', 'Submit for review')}</button>
            </form>
          )}
          <div className="learning-post-list">
            {posts.map((post) => (
              <article className="learning-post" key={post.id}>
                <h3>{post.title}</h3><p>{post.body}</p>
                <small>{post.teacherName} · {new Date(post.createdAt).toLocaleDateString(language)}</small>
                {post.status === 'pending' && <span className="learning-pending">{t('قيد المراجعة', 'Pending review')}</span>}
                {post.resourceUrl && <a href={resolveAssetUrl(post.resourceUrl)} target="_blank" rel="noreferrer"><LinkIcon size={15} /> {t('فتح المرفق', 'Open attachment')}</a>}
                {isAdmin && post.status === 'pending' && (
                  <div className="learning-actions">
                    <button type="button" onClick={() => reviewItem('post', post, 'approved')}><Check size={15} /> {t('موافقة', 'Approve')}</button>
                    <button type="button" onClick={() => reviewItem('post', post, 'rejected')}>{t('رفض', 'Reject')}</button>
                  </div>
                )}
              </article>
            ))}
            {!posts.length && <p className="modal-hint">{t('لا توجد منشورات بعد.', 'No posts yet.')}</p>}
          </div>
        </>
      )}

      {tab === 'tutor' && (
        <>
          <header className="learning-heading">
            <Bot size={24} />
            <div><h2>{t('المعلم الذكي', 'AI tutor')}</h2><p>{t('اسأل عن دروسك أو تحدث معه في أي موضوع؛ يستعين بالمصادر عند الحاجة.', 'Ask about lessons or chat about any topic; library sources are used when relevant.')}</p></div>
          </header>
          <div className="tutor-chat">
            <div className="tutor-actions">
              <button type="button" onClick={() => askTutor('simplify')}><Sparkles size={15} /> {t('بسّط الشرح', 'Simplify')}</button>
              <button type="button" onClick={() => askTutor('summarize')}>{t('لخّص في نقاط', 'Summarize')}</button>
              <button type="button" onClick={() => askTutor('quiz')}>{t('اختبار سريع', 'Quick quiz')}</button>
            </div>
            <div className="tutor-messages" ref={tutorMessagesRef}>
              {!answers.length && <p className="modal-hint">{t('اسأله عن دروسك أو ابدأ معه أي محادثة.', 'Ask about lessons or start any conversation.')}</p>}
              {answers.map((answer, index) => (
                <article className={`tutor-message ${answer.kind}`} key={`${answer.kind}-${index}`}>
                  <p>{answer.text}</p>
                  {answer.isFallback && <small className="tutor-model-badge">{t('أجاب نموذج احتياطي', 'Fallback model')}: {answer.modelUsed}</small>}
                  {answer.fileName && <small className="tutor-attachment-label"><Paperclip size={13} /> {answer.fileName}</small>}
                  {answer.kind === 'error' && (
                    <button
                      type="button"
                      className="tutor-retry"
                      disabled={busy}
                      onClick={() => askTutor(answer.mode, answer.question, answer.file)}
                    >
                      <RotateCcw size={15} /> {t('إعادة المحاولة', 'Try again')}
                    </button>
                  )}
                  {answer.sources?.length > 0 && (
                    <div className="tutor-sources">
                      <strong>{t('المصادر', 'Sources')}</strong>
                      {answer.sources.map((source) => (
                        <a key={source.id} href={source.url ? resolveAssetUrl(source.url) : undefined} target="_blank" rel="noreferrer">
                          [{source.reference}] {source.title} · {source.subject}
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              ))}
              {busy && (
                <div className="tutor-message tutor-progress" role="status">
                  {tutorUploadProgress === null
                    ? t('جارٍ تحليل المحتوى وتجهيز الإجابة…', 'Analyzing your content and preparing a response…')
                    : `${t('جارٍ رفع الملف إلى المساعد', 'Uploading file to the assistant')} · ${tutorUploadProgress}%`}
                  {tutorUploadProgress !== null && (
                    <progress max="100" value={tutorUploadProgress} aria-label={t('تقدم رفع الملف', 'File upload progress')} />
                  )}
                  <button type="button" className="tutor-stop" onClick={() => tutorAbortRef.current?.abort()}>
                    <X size={14} /> {t('إيقاف التوليد', 'Stop generating')}
                  </button>
                </div>
              )}
            </div>
            <form className="tutor-prompt" onSubmit={(event) => { event.preventDefault(); askTutor() }}>
              <input
                ref={tutorFileInput}
                className="ai-file-input sr-only"
                type="file"
                accept="image/*,video/*,audio/*,application/pdf,text/plain,.doc,.docx,.csv,.json"
                onChange={(event) => chooseTutorFile(event.target.files?.[0])}
              />
              <button
                type="button"
                className="ai-attach-button"
                disabled={busy}
                title={t('إرفاق صورة أو فيديو أو ملف حتى 1 جيجابايت', 'Attach an image, video or file up to 1 GB')}
                onClick={() => tutorFileInput.current?.click()}
              >
                <Paperclip size={18} />
              </button>
              <div className="tutor-input-stack">
                {tutorFile && (
                  <div className="ai-selected-file">
                    <Paperclip size={13} />
                    <span>{tutorFile.name} · {(tutorFile.size / 1024 / 1024).toFixed(1)} MB</span>
                    <button type="button" aria-label={t('إزالة الملف', 'Remove file')} onClick={async () => {
                      if (tutorUploadId) {
                        try { await api.post(`/api/uploads/${tutorUploadId}/abort`) } catch (error) {
                          notify(t(errorText(error), errorText(error)))
                          return
                        }
                      }
                      setTutorFile(null)
                      setTutorUploadId('')
                      if (tutorFileInput.current) tutorFileInput.current.value = ''
                    }}>
                      <X size={14} />
                    </button>
                  </div>
                )}
                <textarea value={question} maxLength={3000} onChange={(event) => setQuestion(event.target.value)} placeholder={t('اكتب سؤالك أو رسالتك هنا…', 'Type a question or message…')} />
              </div>
              <button className="primary-button" disabled={busy || (!question.trim() && !tutorFile)} title={t('إرسال للمساعد', 'Send to assistant')}><Send size={17} /></button>
            </form>
          </div>
        </>
      )}
      {resourcePreviewUrl && (
        <div className="resource-preview-backdrop" role="dialog" aria-modal="true" onMouseDown={(event) => {
          if (event.target === event.currentTarget) removeResourceFile()
        }}>
          <div className="resource-preview-modal">
            <header>
              <strong>{resourceFile?.name}</strong>
              <button type="button" className="icon-button" title={t('إغلاق', 'Close')} onClick={removeResourceFile}><X size={18} /></button>
            </header>
            {resourceFile?.type === 'application/pdf' ? (
              <iframe title={resourceFile.name} src={resourcePreviewUrl} />
            ) : (
              <div className="resource-preview-placeholder">
                <FileText size={72} />
                <strong>{resourceFile?.name}</strong>
                <small>{t('معاينة المستند غير مدعومة هنا؛ سيُرفق وسيظهر للقراءة بعد الاعتماد.', 'Document preview is unavailable here; it will be attached and readable after approval.')}</small>
              </div>
            )}
            <footer>
              <button type="button" className="secondary-button" onClick={() => resourceFileInput.current?.click()}>{t('اختيار ملف آخر', 'Choose another file')}</button>
              <button type="button" className="secondary-button" onClick={removeResourceFile}>{t('إزالة الملف', 'Remove file')}</button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}
