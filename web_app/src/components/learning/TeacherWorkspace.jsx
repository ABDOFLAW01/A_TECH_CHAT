import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Check, ClipboardList, DoorOpen, FileText, Link as LinkIcon, MessageCircle, Paperclip, Plus, Radio, UsersRound, X } from 'lucide-react'
import { api } from '../../services/api'
import { uiTextPair } from '../../constants/i18n'
import LiveLectureRoom from './LiveLectureRoom'
import { uploadFileInChunks } from '../../utils/uploads'

export default function TeacherWorkspace({ user, language, notify }) {
  const [communities, setCommunities] = useState([])
  const [communityId, setCommunityId] = useState('')
  const [roster, setRoster] = useState([])
  const [invites, setInvites] = useState([])
  const [students, setStudents] = useState([])
  const [questions, setQuestions] = useState([])
  const [quizzes, setQuizzes] = useState([])
  const [quizStats, setQuizStats] = useState([])
  const [communityPosts, setCommunityPosts] = useState([])
  const [lectures, setLectures] = useState([])
  const [liveSessions, setLiveSessions] = useState([])
  const [attendance, setAttendance] = useState([])
  const [quizDraft, setQuizDraft] = useState({ title: '', prompt: '', options: '', correctAnswer: '0' })
  const [postDraft, setPostDraft] = useState({ title: '', body: '', linkUrl: '' })
  const [postFile, setPostFile] = useState(null)
  const [postUploadId, setPostUploadId] = useState('')
  const [postUploadProgress, setPostUploadProgress] = useState(null)
  const [roomDraftState, setRoomDraftState] = useState(null)
  const [lectureDraft, setLectureDraft] = useState({ title: '', startsAt: '' })
  const [questionDraft, setQuestionDraft] = useState({ title: '', body: '' })
  const [questionFile, setQuestionFile] = useState(null)
  const [questionUploadId, setQuestionUploadId] = useState('')
  const [questionUploadProgress, setQuestionUploadProgress] = useState(null)
  const questionFileInput = useRef(null)
  const postFileInput = useRef(null)
  const [answersDraft, setAnswersDraft] = useState({})
  const [attendanceDraft, setAttendanceDraft] = useState({})
  const [selectedLecture, setSelectedLecture] = useState('')
  const [activeQuiz, setActiveQuiz] = useState(null)
  const [activeLiveSession, setActiveLiveSession] = useState(null)
  const [quizAnswers, setQuizAnswers] = useState({})
  const [busy, setBusy] = useState(false)
  const isTeacher = user.accountType === 'teacher' && user.teacherApprovalStatus === 'approved'
  const t = (ar, en) => uiTextPair(ar, en, language)
  const selectedCommunity = useMemo(
    () => communities.find((community) => String(community.id) === String(communityId)),
    [communities, communityId],
  )
  const roomDraft = roomDraftState?.communityId === String(communityId)
    ? roomDraftState
    : { name: selectedCommunity?.name || '', description: selectedCommunity?.description || '' }
  const communityRoster = roster.filter((student) => String(student.community_id) === String(communityId))

  const loadWorkspace = useCallback(async () => {
    try {
      if (isTeacher) {
        const [communityResult, rosterResult, inviteResult] = await Promise.all([
          api.get('/api/teachers/me/communities'),
          api.get('/api/teachers/me/roster'),
          api.get('/api/communities/invites/mine'),
        ])
        const nextCommunities = communityResult.data.communities || []
        setCommunities(nextCommunities)
        setRoster(rosterResult.data.students || [])
        setInvites(inviteResult.data.invites || [])
        setCommunityId((current) => current || String(nextCommunities[0]?.id || ''))
      } else {
        const [communityResult, inviteResult] = await Promise.all([
          api.get('/api/communities'),
          api.get('/api/communities/invites/mine'),
        ])
        const nextCommunities = (communityResult.data.communities || []).filter((item) => item.isMember)
        setCommunities(nextCommunities)
        setInvites(inviteResult.data.invites || [])
        setCommunityId((current) => nextCommunities.some((item) => String(item.id) === current)
          ? current : String(nextCommunities[0]?.id || ''))
      }
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }, [isTeacher, notify])

  const loadCommunity = useCallback(async () => {
    if (!communityId) {
      setQuestions([])
      setQuizzes([])
      setQuizStats([])
      setCommunityPosts([])
      setLectures([])
      setLiveSessions([])
      setAttendance([])
      return
    }
    try {
      const requests = [
        api.get(`/api/communities/${communityId}/questions`),
        api.get(`/api/communities/${communityId}/quizzes`),
        api.get(`/api/communities/${communityId}/lectures`),
        api.get(`/api/communities/${communityId}/live-sessions`),
        api.get(`/api/communities/${communityId}/posts`),
      ]
      if (isTeacher) {
        requests.push(api.get(`/api/communities/${communityId}/attendance`))
        requests.push(api.get(`/api/communities/${communityId}/quiz-stats`))
      }
      const results = await Promise.all(requests)
      setQuestions(results[0].data.questions || [])
      setQuizzes(results[1].data.quizzes || [])
      setLectures(results[2].data.lectures || [])
      setLiveSessions(results[3].data.sessions || [])
      setCommunityPosts(results[4].data.posts || [])
      if (isTeacher) {
        setAttendance(results[5].data.attendance || [])
        setQuizStats(results[6].data.stats || [])
      } else {
        setQuizStats([])
      }
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }, [communityId, isTeacher, notify])

  useEffect(() => { loadWorkspace() }, [loadWorkspace])
  useEffect(() => { loadCommunity() }, [loadCommunity])
  useEffect(() => {
    if (!isTeacher || !selectedCommunity) {
      setStudents([])
      return undefined
    }
    let active = true
    api.get('/api/teachers/discover', {
      params: {
        stage: selectedCommunity.education_stage,
        track: selectedCommunity.track,
        subject: selectedCommunity.subject,
      },
    }).then(({ data }) => { if (active) setStudents(data.students || []) })
      .catch((error) => { if (active) notify(error.response?.data?.error || error.message) })
    return () => { active = false }
  }, [isTeacher, notify, selectedCommunity])

  async function respondToInvite(inviteId, decision) {
    try {
      await api.post(`/api/communities/invites/${inviteId}/respond`, { decision })
      await loadWorkspace()
      notify(decision === 'accepted' ? t('تم قبول الدعوة', 'Invitation accepted') : t('تم رفض الدعوة', 'Invitation declined'))
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }

  async function inviteStudent(studentId) {
    if (!communityId) return
    try {
      await api.post(`/api/communities/${communityId}/invites`, { studentId })
      notify(t('تم إرسال الدعوة للطالب', 'Invitation sent to student'))
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }

  async function createLecture(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await api.post(`/api/communities/${communityId}/live-sessions`, {
        title: lectureDraft.title,
        startsAt: lectureDraft.startsAt ? new Date(lectureDraft.startsAt).toISOString() : '',
      })
      setLectureDraft({ title: '', startsAt: '' })
      await loadCommunity()
      notify(t('تمت جدولة المحاضرة المباشرة للمجتمع', 'Live lecture scheduled for the community'))
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    } finally {
      setBusy(false)
    }
  }

  async function publishQuiz(event) {
    event.preventDefault()
    const options = quizDraft.options.split('\n').map((item) => item.trim()).filter(Boolean)
    setBusy(true)
    try {
      await api.post(`/api/communities/${communityId}/quizzes`, {
        title: quizDraft.title,
        questions: [{
          prompt: quizDraft.prompt,
          options,
          correctAnswer: Number(quizDraft.correctAnswer),
        }],
      })
      setQuizDraft({ title: '', prompt: '', options: '', correctAnswer: '0' })
      await loadCommunity()
      notify(t('تم نشر الاختبار داخل المجتمع', 'Quiz published in the community'))
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    } finally {
      setBusy(false)
    }
  }

  async function saveRoomDetails(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await api.patch(`/api/communities/${communityId}`, {
        name: roomDraft.name,
        description: roomDraft.description,
      })
      await loadWorkspace()
      notify(t('تم تحديث اسم الغرفة ووصفها', 'Room name and description updated'))
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    } finally {
      setBusy(false)
    }
  }

  async function publishCommunityPost(event) {
    event.preventDefault()
    setBusy(true)
    try {
      let attachmentId = postUploadId
      if (postFile) {
        attachmentId = await uploadFileInChunks(postFile, {
          purpose: 'community_post',
          communityId: Number(communityId),
          messageId: postUploadId || crypto.randomUUID(),
          uploadId: postUploadId || undefined,
          onUploadId: setPostUploadId,
          onProgress: setPostUploadProgress,
        })
        setPostUploadId(attachmentId)
      }
      await api.post(`/api/communities/${communityId}/posts`, { ...postDraft, attachmentId })
      setPostDraft({ title: '', body: '', linkUrl: '' })
      setPostFile(null)
      setPostUploadId('')
      setPostUploadProgress(null)
      if (postFileInput.current) postFileInput.current.value = ''
      await loadCommunity()
      notify(t('تم نشر المحتوى داخل غرفة المدرس', 'Post published in the teacher room'))
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    } finally {
      setBusy(false)
      setPostUploadProgress(null)
    }
  }

  async function removePostFile() {
    if (postUploadId) {
      try {
        await api.post(`/api/uploads/${postUploadId}/abort`)
      } catch (error) {
        notify(error.response?.data?.error || error.message)
        return
      }
    }
    setPostFile(null)
    setPostUploadId('')
    setPostUploadProgress(null)
    if (postFileInput.current) postFileInput.current.value = ''
  }

  async function downloadPostAttachment(post) {
    try {
      const { data } = await api.get(post.attachment_url, { responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = post.attachment_name || 'teacher-room-file'
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }

  async function submitQuestion(event) {
    event.preventDefault()
    setBusy(true)
    try {
      let attachmentId = questionUploadId
      if (questionFile) {
        attachmentId = await uploadFileInChunks(questionFile, {
          purpose: 'community_question',
          communityId: Number(communityId),
          messageId: questionUploadId ? undefined : crypto.randomUUID(),
          uploadId: questionUploadId,
          onUploadId: setQuestionUploadId,
          onProgress: setQuestionUploadProgress,
        })
        setQuestionUploadId(attachmentId)
      }
      await api.post(`/api/communities/${communityId}/questions`, {
        ...questionDraft,
        subject: selectedCommunity?.subject || '',
        attachmentId,
      })
      setQuestionDraft({ title: '', body: '' })
      setQuestionFile(null)
      setQuestionUploadId('')
      setQuestionUploadProgress(null)
      if (questionFileInput.current) questionFileInput.current.value = ''
      await loadCommunity()
      notify(t('تم إرسال سؤالك إلى مدرس المجتمع', 'Your question was sent to the community teacher'))
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    } finally {
      setBusy(false)
    }
  }

  async function removeQuestionFile() {
    if (questionUploadId) {
      try {
        await api.post(`/api/uploads/${questionUploadId}/abort`)
      } catch (error) {
        notify(error.response?.data?.error || error.message)
        return
      }
    }
    setQuestionFile(null)
    setQuestionUploadId('')
    setQuestionUploadProgress(null)
    if (questionFileInput.current) questionFileInput.current.value = ''
  }

  async function downloadQuestionAttachment(question) {
    try {
      const { data } = await api.get(question.attachment_url, { responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = question.attachment_name || 'question-attachment'
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }

  async function answerQuestion(questionId) {
    const body = String(answersDraft[questionId] || '').trim()
    if (!body) return
    try {
      const { data } = await api.post(`/api/community-questions/${questionId}/answers`, { body })
      await api.post(`/api/community-questions/${questionId}/pin/${data.id}`)
      setAnswersDraft((current) => ({ ...current, [questionId]: '' }))
      await loadCommunity()
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }

  async function markAttendance(event) {
    event.preventDefault()
    const records = communityRoster
      .filter((student) => attendanceDraft[student.id])
      .map((student) => ({ userId: student.id, status: attendanceDraft[student.id] }))
    if (!records.length || !selectedLecture) {
      notify(t('اختر محاضرة وحدد حالة طالب واحد على الأقل', 'Choose a lecture and mark at least one student'))
      return
    }
    try {
      await api.put(`/api/lectures/${selectedLecture}/attendance`, { records })
      setAttendanceDraft({})
      await loadCommunity()
      notify(t('تم حفظ سجلات الحضور', 'Attendance records saved'))
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }

  async function openQuiz(quizId) {
    try {
      const { data } = await api.get(`/api/quizzes/${quizId}`)
      setActiveQuiz(data)
      setQuizAnswers({})
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }

  async function submitQuiz(event) {
    event.preventDefault()
    if (!activeQuiz) return
    try {
      const answers = activeQuiz.questions.map((question) => ({
        questionId: question.id,
        answer: Number(quizAnswers[question.id]),
      }))
      const { data } = await api.post(`/api/quizzes/${activeQuiz.quiz.id}/submissions`, { answers })
      notify(`${t('نتيجتك', 'Your score')}: ${data.score}%`)
      setActiveQuiz(null)
      await loadCommunity()
    } catch (error) {
      notify(error.response?.data?.error || error.message)
    }
  }

  const pendingStudentInvites = invites.filter((invite) => invite.student_id === user.id && invite.status === 'pending')

  return (
    <section className="teacher-workspace">
      {pendingStudentInvites.length > 0 && (
        <div className="teacher-invitations">
          <h3>{t('دعوات الانضمام لمجتمع مدرس', 'Invitations to teacher communities')}</h3>
          {pendingStudentInvites.map((invite) => (
            <div className="teacher-invitation-row" key={invite.id}>
              <span>{invite.community_name} · {invite.teacher_name} · {invite.subject}</span>
              <button type="button" className="secondary-button" onClick={() => respondToInvite(invite.id, 'accepted')}><Check size={14} /> {t('قبول', 'Accept')}</button>
              <button type="button" className="secondary-button" onClick={() => respondToInvite(invite.id, 'declined')}>{t('رفض', 'Decline')}</button>
            </div>
          ))}
        </div>
      )}
      {activeLiveSession && (
        <LiveLectureRoom
          session={activeLiveSession}
          user={user}
          language={language}
          onClose={() => setActiveLiveSession(null)}
        />
      )}
      {!isTeacher && communities.length === 0 && (
        <p className="modal-hint">{t('ستظهر هنا مجتمعات المدرسين بعد قبول دعواتهم.', 'Teacher communities will appear here after you accept an invitation.')}</p>
      )}
      {communities.length > 0 && (
        <>
          <div className="teacher-community-selector">
            <label>
              <UsersRound size={16} /> {t('المجتمع التعليمي', 'Learning community')}
              <select value={communityId} onChange={(event) => setCommunityId(event.target.value)}>
                {communities.map((community) => (
                  <option key={community.id} value={community.id}>
                    {community.name} · {community.subject || ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {isTeacher && selectedCommunity && (
            <div className="learning-card-grid">
              <form className="learning-form teacher-tool-card" onSubmit={saveRoomDetails}>
                <h3><UsersRound size={17} /> {t('إعدادات غرفة المدرس', 'Teacher room settings')}</h3>
                <input required minLength={2} maxLength={80} value={roomDraft.name} onChange={(event) => setRoomDraftState({ ...roomDraft, communityId: String(communityId), name: event.target.value })} placeholder={t('اسم الغرفة', 'Room name')} />
                <textarea maxLength={500} value={roomDraft.description} onChange={(event) => setRoomDraftState({ ...roomDraft, communityId: String(communityId), description: event.target.value })} placeholder={t('وصف الغرفة', 'Room description')} />
                <button className="secondary-button" disabled={busy}>{t('حفظ بيانات الغرفة', 'Save room details')}</button>
              </form>
              <section className="learning-form teacher-tool-card">
                <h3><UsersRound size={17} /> {t('طلاب المجتمع', 'Community students')} · {communityRoster.length}</h3>
                {communityRoster.map((student) => (
                  <div className="teacher-invitation-row" key={`roster-${student.id}`}>
                    <span>{student.name}</span>
                    <small>{student.education_stage} · {student.education_track}</small>
                  </div>
                ))}
                {!communityRoster.length && <small>{t('لم ينضم طلاب إلى المجتمع بعد.', 'No students have joined this community yet.')}</small>}
              </section>
              <section className="learning-form teacher-tool-card">
                <h3><UsersRound size={17} /> {t('الطلاب المطابقون للمجتمع', 'Students matching this community')}</h3>
                <p>{selectedCommunity.education_stage} · {selectedCommunity.track} · {selectedCommunity.subject}</p>
                {students.map((student) => (
                  <div className="teacher-invitation-row" key={student.id}>
                    <span>{student.name}</span>
                    <button type="button" className="secondary-button" onClick={() => inviteStudent(student.id)}>
                      <Plus size={14} /> {t('دعوة', 'Invite')}
                    </button>
                  </div>
                ))}
                {!students.length && <small>{t('لا يوجد طلاب مطابقون حاليًا.', 'No matching students yet.')}</small>}
              </section>
              <form className="learning-form teacher-tool-card" onSubmit={createLecture}>
                <h3><Radio size={17} /> {t('جدولة محاضرة مباشرة', 'Schedule a live lecture')}</h3>
                <input required maxLength={160} value={lectureDraft.title} onChange={(event) => setLectureDraft({ ...lectureDraft, title: event.target.value })} placeholder={t('عنوان المحاضرة', 'Lecture title')} />
                <input type="datetime-local" value={lectureDraft.startsAt} onChange={(event) => setLectureDraft({ ...lectureDraft, startsAt: event.target.value })} />
                <button className="primary-button" disabled={busy}><Plus size={15} /> {t('جدولة داخل المجتمع', 'Schedule in community')}</button>
              </form>
              <form className="learning-form teacher-tool-card" onSubmit={publishQuiz}>
                <h3><ClipboardList size={17} /> {t('إنشاء اختبار سريع', 'Create a quick quiz')}</h3>
                <input required maxLength={160} value={quizDraft.title} onChange={(event) => setQuizDraft({ ...quizDraft, title: event.target.value })} placeholder={t('عنوان الاختبار', 'Quiz title')} />
                <input required maxLength={500} value={quizDraft.prompt} onChange={(event) => setQuizDraft({ ...quizDraft, prompt: event.target.value })} placeholder={t('السؤال', 'Question')} />
                <textarea required value={quizDraft.options} onChange={(event) => setQuizDraft({ ...quizDraft, options: event.target.value })} placeholder={t('اختيار في كل سطر (سطران على الأقل)', 'One option per line (at least two)')} />
                <select value={quizDraft.correctAnswer} onChange={(event) => setQuizDraft({ ...quizDraft, correctAnswer: event.target.value })}>
                  {quizDraft.options.split('\n').filter((item) => item.trim()).map((item, index) => <option key={`${item}-${index}`} value={index}>{t('الإجابة الصحيحة', 'Correct answer')}: {item}</option>)}
                </select>
                <button className="primary-button" disabled={busy}><Plus size={15} /> {t('نشر الاختبار', 'Publish quiz')}</button>
              </form>
            </div>
          )}
          <section className="teacher-live-list">
            <h3><BookOpen size={17} /> {t('المنشورات والشروحات', 'Posts and lessons')}</h3>
            {isTeacher && selectedCommunity?.type === 'teacher_room' && (
              <form className="learning-form teacher-tool-card" onSubmit={publishCommunityPost}>
                <input required minLength={2} maxLength={160} value={postDraft.title} onChange={(event) => setPostDraft({ ...postDraft, title: event.target.value })} placeholder={t('عنوان الشرح أو النصيحة', 'Lesson or tip title')} />
                <textarea maxLength={10000} value={postDraft.body} onChange={(event) => setPostDraft({ ...postDraft, body: event.target.value })} placeholder={t('اكتب شرحًا أو نصيحة للطلاب', 'Write an explanation or tip for students')} />
                <input type="url" maxLength={2048} value={postDraft.linkUrl} onChange={(event) => setPostDraft({ ...postDraft, linkUrl: event.target.value })} placeholder={t('رابط اختياري يبدأ بـ https://', 'Optional link starting with https://')} dir="ltr" />
                <input ref={postFileInput} type="file" className="sr-only" onChange={(event) => setPostFile(event.target.files?.[0] || null)} />
                <div className="teacher-post-upload">
                  <button type="button" className="secondary-button" disabled={busy} onClick={() => postFileInput.current?.click()}><Paperclip size={15} /> {t('إرفاق ملف', 'Attach a file')}</button>
                  {postFile && <div className="ai-selected-file"><Paperclip size={13} /><span>{postFile.name}</span><button type="button" onClick={removePostFile} disabled={busy}><X size={14} /></button></div>}
                </div>
                {postUploadProgress !== null && <progress max="100" value={postUploadProgress} />}
                <button className="primary-button" disabled={busy}><Plus size={15} /> {t('نشر في الغرفة', 'Publish to room')}</button>
              </form>
            )}
            {communityPosts.map((post) => (
              <article className="learning-post" key={post.id}>
                <small><FileText size={13} /> {post.teacher_name} · {new Date(post.created_at).toLocaleString(language)}</small>
                <h3>{post.title}</h3>
                {post.body && <p>{post.body}</p>}
                {post.link_url && <a className="teacher-room-post-link" href={post.link_url} target="_blank" rel="noreferrer"><LinkIcon size={14} /> {post.link_url}</a>}
                {post.attachment_url && <button type="button" className="secondary-button" onClick={() => downloadPostAttachment(post)}><Paperclip size={14} /> {post.attachment_name}</button>}
              </article>
            ))}
            {!communityPosts.length && <p className="modal-hint">{t('لا توجد منشورات في هذه الغرفة بعد.', 'No posts in this room yet.')}</p>}
          </section>
          {isTeacher && lectures.length > 0 && (
            <form className="learning-form attendance-form" onSubmit={markAttendance}>
              <h3>{t('متابعة الحضور والغياب', 'Attendance tracking')}</h3>
              <select required value={selectedLecture} onChange={(event) => setSelectedLecture(event.target.value)}>
                <option value="">{t('اختر المحاضرة', 'Choose a lecture')}</option>
                {lectures.map((lecture) => <option key={lecture.id} value={lecture.id}>{lecture.title} · {new Date(lecture.starts_at).toLocaleString(language)}</option>)}
              </select>
              {communityRoster.map((student) => (
                <label className="attendance-student-row" key={student.id}>
                  <span>{student.name}</span>
                  <select value={attendanceDraft[student.id] || ''} onChange={(event) => setAttendanceDraft((current) => ({ ...current, [student.id]: event.target.value }))}>
                    <option value="">{t('لم يُسجل بعد', 'Not recorded')}</option>
                    <option value="present">{t('حاضر', 'Present')}</option>
                    <option value="absent">{t('غائب', 'Absent')}</option>
                    <option value="excused">{t('بعذر', 'Excused')}</option>
                  </select>
                </label>
              ))}
              <button className="primary-button"><Check size={15} /> {t('حفظ الحضور وإرسال تنبيهات الغياب', 'Save attendance and send absence alerts')}</button>
              {attendance.length > 0 && <small>{t('تُحفظ كل حالة غياب كتَصعيد متدرج؛ العذر المعتمد يلغي أثر الغياب.', 'Absences trigger escalating warnings; an approved excuse removes the strike.')}</small>}
            </form>
          )}
          {lectures.length > 0 && (
            <section className="teacher-live-list">
              <h3><Radio size={17} /> {t('المحاضرات المجدولة', 'Scheduled lectures')}</h3>
              {lectures.map((lecture) => (
                <div className="teacher-invitation-row" key={lecture.id}>
                  <span>{lecture.title} · {new Date(lecture.starts_at).toLocaleString(language)}</span>
                </div>
              ))}
            </section>
          )}
          {liveSessions.length > 0 && (
            <section className="teacher-live-list">
              <h3><Radio size={17} /> {t('غرف البث المباشر', 'Live lecture rooms')}</h3>
              {liveSessions.map((session) => (
                <div className="teacher-invitation-row" key={session.id}>
                  <span>{session.title} · {session.status === 'live' ? t('مباشر الآن', 'Live now') : new Date(session.starts_at || session.created_at).toLocaleString(language)}</span>
                  <button type="button" className="secondary-button" onClick={() => setActiveLiveSession(session)}><DoorOpen size={14} /> {t('دخول', 'Join')}</button>
                </div>
              ))}
            </section>
          )}
          {quizzes.length > 0 && (
            <section className="teacher-live-list">
              <h3><ClipboardList size={17} /> {t('اختبارات المجتمع', 'Community quizzes')}</h3>
              {quizzes.map((quiz) => (
                <div className="teacher-invitation-row" key={quiz.id}>
                  <span>{quiz.title}{quiz.my_score !== null && quiz.my_score !== undefined ? ` · ${quiz.my_score}%` : ''}</span>
                  {!isTeacher && quiz.my_score == null && <button type="button" className="secondary-button" onClick={() => openQuiz(quiz.id)}>{t('ابدأ الاختبار', 'Take quiz')}</button>}
                  {isTeacher && <small>
                    {t('الإجابات', 'Submissions')}: {quizStats.find((stat) => stat.id === quiz.id)?.submissions || 0}
                    {' · '}{t('متوسط الدرجة', 'Average score')}: {Math.round(quizStats.find((stat) => stat.id === quiz.id)?.average_score || 0)}%
                  </small>}
                </div>
              ))}
            </section>
          )}
          {activeQuiz && (
            <form className="learning-form" onSubmit={submitQuiz}>
              <h3>{activeQuiz.quiz.title}</h3>
              {activeQuiz.questions.map((question) => (
                <fieldset key={question.id}>
                  <legend>{question.prompt}</legend>
                  {question.options.map((option, index) => (
                    <label className="auth-consent" key={`${question.id}-${index}`}>
                      <input type="radio" name={`quiz-${question.id}`} checked={Number(quizAnswers[question.id]) === index} onChange={() => setQuizAnswers((current) => ({ ...current, [question.id]: index }))} required />
                      {option}
                    </label>
                  ))}
                </fieldset>
              ))}
              <button className="primary-button">{t('تسليم الاختبار', 'Submit quiz')}</button>
            </form>
          )}
          <section className="teacher-qa">
            <h3><MessageCircle size={17} /> {t('اسأل مدرس المجتمع', 'Ask your community teacher')}</h3>
            {!isTeacher && (
              <form className="learning-form" onSubmit={submitQuestion}>
                <input required maxLength={160} value={questionDraft.title} onChange={(event) => setQuestionDraft({ ...questionDraft, title: event.target.value })} placeholder={t('عنوان السؤال', 'Question title')} />
                <textarea required maxLength={10000} value={questionDraft.body} onChange={(event) => setQuestionDraft({ ...questionDraft, body: event.target.value })} placeholder={t('اكتب سؤالك في مادة المجتمع', 'Write your question about this subject')} />
                <input ref={questionFileInput} type="file" className="sr-only" onChange={(event) => setQuestionFile(event.target.files?.[0] || null)} />
                <div className="teacher-post-upload">
                  <button type="button" className="secondary-button" disabled={busy} onClick={() => questionFileInput.current?.click()}><Paperclip size={15} /> {t('إرفاق صورة أو ملف', 'Attach an image or file')}</button>
                  {questionFile && <div className="ai-selected-file"><Paperclip size={13} /><span>{questionFile.name}</span><button type="button" onClick={removeQuestionFile} disabled={busy}><X size={14} /></button></div>}
                </div>
                {questionUploadProgress !== null && <progress max="100" value={questionUploadProgress} />}
                <button className="primary-button" disabled={busy}><Plus size={15} /> {t('إرسال السؤال', 'Send question')}</button>
              </form>
            )}
            {questions.map((question) => (
              <article className="learning-post" key={question.id}>
                <small>{question.student_name} · {question.subject}</small>
                <h3>{question.title}</h3>
                <p>{question.body}</p>
                {question.attachment_url && (
                  <button type="button" className="secondary-button" onClick={() => downloadQuestionAttachment(question)}>
                    <Paperclip size={14} /> {question.attachment_name || t('تنزيل المرفق', 'Download attachment')}
                  </button>
                )}
                {question.answers?.map((answer) => (
                  <div className="teacher-answer" key={answer.id}>
                    <strong>{answer.teacher_name}{question.pinned_answer_id === answer.id ? ` · ${t('إجابة مثبتة', 'Pinned answer')}` : ''}</strong>
                    <p>{answer.body}</p>
                  </div>
                ))}
                {isTeacher && (
                  <div className="community-add-group">
                    <input value={answersDraft[question.id] || ''} onChange={(event) => setAnswersDraft((current) => ({ ...current, [question.id]: event.target.value }))} placeholder={t('اكتب إجابتك', 'Write an answer')} />
                    <button type="button" className="secondary-button" onClick={() => answerQuestion(question.id)}><Check size={14} /> {t('أجب وثبّت', 'Answer & pin')}</button>
                  </div>
                )}
              </article>
            ))}
            {questions.length === 0 && <p className="modal-hint">{t('لا توجد أسئلة في المجتمع بعد.', 'No community questions yet.')}</p>}
          </section>
        </>
      )}
    </section>
  )
}
