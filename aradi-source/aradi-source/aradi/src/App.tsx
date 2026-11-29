import Agenda from './pages/Agenda'
import Archive from './pages/Archive'
import Dashboard from './pages/Dashboard'
import DocPage, { ReplyPrint } from './pages/DocPage'
import EstatePage from './pages/EstatePage'
import ParcelPage from './pages/ParcelPage'
import Parcels from './pages/Parcels'
import People from './pages/People'
import Register from './pages/Register'
import Report from './pages/Report'
import Settings from './pages/Settings'
import { useRoute } from './state'

const NAV = [['', '🏠 الرئيسية'], ['archive', '🗂️ الأرشيف'], ['agenda', '📅 المواعيد'], ['parcels', '🗺️ القطع والإرث'], ['people', '👥 الأشخاص'], ['settings', '⚙️ الإعدادات']] as const

export default function App() {
  const [page = '', id] = useRoute()
  if (page === 'report' && id) return <Report id={id} />
  if (page === 'reply' && id) return <ReplyPrint id={id} />
  if (page === 'register') return <Register />
  const tab = page === 'parcel' ? 'parcels' : page === 'estate' ? 'people' : page === 'doc' ? 'archive' : page
  return <>
    <header className="top">
      <a className="brand" href="#/"><span className="mark" aria-hidden>◱</span> أراضي</a>
      <nav>{NAV.map(([k, label]) => <a key={k} href={'#/' + k} className={tab === k ? 'on' : ''}>{label}</a>)}</nav>
    </header>
    <main>
      {page === 'parcel' && id ? <ParcelPage id={id} />
        : page === 'estate' && id ? <EstatePage personId={id} />
        : page === 'people' ? <People />
        : page === 'settings' ? <Settings />
        : page === 'parcels' ? <Parcels />
        : page === 'agenda' ? <Agenda />
        : page === 'archive' ? <Archive key={id ?? ''} preset={id} />
        : page === 'doc' && id ? <DocPage id={id} />
        : <Dashboard />}
    </main>
    <footer className="foot">أداة مساعدة للحساب، لا تغني عن حجة حصر الإرث الصادرة عن المحكمة. بياناتك محفوظة على هذا الجهاز فقط.</footer>
  </>
}
