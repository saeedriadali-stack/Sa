import { useEffect } from 'react'
import { useUser } from './lib/auth'
import { useRoute } from './lib/router'
import { Shell } from './ui'
import { Home } from './pages/Home'
import { Results } from './pages/Results'
import { Drug, IngredientPage } from './pages/Drug'
import { SymptomPage, Symptoms } from './pages/Symptoms'
import { Editor } from './pages/Editor'
import { Saved } from './pages/Saved'
import { Shop } from './pages/Shop'
import { Account } from './pages/Account'
import { Assistant } from './pages/Assistant'

export function App() {
  const { parts, query } = useRoute()
  const [page, id] = parts
  useEffect(() => { window.scrollTo(0, 0) }, [page, id])
  const user = useUser()
  // The app is for signed-in people: until someone signs in, every address shows the sign-in screen.
  if (!user) return <Shell home={false} page="account"><Account gate /></Shell>

  let view
  if (!page) view = <Home />
  else if (page === 'search') view = <Results q={query.get('q') ?? ''} />
  else if (page === 'cat' && id) view = <Results categoryId={id} />
  else if (page === 'drug' && id) view = <Drug id={id} />
  else if (page === 'ingredient' && id) view = <IngredientPage id={id} />
  else if (page === 'symptoms') view = <Symptoms />
  else if (page === 'symptom' && id) view = <SymptomPage id={id} />
  else if (page === 'editor') view = <Editor />
  else if (page === 'saved') view = <Saved />
  else if (page === 'assistant') view = <Assistant />
  else if (page === 'account') view = <Account />
  else if (page === 'shop') view = <Shop tab={id} />
  else view = <Home />

  return <Shell home={!page} page={page}>{view}</Shell>
}
