/* Main entry point for the application - renders the root React component */
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './main.css'

// Tema escuro é o padrão do app: aplica a classe antes do primeiro render para não piscar claro.
document.documentElement.classList.add('dark')
document.documentElement.style.colorScheme = 'dark'

// @skip-protected: Do not remove. Required for React rendering.
createRoot(document.getElementById('root')!).render(<App />)
