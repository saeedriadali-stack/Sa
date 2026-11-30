import Assistant from './Assistant'
import { useAuth } from './auth'
import Agenda from './pages/Agenda'
import Archive from './pages/Archive'
import Basins from './pages/Basins'
import Dashboard from './pages/Dashboard'
import Developer from './pages/Developer'
import DocPage, { ReplyPrint } from './pages/DocPage'
import EstatePage from './pages/EstatePage'
import ParcelPage from './pages/ParcelPage'
import Parcels from './pages/Parcels'
import People from './pages/People'
import Register from './pages/Register'
import Report from './pages/Report'
import Reports from './pages/Reports'
import Search from './pages/Search'
import Seizures from './pages/Seizures'
import Settings from './pages/Settings'
import Suggest, { useOutboxDelivery } from './pages/Suggest'
import { go, useRoute } from './state'
import UpdateNotice from './Update'

const NAV = [['', '🏠 الرئيسية'], ['archive', '🗂️ الأرشيف'], ['agenda', '📅 المواعيد'], ['basins', '📋 الأحواض'], ['reports', '📊 التقارير'], ['seizures', '⛔ الحجوزات'], ['parcels', '🗺️ القطع والإرث'], ['people', '👥 الأشخاص'], ['suggest', '📮 اقتراحات'], ['settings', '⚙️ الإعدادات']] as const

export default function App() {
  const route = useRoute(); const [page = '', id] = route
  // A query may hold a slash (a paper's number, or block/parcel), so everything after "search" is the query.
  const query = page === 'search' ? route.slice(1).join('/') : ''
  const auth = useAuth()
  useOutboxDelivery()
  if (page === 'report' && id) return <Report id={id} />
  if (page === 'reply' && id) return <ReplyPrint id={id} />
  if (page === 'register') return <Register />
  const tab = page === 'parcel' ? 'parcels' : page === 'estate' ? 'people' : page === 'doc' ? 'archive' : page
  return <>
    <header className="top">
      <a className="brand" href="#/"><span className="mark" aria-hidden>◱</span> أراضي</a>
      <nav>{NAV.map(([k, label]) => <a key={k} href={'#/' + k} className={tab === k ? 'on' : ''}>{label}</a>)}{auth.isDeveloper && <a href="#/developer" className={tab === 'developer' ? 'on' : ''}>🛡️ المطوّر</a>}</nav>
      <form className="topsearch" role="search" key={query} onSubmit={e => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); go('search/' + encodeURIComponent(String(q ?? '').trim())) }}>
        <input type="search" name="q" defaultValue={query} placeholder="🔎 ابحث في كل شيء: اسم، حوض/قطعة، رقم كتاب…" aria-label="البحث الشامل" enterKeyHint="search" />
      </form>
      <button className="lockbtn" onClick={auth.lock} aria-label="قفل التطبيق" title="قفل التطبيق">🔒</button>
      <span className="who" title={auth.grant.expires ? `التفعيل ينتهي في ${auth.grant.expires}` : undefined}>{auth.isDeveloper ? '🛡️' : '👤'} {auth.grant.name}</span>
    </header>
    <UpdateNotice />
    <main>
      {page === 'parcel' && id ? <ParcelPage id={id} />
        : page === 'estate' && id ? <EstatePage personId={id} />
        : page === 'people' ? <People />
        : page === 'settings' ? <Settings />
        : page === 'parcels' ? <Parcels />
        : page === 'agenda' ? <Agenda />
        : page === 'basins' ? <Basins />
        : page === 'reports' ? <Reports />
        : page === 'developer' ? <Developer />
        : page === 'suggest' ? <Suggest />
        : page === 'seizures' ? <Seizures />
        : page === 'search' ? <Search query={query} />
        : page === 'archive' ? <Archive key={id ?? ''} preset={id} />
        : page === 'doc' && id ? <DocPage id={id} />
        : <Dashboard />}
    </main>
    <Assistant />
    <footer className="foot">أداة مساعدة للحساب، لا تغني عن حجة حصر الإرث الصادرة عن المحكمة. بياناتك محفوظة على هذا الجهاز فقط.</footer>
  </>
}
