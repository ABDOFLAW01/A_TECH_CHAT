const { all, get, run } = require('./db');
const { roleLevel } = require('./roles');
const { now } = require('./utils');

const EDUCATION_STAGES = Object.freeze([
  'primary_1', 'primary_2', 'primary_3', 'primary_4', 'primary_5', 'primary_6',
  'preparatory_1', 'preparatory_2', 'preparatory_3',
  'secondary_1', 'secondary_2', 'secondary_3', 'university',
]);
const EDUCATION_TRACKS = Object.freeze(['azhar', 'general', 'baccalaureate']);

function isFounderOrAdmin(user) {
  return roleLevel(user?.role) >= 3;
}

function normalizeOfferings(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 120) {
    return { error: 'حدد مرحلة ومادة ومسارًا دراسيًا واحدًا على الأقل' };
  }
  const offerings = [];
  const unique = new Set();
  for (const value of raw) {
    const stage = String(value?.stage || '');
    const track = String(value?.track || '');
    const subject = String(value?.subject || '').trim().slice(0, 60);
    if (!EDUCATION_STAGES.includes(stage) || !EDUCATION_TRACKS.includes(track) ||
        subject.length < 2) {
      return { error: 'بيانات المرحلة أو المسار أو المادة غير صالحة' };
    }
    const key = `${stage}\u0000${track}\u0000${subject.toLowerCase()}`;
    if (!unique.has(key)) {
      unique.add(key);
      offerings.push({ stage, track, subject });
    }
  }
  const subjects = new Set(offerings.map((offering) => offering.subject.toLowerCase()));
  if (subjects.size > 2) {
    return { error: 'الحد الأقصى مادتان لكل مدرس' };
  }
  return { offerings };
}

async function saveTeacherOfferings(teacherId, offerings) {
  await run('DELETE FROM teacher_offerings WHERE teacher_id=?', [teacherId]);
  for (const offering of offerings) {
    await run(
      'INSERT INTO teacher_offerings(teacher_id,stage,track,subject) VALUES(?,?,?,?)',
      [teacherId, offering.stage, offering.track, offering.subject],
    );
  }
}

async function provisionTeacherCommunities(teacherId) {
  const teacher = await get(
    'SELECT id,name,teacher_approval_status FROM users WHERE id=? AND account_type=?',
    [teacherId, 'teacher'],
  );
  if (!teacher || teacher.teacher_approval_status !== 'approved') return [];
  const offerings = await all(
    'SELECT stage,track,subject FROM teacher_offerings WHERE teacher_id=? ORDER BY stage,track,subject',
    [teacherId],
  );
  const created = [];
  for (const offering of offerings) {
    let community = await get(
      `SELECT c.id FROM teacher_community_rooms r
       JOIN communities c ON c.id=r.community_id
       WHERE r.teacher_id=? AND r.stage=? AND r.track=? AND lower(r.subject)=lower(?)`,
      [teacherId, offering.stage, offering.track, offering.subject],
    );
    if (!community) {
      community = await get(
        `SELECT id FROM communities WHERE owner_teacher_id=? AND education_stage=?
         AND track=? AND lower(subject)=lower(?) ORDER BY id LIMIT 1`,
        [teacherId, offering.stage, offering.track, offering.subject],
      );
      if (community) {
        await run(
          `INSERT OR IGNORE INTO teacher_community_rooms(
            teacher_id,stage,track,subject,community_id
          ) VALUES(?,?,?,?,?)`,
          [teacherId, offering.stage, offering.track, offering.subject, community.id],
        );
        community = await get(
          `SELECT c.id FROM teacher_community_rooms r
           JOIN communities c ON c.id=r.community_id
           WHERE r.teacher_id=? AND r.stage=? AND r.track=? AND lower(r.subject)=lower(?)`,
          [teacherId, offering.stage, offering.track, offering.subject],
        );
      }
    }
    if (!community) {
      const label = `${teacher.name} · ${offering.subject} · ${offering.stage} · ${offering.track}`;
      const description = `مجتمع ${teacher.name} لمادة ${offering.subject} - ${offering.stage} - ${offering.track}.`;
      const result = await run(
        `INSERT INTO communities(
          name,description,type,education_stage,education_track,owner_teacher_id,track,subject,
          visibility,created_by,created_at
        ) VALUES(?,?,'teacher_room',?,?,?,?,?,'open',?,?)`,
        [
          label.slice(0, 80),
          description.slice(0, 500),
          offering.stage,
          offering.track,
          teacherId,
          offering.track,
          offering.subject,
          teacherId,
          now(),
        ],
      );
      await run(
        `INSERT OR IGNORE INTO teacher_community_rooms(
          teacher_id,stage,track,subject,community_id
        ) VALUES(?,?,?,?,?)`,
        [teacherId, offering.stage, offering.track, offering.subject, result.id],
      );
      community = await get(
        `SELECT c.id FROM teacher_community_rooms r
         JOIN communities c ON c.id=r.community_id
         WHERE r.teacher_id=? AND r.stage=? AND r.track=? AND lower(r.subject)=lower(?)`,
        [teacherId, offering.stage, offering.track, offering.subject],
      );
      if (!community) {
        await run('DELETE FROM communities WHERE id=?', [result.id]);
        throw new Error('تعذر تثبيت غرفة المدرس تلقائيًا');
      }
      if (Number(community.id) === Number(result.id)) {
        created.push(result.id);
      } else {
        await run('DELETE FROM communities WHERE id=?', [result.id]);
      }
    }
    await run(
      `INSERT OR IGNORE INTO community_members(community_id,user_id,role,joined_at,status)
       VALUES(?,?,'admin',?,'active')`,
      [community.id, teacherId, now()],
    );
  }
  return created;
}

