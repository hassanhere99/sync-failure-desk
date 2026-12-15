import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { connect } from './data/connect'
import { App } from './ui/App'
import './index.css'

const root = createRoot(document.getElementById('root')!)

connect().then(
  (connection) =>
    root.render(
      <StrictMode>
        <App {...connection} />
      </StrictMode>,
    ),
  (error: unknown) =>
    root.render(
      <p role="alert" className="error">
        Could not connect to Dataverse: {error instanceof Error ? error.message : String(error)}
      </p>,
    ),
)
