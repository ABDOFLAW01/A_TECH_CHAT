const { founderEmail } = require('./config');

const FOUNDER_EMAIL = founderEmail;

const ROLES = Object.freeze({
  user: { level: 0, label: 'عضو' },
  teacher: { level: 0, label: 'معلم' },
  moderator: { level: 1, label: 'مراقب' },
  senior_moderator: { level: 2, label: 'كبير المراقبين' },
  supervisor: { level: 3, label: 'مشرف' },
  head_of_moderation: { level: 4, label: 'رئيس قسم الإشراف' },
  administrative_assistant: { level: 5, label: 'مساعد إداري' },
  arena_leader: { level: 6, label: 'قائد الساحة' },
  founder_assistant: { level: 7, label: 'مساعد المؤسس' },
  founder: { level: 8, label: 'المؤسس' },
});

function roleLevel(role) {
  return ROLES[role]?.level ?? 0;
}

function canAssignRole(actor, target, nextRole) {
  const actorLevel = roleLevel(actor.role);
  const targetLevel = roleLevel(target.role);
  const nextLevel = roleLevel(nextRole);
  if (!actorLevel || !ROLES[nextRole] || actor.id === target.id ||
      targetLevel >= actorLevel || nextRole === 'founder' || nextRole === 'teacher') {
    return false;
  }

  const maximumAssignableLevel = actor.role === 'founder' ? 7
    : actor.role === 'founder_assistant' ? 6
      : actor.role === 'administrative_assistant' ? 4
        : actor.role === 'head_of_moderation' ? 2 : -1;
  return nextLevel <= maximumAssignableLevel;
}

module.exports = { FOUNDER_EMAIL, ROLES, roleLevel, canAssignRole };
