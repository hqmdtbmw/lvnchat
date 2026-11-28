import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { BootScreen, StartupBoundary } from './components/BootScreen'
import { cloudEnabled } from './core/deployment'

const App = lazy(() => import('./App'))
const PublishedEpisode = lazy(() => import('./components/PublishedPlayer').then(module => ({ default: module.PublishedEpisode })))
const SitePages = lazy(() => import('./components/SitePages').then(module => ({ default: module.SitePages })))

const [route, release, version, reviewToken] = window.location.pathname.split('/').filter(Boolean)
const publicPlay = route === 'play' && release && !version
const privateReview = route === 'review' && release && version && reviewToken

if (cloudEnabled && localStorage.getItem("lvnchat_basic_usage") === "yes" && route !== "review" && route !== "admin") {
  void import('./core/firebaseClient').then(cloud => cloud.recordPlatformVisit()).catch(() => undefined)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StartupBoundary>
      <Suspense fallback={<BootScreen />}>
        {publicPlay || privateReview ? <PublishedEpisode id={release!} version={version} reviewToken={privateReview || undefined} />
          : !route || route === 'studio' ? <App /> : <SitePages page={route} />}
      </Suspense>
    </StartupBoundary>
  </StrictMode>,
)
