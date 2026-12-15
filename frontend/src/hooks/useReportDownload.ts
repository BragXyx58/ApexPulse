import axios from 'axios'
import { useState } from 'react'
import { apiError } from '../api/client'
import { downloadReport, styledReportUrl, type ReportStyle } from '../lib/reports'
import type { EventBrief } from '../types/api'

function problem(error: unknown) {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined
  if (status === 404) {
    return 'This report is not ready yet. Try again in an hour.'
  }
  if (status === 403) {
    return 'Race reports are part of Premium.'
  }
  if (status === 429) {
    return 'Too many downloads in a row. Wait a minute and try again.'
  }
  return apiError(error).detail
}

export function useReportDownload() {
  const [pending, setPending] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const download = async (url: string, event: EventBrief, style: ReportStyle) => {
    setPending(event.id)
    setError(null)
    try {
      await downloadReport(styledReportUrl(url, style), event)
      return true
    } catch (err) {
      setError(problem(err))
      return false
    } finally {
      setPending(null)
    }
  }

  return { download, pending, error }
}
