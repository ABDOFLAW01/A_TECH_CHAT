import { MessageCircle } from 'lucide-react'
import { uiText } from '../../constants/i18n'

export default function WelcomePane({ onNewChat, language }) {
  return (
    <div className="welcome-pane">
      <div className="welcome-art"><img src="/a_tech_chat_logo.png" alt="A_TECH_CHAT" /></div>
      <h2>{language === 'en' ? 'Welcome to A_TECH_CHAT 🔥' : 'أهلاً بيك يا كبير في A_TECH_CHAT 🔥'}</h2>
      <p>{language === 'en' ? 'Everything you need, all in one place at top speed 🏆' : 'كل اللي محتاجه في مكان واحد وبأعلى سرعة 🏆'}</p>
      <button type="button" className="primary-button" onClick={onNewChat}>
        <MessageCircle size={17} /> {uiText('ابدأ محادثة', language)}
      </button>
      <div className="welcome-encryption">
        <span>🛡️</span> {uiText('الحسابات محمية بكلمة مرور وتأكيد البريد الإلكتروني', language)}
      </div>
      <div className="creator-credit">{uiText('تم الإنشاء بواسطة VEXO (ٵ̷ ل̷ح̷د̷ِٵ̷ د̷ِو)', language)}</div>
    </div>
  )
}
