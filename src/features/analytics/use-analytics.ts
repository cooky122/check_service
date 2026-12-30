import { useEffect, useState } from 'react'
import { api } from '@/services/api'
import { useCampus } from '@/stores/campus'
import type { Analytics } from '@/types/domain'

export function useAnalytics() {
  const cases = useCampus((state) => state.cases)
  const reports = useCampus((state) => state.reports)
  const [data, setData] = useState<Analytics>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api.getAnalytics().then((value) => {
      if (active) { setData(value); setError('') }
    }).catch((failure: Error) => { if (active) setError(failure.message) })
    return () => { active = false }
  }, [cases, reports])
  return { data, error }
}