async function provisionApprovedTeacherCommunities() {
  const teachers = await all(
    `SELECT DISTINCT u.id FROM users u
     JOIN teacher_offerings o ON o.teacher_id=u.id
     WHERE u.account_type='teacher' AND u.teacher_approval_status='approved'
     ORDER BY u.id`,
  );
  const created = [];
  for (const teacher of teachers) {
    created.push(...await provisionTeacherCommunities(teacher.id));
  }
  return created;
}

function isApprovedTeacher(user) {
  return user?.account_type === 'teacher' &&
    user.teacher_approval_status === 'approved' &&
    user.role === 'teacher';
}

function canViewAllStages(user) {
  return isApprovedTeacher(user) || isFounderOrAdmin(user);
}

function canAccessStage(user, stage) {
  return canViewAllStages(user) ||
    (user?.account_type === 'student' && Boolean(user.education_stage) &&
      user.education_stage === stage);
}

function canChatWithUsers(left, right) {
  if (!left || !right || !right.is_active ||
      (right.account_type === 'teacher' && !isApprovedTeacher(right))) return false;
  if (canViewAllStages(left)) return true;
  if (isApprovedTeacher(right)) return true;
  return left.account_type === 'student' && right.account_type === 'student' &&
    Boolean(left.education_stage) && left.education_stage === right.education_stage &&
    (left.education_track || 'general') === (right.education_track || 'general');
}

async function canAccessChat(user, chatId) {
  if (canViewAllStages(user)) return true;
  const members = await all(
    `SELECT u.id,u.is_active,u.account_type,u.education_stage,u.education_track,
       u.teacher_approval_status,u.role
     FROM chat_members cm JOIN users u ON u.id=cm.user_id
     WHERE cm.chat_id=? AND cm.user_id!=?`,
    [chatId, user.id],
  );
  return members.every((member) => canChatWithUsers(user, member));
}

module.exports = {
  EDUCATION_STAGES,
  EDUCATION_TRACKS,
  isFounderOrAdmin,
  normalizeOfferings,
  saveTeacherOfferings,
  provisionTeacherCommunities,
  provisionApprovedTeacherCommunities,
  isApprovedTeacher,
  canViewAllStages,
  canAccessStage,
  canChatWithUsers,
  canAccessChat,
};
