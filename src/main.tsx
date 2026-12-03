import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/shippori-mincho/latin-500.css'
import '@fontsource/shippori-mincho/latin-700.css'
import './index.css'
import App from './App.tsx'
import { UpdatePrompt } from './components/UpdatePrompt'
import { Intro, Preview } from './components/Logo'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.hash === '#preview' ? (
      <Preview />
    ) : (
      <>
        <Intro />
        <App />
        <UpdatePrompt />
      </>
    )}
  </StrictMode>,
)
