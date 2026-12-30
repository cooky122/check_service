import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { refreshCampus, startCampusSession } from '@/services/api/http'

export function ServerOutlet({ userId }: { userId: string }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const endSession = startCampusSession(userId)
    let live = true
    let pending = false
    async function load() {
      if (!live || pending) return
      pending = true
      try {
        await refreshCampus(userId)
        if (live) { setReady(true); setError('') }
      } catch (failure) {
        if (live) setError((failure as Error).message)
      } finally { pending = false }
    }
    void load()
    const timer = window.setInterval(() => { if (!document.hidden) void load() }, 4000)
    const onVisibility = () => { if (!document.hidden) void load() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onVisibility)
    return () => {
      live = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onVisibility)
      endSession()
    }
  }, [userId, retry])

  if (!ready && !error) return <div className="route-loading" role="status">서버에서 데이터를 불러오는 중입니다.</div>
  return <>
    {error && <section className="card panel stack" role="status"><p>{error}</p>
      <Button variant="outline" onClick={() => { setError(''); setReady(false); setRetry(retry + 1) }}>다시 연결</Button></section>}
    {ready && <Outlet />}
  </>
}
