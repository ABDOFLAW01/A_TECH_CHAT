import { useEffect, useState } from 'react'
import { DoorOpen, MessageCircle, Star } from 'lucide-react'
import { api, getSessionToken } from '../../services/api'
import { uiTextPair } from '../../constants/i18n'

const stages = [
  ['primary_1', 'الأول الابتدائي'], ['primary_2', 'الثاني الابتدائي'],
  ['primary_3', 'الثالث الابتدائي'], ['primary_4', 'الرابع الابتدائي'],
  ['primary_5', 'الخامس الابتدائي'], ['primary_6', 'السادس الابتدائي'],
  ['preparatory_1', 'الأول الإعدادي'], ['preparatory_2', 'الثاني الإعدادي'],
  ['preparatory_3', 'الثالث الإعدادي'], ['secondary_1', 'الأول الثانوي'],
  ['secondary_2', 'الثاني الثانوي'], ['secondary_3', 'الثالث الثانوي'],
  ['university', 'الجامعة'],
]

export default function TeacherDirectory({ user, language, notify, onAskTeacher, onOpenRoom }) {
  const [stage, setStage] = useState(user.educationStage || '')
  const [track, setTrack] = useState(user.educationTrack || '')
  const [subject, setSubject] = useState('')
  const [teachers, setTeachers] = useState([])
  const [loading, setLoading] = useState(false)
  const t = (ar, en) => uiTextPair(ar, en, language)
  const trackLabel = (value) => ({
    azhar: t('أزهر', 'Azhar'),
    general: t('عام', 'General'),
    baccalaureate: t('بكالوريا', 'Baccalaureate'),
  }[value] || value)

  async function openTeacherRoom(room) {
    const token = getSessionToken()
    if (!token) {
      notify(t('سجّل الدخول للانضمام إلى غرفة المدرس.', 'Sign in to join the teacher room.'))
      return
    }
    try {
      if (!room.isMember) {
        await api.post(`/api/communities/${room.id}/join`, {}, {
          headers: { Authorization: `Bearer ${token}` },
        })
        notify(t('تم الانضمام إلى غرفة المدرس', 'Joined the teacher room'))
      }
      onOpenRoom()
    } catch (error) {
      const message = error.response?.status === 401
        ? t('انتهت الجلسة أو لم تعد صالحة. سجّل الدخول مجددًا.', 'Your session expired or is invalid. Sign in again.')
        : error.response?.data?.error || error.message
      notify(message)
    }
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    const token = getSessionToken()
    api.get('/api/teachers/leaderboard', {
      params: { stage, track, subject: subject.trim() },
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(({ data }) => { if (active) setTeachers(data.teachers || []) })
      .catch((error) => {
        if (!active) return
        setTeachers([])
        const missingToken = error.response?.status === 401 &&
          error.response?.data?.error === 'التوكن مطلوب'
        if (!missingToken) notify(error.response?.data?.error || error.message)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [stage, track, subject, notify])

  return (
    <section className="learning-teacher-directory">
      <header className="learning-heading">
        <Star size={24} />
        <div>
          <h2>{t('أفضل المدرسين', 'Top teachers')}</h2>
          <p>{t('ترتيب يجمع تفاعل المدرس مع طلابه، وإجابات الأسئلة، والاختبارات والحضور.', 'Ranked by student engagement, answered questions, quizzes and attendance.')}</p>
        </div>
      </header>
      <div className="learning-form-grid teacher-directory-filters">
        <select aria-label={t('المرحلة', 'Stage')} value={stage} onChange={(event) => setStage(event.target.value)}>
          <option value="">{t('كل المراحل', 'All stages')}</option>
          {stages.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label={t('المسار', 'Track')} value={track} onChange={(event) => setTrack(event.target.value)}>
          <option value="">{t('كل المسارات', 'All tracks')}</option>
          <option value="azhar">{t('الأزهر', 'Azhar')}</option>
          <option value="general">{t('عام', 'General')}</option>
          <option value="baccalaureate">{t('بكالوريا', 'Baccalaureate')}</option>
        </select>
        <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={60} placeholder={t('المادة', 'Subject')} />
      </div>
      {loading && <p className="modal-hint">{t('جارٍ تحميل المدرسين…', 'Loading teachers…')}</p>}
      <div className="learning-card-grid">
        {teachers.map((teacher, index) => {
          const score = Math.max(0, Math.min(100, Number(teacher.score) || 0))
          const questionCount = Math.max(0, Number(teacher.questionCount) || 0)
          const answeredQuestions = Math.max(0, Number(teacher.answeredQuestions) || 0)
          return (
            <article className="learning-card teacher-directory-card" key={teacher.id}>
              <div className="teacher-rank">{index + 1}</div>
              <div className="learning-card-content">
                <h3>{teacher.name}</h3>
                <strong className="teacher-score">
                  {t('التقييم', 'Score')}: <bdi dir="ltr">{score.toFixed(1)} / 100</bdi>
                </strong>
                <p>
                  {t('طلاب نشطون', 'Active students')}: {teacher.activeStudents} · {t('الأسئلة المجابة', 'Questions answered')}:{' '}
                  <bdi dir="ltr">{answeredQuestions}/{questionCount}</bdi>
                </p>
                <small>{teacher.offerings.map((item) => `${item.subject} · ${stages.find(([value]) => value === item.stage)?.[1] || item.stage} · ${trackLabel(item.track)}`).join(' | ')}</small>
                <div className="teacher-score-breakdown">
                  <span>{t('الطلاب', 'Students')} {teacher.scoreBreakdown.activeStudents}</span>
                  <span>{t('الأسئلة', 'Q&A')} {teacher.scoreBreakdown.responseRate}</span>
                  <span>{t('الاختبارات', 'Quizzes')} {teacher.scoreBreakdown.quizEngagement}</span>
                  <span>{t('الحضور', 'Attendance')} {teacher.scoreBreakdown.attendanceEngagement}</span>
                </div>
                {teacher.rooms?.map((room) => (
                  <button type="button" className="secondary-button teacher-room-link" key={room.id} onClick={() => openTeacherRoom(room)}>
                    <DoorOpen size={15} />
                    {room.isMember ? t('دخول غرفة المدرس', 'Open teacher room') : t('انضم إلى غرفة المدرس', 'Join teacher room')}
                  </button>
                ))}
                <button type="button" className="secondary-button" onClick={() => onAskTeacher(teacher)}>
                  <MessageCircle size={15} /> {t('اسأل المدرس', 'Ask this teacher')}
                </button>
              </div>
            </article>
          )
        })}
        {!loading && teachers.length === 0 && (
          <div className="learning-library-empty teacher-directory-empty">
            <Star size={28} />
            <p>{t('لا يوجد مدرسون معتمدون بهذه الاختيارات بعد.', 'No approved teachers match these filters yet.')}</p>
          </div>
        )}
      </div>
    </section>
  )
}
