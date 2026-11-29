import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/readex-pro'
import './styles.css'
import { App } from './App'

document.documentElement.lang = 'ar'
document.documentElement.dir = 'rtl'
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
