import {
  Bookmark, CheckSquare, Copy, Download, ExternalLink,
  Forward, Info, Pin, Reply, Search, Sun, Trash2, X,
} from 'lucide-react'
import { canManageRole, roleLevel, uiText } from '../../constants/i18n'
import { resolveAssetUrl } from '../../utils/chat'

function ContextMenuItem({ icon: Icon, label, onClick, danger = false }) {
  return (
    <button type="button" className={`context-menu-item ${danger ? 'danger' : ''}`} role="menuitem" onClick={onClick}>
      <Icon size={16} /><span>{label}</span>
    </button>
  )
}

export default function ContextMenu({
  contextMenu,
  user,
  currentUserId,
  language,
  onClose,
  onReact,
  onMessageDetails,
  onReply,
  onCopy,
  onForward,
  onToggleFlag,
  onStartSelect,
  onDeleteMessage,
  onCloseChat,
  onShowChatInfo,
  onShowMessageSearch,
  onChangeChatTheme,
  onToggleFavorite,
  onExportChat,
  onClearChat,
  onLeaveChat,
}) {
  if (!contextMenu) return null
  const target = contextMenu.target
  const fileUrl = resolveAssetUrl(target?.file_url)

  return (
    <div className="context-menu-backdrop" onMouseDown={onClose}>
      <div
        className="context-menu"
        role="menu"
        style={{ left: contextMenu.x, top: contextMenu.y }}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        {contextMenu.type === 'message' ? (
          <>
            <div className="quick-reactions">
              {['👍', '❤️', '😂', '😮', '😢', '🙏', '＋'].map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  title={emoji === '＋' ? uiText('إضافة تفاعل', language) : emoji}
                  onClick={() => {
                    if (emoji === '＋') {
                      const custom = window.prompt(uiText('اكتب رمزًا تعبيريًا للتفاعل:', language))
                      if (custom) onReact(target, custom.trim())
                    } else {
                      onReact(target, emoji)
                    }
                    onClose()
                  }}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <ContextMenuItem icon={Info} label={uiText('معلومات الرسالة', language)} onClick={() => { onMessageDetails(target); onClose() }} />
            <ContextMenuItem icon={Reply} label={uiText('رد', language)} onClick={() => { onReply(target); onClose() }} />
            {target.text && <ContextMenuItem icon={Copy} label={uiText('نسخ', language)} onClick={() => { onCopy(target); onClose() }} />}
            <ContextMenuItem icon={Forward} label={uiText('إعادة توجيه', language)} onClick={() => { onForward(target); onClose() }} />
            <ContextMenuItem icon={Pin} label={uiText(target.pinned ? 'إلغاء التثبيت' : 'تثبيت', language)} onClick={() => { onToggleFlag(target, 'pin'); onClose() }} />
            <ContextMenuItem icon={Bookmark} label={uiText(target.starred ? 'إزالة النجمة' : 'تمييز بنجمة', language)} onClick={() => { onToggleFlag(target, 'star'); onClose() }} />
            <ContextMenuItem icon={CheckSquare} label={uiText('تحديد', language)} onClick={() => { onStartSelect(target.id); onClose() }} />
            {fileUrl && (
              <>
                <a className="context-menu-item" href={fileUrl} target="_blank" rel="noreferrer" onClick={onClose}>
                  <ExternalLink size={16} /><span>{uiText('فتح باستخدام', language)}</span>
                </a>
                <a className="context-menu-item" href={fileUrl} download={target.file_name || true} onClick={onClose}>
                  <Download size={16} /><span>{uiText('حفظ باسم…', language)}</span>
                </a>
              </>
            )}
            {!target.is_deleted &&
              String(target.sender_id) !== String(currentUserId) &&
              roleLevel(user.role) >= 3 &&
              canManageRole(user, { id: Number(target.sender_id), role: target.sender_role }) &&
              target.sender_role !== 'founder' && (
                <ContextMenuItem
                  icon={Trash2}
                  label={uiText('حذف الرسالة', language)}
                  danger
                  onClick={() => { onDeleteMessage(target); onClose() }}
                />
            )}
          </>
        ) : contextMenu.type === 'background' ? (
          <>
            <ContextMenuItem icon={CheckSquare} label={uiText('تحديد الرسائل', language)} onClick={() => { onStartSelect(null); onClose() }} />
            <ContextMenuItem icon={X} label={uiText('إغلاق الدردشة', language)} onClick={() => { onCloseChat(); onClose() }} />
          </>
        ) : (
          <>
            <ContextMenuItem icon={Info} label={uiText('معلومات جهة الاتصال / المجموعة', language)} onClick={() => { onShowChatInfo(target); onClose() }} />
            <ContextMenuItem icon={Search} label={uiText('بحث في المحادثة', language)} onClick={() => { onShowMessageSearch(); onClose() }} />
            <ContextMenuItem icon={CheckSquare} label={uiText('تحديد الرسائل', language)} onClick={() => { onStartSelect(null); onClose() }} />
            <ContextMenuItem icon={Sun} label={`${uiText('سمة الدردشة', language)} (${target.chat_theme || 'dark'})`} onClick={() => { onChangeChatTheme(target); onClose() }} />
            <ContextMenuItem icon={Bookmark} label={uiText(target.is_favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة', language)} onClick={() => { onToggleFavorite(target); onClose() }} />
            <ContextMenuItem icon={Download} label={uiText('تصدير الدردشة', language)} onClick={() => { onExportChat(target); onClose() }} />
            <ContextMenuItem icon={Trash2} label={uiText('مسح الدردشة من قائمتي', language)} danger onClick={() => { onClearChat(target); onClose() }} />
            <ContextMenuItem icon={X} label={uiText('حذف الدردشة من قائمتي', language)} danger onClick={() => { onLeaveChat(target); onClose() }} />
          </>
        )}
      </div>
    </div>
  )
}
