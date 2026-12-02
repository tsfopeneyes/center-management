import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom'
import { createRoot } from 'react-dom/client'
import { hosting } from '../firebase.json'
import App from './App.jsx'
import './index.css'
import { AuthProvider } from './auth/AuthProvider.jsx'
import ChunkLoadBoundary from './components/ChunkLoadBoundary.jsx'
import { installChunkRecovery } from './utils/chunkRecovery.js'
import { installProgramQrLaunch, programQrRedirects } from './utils/programQrLaunch.js'

installChunkRecovery();
installProgramQrLaunch(window, programQrRedirects(hosting.redirects));

const container = document.getElementById('root');
const exhibitRoute = /^\/(?:2026christmas|haifn-christmas)(?:\/(tv|manage))?\/?$/i.exec(window.location.pathname);
const ChristmasExhibit = lazy(() => import('./features/christmas/ChristmasExhibit.jsx'));
if (exhibitRoute) document.title = 'HAIFN CHRISTMAS';
const application = exhibitRoute
    ? <Suspense fallback={null}><ChristmasExhibit view={exhibitRoute[1]?.toLowerCase()} /></Suspense>
    : <AuthProvider><App /></AuthProvider>;

if (container) {
    try {
        if (typeof createRoot === 'function') {
            const root = createRoot(container);
            root.render(<ChunkLoadBoundary>{application}</ChunkLoadBoundary>);
        } else if (ReactDOM.render) {
            ReactDOM.render(<ChunkLoadBoundary>{application}</ChunkLoadBoundary>, container);
        }
    } catch (e) {
        console.warn('createRoot failed, attempting legacy render:', e);
        try {
            if (ReactDOM.render) {
                ReactDOM.render(<ChunkLoadBoundary>{application}</ChunkLoadBoundary>, container);
            }
        } catch (err) {
            console.error('Legacy render failed:', err);
        }
    }
}

// Register Service Worker for PWA/Push
if ('serviceWorker' in navigator) {
    if (import.meta.env.DEV) {
        navigator.serviceWorker.getRegistrations().then(registrations => {
            for (let registration of registrations) {
                registration.unregister();
            }
        });
    } else {
        let refreshingForWorkerUpdate = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (refreshingForWorkerUpdate) return;
            // Reloading a single-use OAuth consent request after approval can
            // discard its callback and replay a request the provider consumed.
            if (window.location.pathname === '/oauth/consent') return;
            if (exhibitRoute) return;
            refreshingForWorkerUpdate = true;
            window.location.reload();
        });
        window.addEventListener('load', () => {
            // Use one service worker for both the PWA and Firebase Messaging.
            // Registering /sw.js and /firebase-messaging-sw.js at the same scope
            // made them replace each other and caused intermittent push delivery.
    navigator.serviceWorker.register('/firebase-messaging-sw.js?v=20261026-community-push-return')
                .then(reg => {
                    console.log('SW Registered:', reg.scope);
                    reg.update().catch(() => undefined);
                })
                .catch(err => console.log('SW Registration Failed:', err));
        });
    }
}
