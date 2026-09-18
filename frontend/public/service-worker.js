// 安装资格所需的最小 Service Worker：不拦截请求，也不缓存学生数据。
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
