import EstatePage from './pages/EstatePage'
import ParcelPage from './pages/ParcelPage'
import Parcels from './pages/Parcels'
import People from './pages/People'
import Report from './pages/Report'
import Settings from './pages/Settings'
import { useRoute } from './state'

const NAV = [['', 'القطع'], ['people', 'الأشخاص'], ['settings', 'الإعدادات والنسخ']] as const

export default function App() {
  const [page = '', id] = useRoute()
  if (page === 'report' && id) return <Report id={id} />
  const tab = page === 'parcel' ? '' : page === 'estate' ? 'people' : page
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
        : <Parcels />}
    </main>
    <footer className="foot">أداة مساعدة للحساب، لا تغني عن حجة حصر الإرث الصادرة عن المحكمة. بياناتك محفوظة على هذا الجهاز فقط.</footer>
  </>
}
