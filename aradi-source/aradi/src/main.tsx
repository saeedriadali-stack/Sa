import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Gate } from './auth'
import { StoreProvider } from './state'
import './styles.css'

createRoot(document.getElementById('root')!).render(<StrictMode><Gate><StoreProvider><App /></StoreProvider></Gate></StrictMode>)
